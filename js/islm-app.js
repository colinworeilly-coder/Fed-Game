/*
 * Crowding Out: user interface
 */
(function () {
  'use strict';
  var M = window.ISLM, News = window.ISLMNews, C = window.ISLMCharts;
  var $ = function (id) { return document.getElementById(id); };

  var MODES = { fed: 'You: the Fed', fiscal: 'You: fiscal policy', two: 'Two players' };
  var RULES = { fed: 'taylor', fiscal: 'countercyclical' };   // benchmark "both on rules"
  var PASSIVE = { fed: 'kpercent', fiscal: 'passive' };

  var state = {
    game: null,
    mode: 'fed',              // 'fed' | 'fiscal' | 'two'
    fedRule: 'taylor',        // what the computer Fed follows
    fiscalRule: 'countercyclical',
    setting: { mu: 5, G: 20, T: 19 },  // the human decisions about to be made
    opts: {},
    demoTimer: null,
    ended: false
  };

  /* ------------------------------ helpers ------------------------------ */
  function f(x, d) { if (x < 0 && x > -0.005) x = 0; return x.toFixed(d === undefined ? 1 : d); }
  function signed(x, d) {
    var s = f(x, d);
    if (Number(s) === 0) return '±0.0';
    return (Number(s) > 0 ? '+' : '') + s;
  }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function clampInt(v, lo, hi) { v = parseInt(v, 10); return isNaN(v) ? undefined : Math.max(lo, Math.min(hi, v)); }
  function humanFed() { return state.mode === 'fed' || state.mode === 'two'; }
  function humanFiscal() { return state.mode === 'fiscal' || state.mode === 'two'; }

  function qLabel(p, t) {
    var gq = t - p.history + 1;
    if (gq <= 0) {
      var back = 1 - gq;
      return { year: 0, q: 5 - back, text: back === 1 ? 'Quarter before your term' : back + ' quarters before your term' };
    }
    var year = Math.floor((gq - 1) / 4) + 1, q = ((gq - 1) % 4) + 1;
    return { year: year, q: q, text: 'Year ' + year + ', Q' + q };
  }

  function readParams() {
    var q = new URLSearchParams(location.search);
    var o = {};
    if (q.get('scenario')) o.scenario = q.get('scenario');
    if (q.get('seed')) o.seed = parseInt(q.get('seed'), 10);
    if (q.get('onset')) o.onset = parseInt(q.get('onset'), 10);
    if (MODES[q.get('mode')]) o.mode = q.get('mode');
    if (M.FED_RULES[q.get('fed')]) o.fedRule = q.get('fed');
    if (M.FISCAL_RULES[q.get('fiscal')]) o.fiscalRule = q.get('fiscal');
    var params = {};
    if (q.get('quarters')) params.quarters = clampInt(q.get('quarters'), 8, 40);
    if (q.get('un')) params.uN = parseFloat(q.get('un'));
    if (q.get('flag') !== null) params.fiscalLag = clampInt(q.get('flag'), 0, 4);
    if (q.get('debt') !== null && !isNaN(parseFloat(q.get('debt')))) params.debt0 = parseFloat(q.get('debt'));
    if (q.get('anchor') === '0') params.anchored = false;
    if (q.get('zlb') === '0') params.zlb = false;
    o.params = params;
    o.demo = q.get('demo') === '1';
    return o;
  }

  /* ----------------------------- new game ----------------------------- */
  function newGame(opts) {
    stopDemo();
    opts = opts || {};
    state.opts = opts;
    state.mode = MODES[opts.mode] ? opts.mode : state.mode;
    state.fedRule = M.FED_RULES[opts.fedRule] ? opts.fedRule : state.fedRule;
    state.fiscalRule = M.FISCAL_RULES[opts.fiscalRule] ? opts.fiscalRule : state.fiscalRule;
    state.game = new M.Game({ seed: opts.seed, scenario: opts.scenario || 'random', onset: opts.onset, params: opts.params });
    var last = state.game.last();
    state.setting = { mu: last.mu, G: last.Gset, T: last.Tset };
    state.ended = false;
    $('dlgEnd').open && $('dlgEnd').close();
    var p = state.game.p;
    document.querySelectorAll('.goalPi').forEach(function (n) { n.textContent = f(p.piStar, 0) + '%'; });
    document.querySelectorAll('.goalU').forEach(function (n) { n.textContent = f(p.uN, 1) + '%'; });
    document.querySelectorAll('.muBar').forEach(function (n) { n.textContent = f(p.muBar, 0) + '%'; });
    $('noteGoalPi').textContent = f(p.piStar, 0) + '%';
    $('noteGoalU').textContent = f(p.uN, 1) + '%';
    $('lagHelp').textContent = p.fiscalLag === 0 ? 'at once' : p.fiscalLag === 1 ? 'next quarter' : 'after ' + plural(p.fiscalLag, 'quarter');
    var who = state.mode === 'two' ? 'a new Fed chair and a new Congress take office' : state.mode === 'fed' ? 'a new Fed chair takes office' : 'a new Congress takes office';
    setNews({
      head: 'Economy grows at a steady pace as ' + who,
      deck: 'Inflation is ' + f(last.pi) + '% and unemployment ' + f(last.u) + '%. The interest rate is ' + f(last.i, 2) + '%, money is growing ' + f(last.mu) + '% a year, and the budget deficit is ' + f(last.deficit) + '% of GDP with debt at ' + f(last.debt, 0) + '% of GDP.'
    }, 'Before your term');
    buildPips();
    renderAll();
    if (opts.demo) startDemo();
  }

  /* ------------------------------ playing ------------------------------ */
  // The decisions for the coming quarter: the human's settings, with the
  // computer's rule filling the other role.
  function decisions() {
    var g = state.game;
    var auto = g.ruleDecision(humanFed() ? null : state.fedRule, humanFiscal() ? null : state.fiscalRule);
    return {
      mu: humanFed() ? state.setting.mu : auto.mu,
      G: humanFiscal() ? state.setting.G : auto.G,
      T: humanFiscal() ? state.setting.T : auto.T
    };
  }

  function playQuarter() {
    var g = state.game;
    if (!g || g.done()) return;
    var dec = decisions();
    g.play(dec);
    // Carry the settings forward so "hold" is the default next quarter.
    state.setting = { mu: dec.mu, G: dec.G, T: dec.T };
    var t = g.hist.length - 1;
    setNews(News.headline(g, t), qLabel(g.p, t).text);
    renderAll();
    if (g.done()) {
      state.ended = true;
      stopDemo();
      setTimeout(showEnd, 500);
    }
  }

  function nudge(key, dir) {
    var g = state.game; if (!g || g.done()) return;
    var p = g.p, s = state.setting;
    if (key === 'mu') { if (!humanFed()) return; s.mu = M.clamp(M.roundStep(s.mu + dir * p.muStep, p.muStep), p.muMin, p.muMax); }
    else { if (!humanFiscal()) return; s[key] = M.clamp(M.roundStep(s[key] + dir * p.gStep, p.gStep), p.gMin, p.gMax); }
    renderDecision();
  }

  /* ------------------------------ rendering ------------------------------ */
  function renderAll() {
    renderTerm();
    renderDecision();
    renderTiles();
    renderCharts();
    renderTable();
  }

  function buildPips() {
    var ol = $('pips'); ol.textContent = '';
    for (var q = 1; q <= state.game.p.quarters; q++) {
      var li = document.createElement('li');
      if (q > 1 && (q - 1) % 4 === 0) li.className = 'year';
      ol.appendChild(li);
    }
  }

  function renderTerm() {
    var g = state.game, p = g.p, played = g.quarter();
    var lis = $('pips').children;
    for (var i = 0; i < lis.length; i++) {
      lis[i].classList.toggle('done', i < played);
      lis[i].classList.toggle('now', i === played && !g.done());
    }
    var nextLab = qLabel(p, g.hist.length);
    $('termLabel').textContent = g.done() ? 'Term complete' : nextLab.text;
    var left = p.quarters - played;
    $('termLeft').textContent = g.done() ? '' : left + (left === 1 ? ' quarter left' : ' quarters left');
    $('statsQ').textContent = qLabel(p, g.hist.length - 1).text.replace('Quarter before your term', 'before your term');
    var badge = $('roleBadge');
    badge.textContent = MODES[state.mode];
    badge.classList.toggle('two', state.mode === 'two');
  }

  function subFor(now, cur, unit, d) {
    var diff = now - cur;
    if (Math.abs(diff) < 1e-9) return { text: 'unchanged', cls: '' };
    return { text: (diff > 0 ? 'raise by ' : 'cut by ') + f(Math.abs(diff), d) + unit, cls: diff > 0 ? 'up' : 'down' };
  }

  function renderDecision() {
    var g = state.game, p = g.p, last = g.last(), done = g.done();
    var dec = decisions();
    var hf = humanFed(), hs = humanFiscal();
    // Panels: who controls what.
    $('panelFiscal').classList.toggle('computer', !hs);
    $('panelFed').classList.toggle('computer', !hf);
    $('fiscalWho').textContent = hs ? (state.mode === 'two' ? 'Player 1' : 'You') : 'Computer: ' + M.FISCAL_RULES[state.fiscalRule].short;
    $('fedWho').textContent = hf ? (state.mode === 'two' ? 'Player 2' : 'You') : 'Computer: ' + M.FED_RULES[state.fedRule].short;

    // Fiscal panel
    $('gOut').textContent = f(dec.G) + '% of GDP';
    $('tOut').textContent = f(dec.T) + '% of GDP';
    var gs = subFor(dec.G, last.Gset, ' pts'), ts = subFor(dec.T, last.Tset, ' pts');
    $('gSub').textContent = gs.text; $('gSub').className = 'step-sub ' + gs.cls;
    $('tSub').textContent = ts.text; $('tSub').className = 'step-sub ' + ts.cls;
    var deficit = dec.G - dec.T;
    var note = 'Budget ' + (deficit > 0 ? 'deficit ' : deficit < 0 ? 'surplus ' : 'balance ') + f(Math.abs(deficit)) + '% of GDP.';
    if (p.fiscalLag > 0) {
      note += ' Decisions take effect ' + (p.fiscalLag === 1 ? 'next quarter' : 'in ' + plural(p.fiscalLag, 'quarter')) + '.';
      var pend = g.pendingFiscal();
      if (pend.length && (Math.abs(pend[0].G - last.G) > 1e-9 || Math.abs(pend[0].T - last.T) > 1e-9))
        note += ' Already in the pipeline: G ' + f(pend[0].G) + '%, T ' + f(pend[0].T) + '%.';
    }
    if (!hs) note = 'The computer follows a ' + M.FISCAL_RULES[state.fiscalRule].short + ' and will set these this quarter. ' + note;
    $('fiscalNote').textContent = note;
    ['btnGDown', 'btnGUp', 'btnTDown', 'btnTUp'].forEach(function (id) { $(id).disabled = done || !hs; });
    if (hs) {
      $('btnGDown').disabled = done || dec.G <= p.gMin; $('btnGUp').disabled = done || dec.G >= p.gMax;
      $('btnTDown').disabled = done || dec.T <= p.gMin; $('btnTUp').disabled = done || dec.T >= p.gMax;
    }

    // Fed panel
    $('muOut').textContent = f(dec.mu) + '%';
    var ms = subFor(dec.mu, last.mu, ' pts');
    var rel = dec.mu - p.muBar;
    $('muSub').textContent = (Math.abs(rel) < 1e-9 ? 'neutral' : (rel > 0 ? f(rel) + ' above neutral' : f(-rel) + ' below neutral')) + (ms.cls ? ', ' + ms.text + ' from last quarter' : '');
    $('muSub').className = 'step-sub ' + ms.cls;
    // Where LM would put the interest rate at last quarter's output.
    var xNext = last.x * (1 + (dec.mu - last.pi - p.gBar) / 400);
    var iHat = (p.e * last.Y - xNext + last.eta) / p.f;
    if (p.zlb) iHat = Math.max(0, iHat);
    var fedNote = $('fedNote');
    fedNote.classList.toggle('trap', !!last.zlb);
    if (last.zlb) fedNote.textContent = 'Liquidity trap: the interest rate is zero and the LM curve is flat. More money is simply held; it does not lower the rate or raise spending.';
    else fedNote.textContent = (hf ? '' : 'The computer follows a ' + M.FED_RULES[state.fedRule].short + '. ') + 'At last quarter’s output this money growth would put the interest rate near ' + f(iHat, 1) + '% (now ' + f(last.i, 2) + '%).';
    $('btnMuDown').disabled = done || !hf || dec.mu <= p.muMin;
    $('btnMuUp').disabled = done || !hf || dec.mu >= p.muMax;

    $('btnGo').disabled = done || !!state.demoTimer;
    $('btnGo').textContent = done ? 'Term complete' : state.demoTimer ? 'Demo running…' : 'Run the quarter';
    $('keysHint').innerHTML = state.mode === 'two'
      ? 'Keys: <kbd>&uarr;</kbd> <kbd>&darr;</kbd> change G, <kbd>&larr;</kbd> <kbd>&rarr;</kbd> change money growth, <kbd>Enter</kbd> runs the quarter.'
      : 'Keys: <kbd>&uarr;</kbd> <kbd>&darr;</kbd> change ' + (state.mode === 'fed' ? 'money growth' : 'G') + ', <kbd>Enter</kbd> runs the quarter.';
  }

  var ICON = {
    good: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.5 9.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5 11 10.5H1Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 5v2.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    crit: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6 3.4v3M6 8.4v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };
  function chipFor(gap, unit) {
    var a = Math.abs(gap);
    var cls = a < 0.5 ? 'good' : a < 1.5 ? 'warn' : 'crit';
    var txt = a < 0.5 ? 'On target' : f(a) + ' ' + (gap > 0 ? 'above' : 'below') + ' ' + unit;
    return { cls: cls, html: ICON[cls], text: txt };
  }
  function tile(dl, opt) {
    var d = document.createElement('div'); d.className = 'tile' + (opt.minor ? ' minor' : '');
    var dt = document.createElement('dt');
    if (opt.color) { var sw = document.createElement('span'); sw.className = 'swatch'; sw.style.borderColor = 'var(' + opt.color + ')'; dt.appendChild(sw); }
    dt.appendChild(document.createTextNode(opt.label));
    var dd = document.createElement('dd');
    var v = document.createElement('span'); v.className = 'v'; v.textContent = opt.value; dd.appendChild(v);
    if (opt.delta !== undefined) { var dl2 = document.createElement('span'); dl2.className = 'dlt'; dl2.textContent = opt.delta; dd.appendChild(dl2); }
    d.appendChild(dt); d.appendChild(dd);
    if (opt.chip) {
      var c = document.createElement('span'); c.className = 'chip ' + opt.chip.cls;
      c.innerHTML = opt.chip.html; c.appendChild(document.createTextNode(opt.chip.text));
      d.appendChild(c);
    }
    dl.appendChild(d);
  }

  function renderTiles() {
    var g = state.game, p = g.p, r = g.last(), prev = g.hist[g.hist.length - 2];
    var dl = $('tiles'); dl.textContent = '';
    tile(dl, { label: 'Inflation', color: '--pi', value: f(r.pi) + '%', delta: prev ? signed(r.pi - prev.pi) : undefined, chip: chipFor(r.pi - p.piStar, 'goal') });
    tile(dl, { label: 'Unemployment', color: '--u', value: f(r.u) + '%', delta: prev ? signed(r.u - prev.u) : undefined, chip: chipFor(r.u - p.uN, 'natural') });
    tile(dl, { label: 'Output gap', value: signed(r.y) + '%', delta: 'growth ' + f(r.g) + '%', minor: true });
    tile(dl, { label: 'Interest rate', color: '--i', value: f(r.i, 2) + '%', delta: r.zlb ? 'zero bound' : 'real ' + f(r.r) + '%', minor: true });
    tile(dl, { label: 'Expected inflation', value: f(r.EeNext) + '%', delta: 'for next quarter', minor: true });
    tile(dl, { label: 'Investment', value: f(r.I) + '% of GDP', delta: prev ? signed(r.I - prev.I) : undefined, minor: true });
    var dDebt = r.debt - p.debt0;
    $('debtVal').textContent = f(r.debt, 0) + '% of GDP (' + signed(dDebt, 1) + ')';
    var bar = $('debtBar');
    bar.style.width = Math.max(2, Math.min(100, r.debt / 2)) + '%';
    bar.className = dDebt > 12 ? 'crit' : dDebt > 5 ? 'warn' : '';
  }

  function renderCharts() {
    var g = state.game, p = g.p;
    var n = p.history + p.quarters;
    var labels = [];
    for (var t = 0; t < n; t++) labels.push(qLabel(p, t));
    var data = g.hist.map(function (h) { return { pi: h.pi, u: h.u, i: h.i, mu: h.mu, y: h.y, G: h.G, T: h.T, zlb: h.zlb }; });
    var shock = null;
    if (g.done() && g.scenarioKey !== 'none') shock = { index: p.history + g.onset - 1, name: g.scenario.name };
    C.timeSeries($('tsChart'), { n: n, historyLen: p.history, labels: labels, data: data, goalPi: p.piStar, goalU: p.uN, shock: shock });

    var cur = g.last(), prev = g.hist[g.hist.length - 2];
    var trail = g.hist.slice(-6).map(function (h) { return { Y: h.Y, r: h.r, y: h.y, pi: h.pi }; });
    C.islm($('islmChart'), { cur: cur, prev: prev || null, trail: trail, p: p });
    C.phillips($('pcChart'), { cur: cur, prev: prev || null, trail: trail, p: p });
    C.budget($('budgetChart'), { n: n, historyLen: p.history, labels: labels, data: g.hist.map(function (h) { return { G: h.G, T: h.T }; }), Gbar: p.Gbar, Tbar: p.Tbar });
    $('pcNote').textContent = 'Drawn for expected inflation of ' + f(cur.Ee) + '%' + (Math.abs(cur.nu) >= 0.5 ? ', shifted ' + (cur.nu > 0 ? 'up' : 'down') + ' ' + f(Math.abs(cur.nu)) + ' points by a supply shock' : '') + '. Slope ' + p.phi + ': each point of output gap adds ' + p.phi + ' points of inflation.';
    $('budgetNote').textContent = 'Deficit ' + f(cur.deficit) + '% of GDP; debt ' + f(cur.debt, 0) + '% of GDP (' + signed(cur.debt - p.debt0) + ' over the game).';
    renderCurves(cur, prev);
  }

  function isShift(p, a, b) { // horizontal shift of IS between records (in Y units)
    return ((b.G - a.G) - p.MPC * (b.T - a.T) + (b.eps - a.eps)) / (1 - p.MPC);
  }
  function lmShift(p, a, b) { // horizontal shift of LM (in Y units)
    return ((b.x - a.x) - (b.eta - a.eta)) / p.e;
  }

  function renderCurves(cur, prev) {
    var p = state.game.p;
    var dl = $('curves'); dl.textContent = '';
    function row(cls, name, html) {
      var d = document.createElement('div');
      var dt = document.createElement('dt'); dt.className = cls; dt.textContent = name;
      var dd = document.createElement('dd'); dd.innerHTML = html;
      d.appendChild(dt); d.appendChild(dd); dl.appendChild(d);
    }
    var dIS = prev ? isShift(p, prev, cur) : 0, dLM = prev ? lmShift(p, prev, cur) : 0;
    row('is', 'IS', 'G = <b>' + f(cur.G) + '</b>, T = <b>' + f(cur.T) + '</b> (% of GDP)' + (Math.abs(cur.eps) >= 0.5 ? ', spending shock <b>' + signed(cur.eps) + '</b>' : '') +
      (prev ? '. Shifted <b>' + (dIS > 0 ? 'right' : 'left') + ' ' + f(Math.abs(dIS)) + '</b>' : ''));
    row('lm', 'LM', 'Real balances M/P = <b>' + f(cur.x) + '</b>' + (prev ? ' (' + signed(cur.x - prev.x) + ')' : '') + (Math.abs(cur.eta) >= 0.5 ? ', money demand <b>' + signed(cur.eta) + '</b>' : '') +
      ', drawn for E(&pi;) = <b>' + f(cur.Ee) + '%</b>' + (prev ? '. Shifted <b>' + (dLM > 0 ? 'right' : 'left') + ' ' + f(Math.abs(dLM)) + '</b>' : '') + (cur.zlb ? '. <b>Flat at i = 0.</b>' : ''));
    row('lras', 'Ȳ', 'Potential output = 100. Output is <b>' + f(cur.Y) + '</b>, a gap of <b>' + signed(cur.y) + '%</b>.');
    $('shiftNote').textContent = describeShift(cur, prev, p);
  }

  function describeShift(cur, prev, p) {
    if (!prev) return 'The economy starts at the goal point, where IS and LM cross at potential output.';
    var parts = [];
    var dG = cur.G - prev.G, dT = cur.T - prev.T, dEps = cur.eps - prev.eps;
    var dIS = isShift(p, prev, cur), dLM = lmShift(p, prev, cur);
    if (Math.abs(dIS) >= 0.4) {
      var why = [];
      if (Math.abs(dG) >= 0.25) why.push((dG > 0 ? 'higher' : 'lower') + ' government purchases');
      if (Math.abs(dT) >= 0.25) why.push((dT > 0 ? 'higher' : 'lower') + ' taxes');
      if (Math.abs(dEps) >= 0.5) why.push('a ' + (dEps > 0 ? 'surge' : 'drop') + ' in private spending');
      parts.push('IS shifted ' + (dIS > 0 ? 'right' : 'left') + ' by ' + f(Math.abs(dIS)) + (why.length ? ' because of ' + why.join(' and ') : '') + '.');
    }
    if (Math.abs(dLM) >= 0.4) {
      var why2 = [];
      var dMoney = cur.x - prev.x, dEta = cur.eta - prev.eta;
      if (Math.abs(dMoney) >= 0.3) why2.push(cur.mu > prev.pi + p.gBar + 0.25 ? 'the Fed expanded real balances' : cur.mu < prev.pi + p.gBar - 0.25 ? 'the Fed let real balances shrink' : (dMoney > 0 ? 'falling prices raised real balances' : 'inflation ate into real balances'));
      if (Math.abs(dEta) >= 0.5) why2.push('money demand ' + (dEta > 0 ? 'rose' : 'fell'));
      parts.push('LM shifted ' + (dLM > 0 ? 'right' : 'left') + ' by ' + f(Math.abs(dLM)) + (why2.length ? ' as ' + why2.join(' and ') : '') + '.');
    }
    if (cur.zlb) parts.push('The interest rate is at zero: the LM curve is flat, so only IS shifts move output (the liquidity trap).');
    else if (dG >= 0.5 && cur.i - prev.i > 0.2) parts.push('The higher interest rate crowded out investment: I fell ' + f(prev.I - cur.I) + ' points of GDP, so output rose by less than the Keynesian-cross multiplier.');
    else if (dG >= 0.5 && cur.i - prev.i <= 0.2) parts.push('The Fed accommodated the fiscal expansion, so the interest rate barely moved and nothing was crowded out.');
    if (!parts.length) parts.push('The curves barely moved this quarter.');
    if (cur.y > 0.5) parts.push('Output is above potential, so inflation is running above expectations.');
    else if (cur.y < -0.5) parts.push('Output is below potential, so inflation is running below expectations.');
    return parts.join(' ');
  }

  function renderTable() {
    var g = state.game, p = g.p, tb = $('dataTable').tBodies[0];
    tb.textContent = '';
    g.hist.forEach(function (h, t) {
      var tr = document.createElement('tr');
      if (t < p.history) tr.className = 'pre';
      var cells = [qLabel(p, t).text, f(h.mu, 1), f(h.G, 1), f(h.T, 1), f(h.i, 2), f(h.r, 2), f(h.Y, 1) + ' (' + signed(h.y) + ')', f(h.pi, 2), f(h.u, 2), f(h.debt, 1)];
      cells.forEach(function (c, j) {
        var td = document.createElement(j === 0 ? 'th' : 'td');
        if (j === 0) td.scope = 'row';
        td.textContent = c; tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  }

  function setNews(n, when) {
    $('newsHead').textContent = n.head;
    $('newsDeck').textContent = n.deck;
    $('newsDate').textContent = when;
    var band = document.querySelector('.news');
    band.classList.remove('flash'); void band.offsetWidth; band.classList.add('flash');
  }

  /* ------------------------------ end of game ------------------------------ */
  function avg(a, k) { return a.reduce(function (s, r) { return s + r[k]; }, 0) / a.length; }
  function max(a, k) { return Math.max.apply(null, a.map(function (r) { return r[k]; })); }

  function showEnd() {
    var g = state.game, p = g.p;
    var you = g.played(), rules = g.counterfactual(RULES).slice(p.history), passive = g.counterfactual(PASSIVE).slice(p.history);
    var s = M.score(p, you), sR = M.score(p, rules), sP = M.score(p, passive);
    var debt = g.debtCheck(you);
    var vFed = M.verdict(s.dist, 'fed', 0), vFis = M.verdict(s.dist, 'fiscal', debt.penalty);
    $('fedGrade').textContent = vFed.grade; $('fedGrade').classList.toggle('bad', !vFed.ok);
    $('fedVerdictTitle').textContent = vFed.title;
    $('fedSummary').textContent = (humanFed() ? 'Your' : 'The computer’s') + ' monetary policy. ' + (vFed.ok ? 'The President sends the chair’s name to the Senate for another term.' : 'The President nominates someone else.');
    $('fiscalGrade').textContent = vFis.grade; $('fiscalGrade').classList.toggle('bad', !vFis.ok);
    $('fiscalVerdictTitle').textContent = vFis.title;
    $('fiscalSummary').textContent = (humanFiscal() ? 'Your' : 'The computer’s') + ' fiscal policy. Debt ' + (debt.delta >= 0 ? 'rose' : 'fell') + ' ' + f(Math.abs(debt.delta)) + ' points of GDP: ' + debt.label.toLowerCase() + (debt.penalty ? ', which costs a grade.' : '.');
    $('verdictFed').classList.toggle('dim', !humanFed());
    $('verdictFiscal').classList.toggle('dim', !humanFiscal());
    $('endSummary').textContent = 'Over the term, inflation averaged ' + f(avg(you, 'pi')) + '% and unemployment ' + f(avg(you, 'u')) + '%. Distance from the goals: ' + f(s.dist, 2) + ' points' +
      (you.some(function (r) { return r.zlb; }) ? '. The interest rate hit zero in ' + plural(you.filter(function (r) { return r.zlb; }).length, 'quarter') + '.' : '.');
    var sc = g.scenario;
    $('shockName').textContent = sc.name + (g.scenarioKey !== 'none' ? ' (hit in ' + qLabel(p, p.history + g.onset - 1).text + ')' : '');
    $('shockKind').textContent = sc.kind + ': ' + sc.curve + '.';
    $('shockBlurb').textContent = sc.blurb;
    $('shockLesson').textContent = sc.lesson;

    var labels = you.map(function (_, i) { return qLabel(p, p.history + i).text; });
    var cmp = $('compare'); cmp.textContent = '';
    [['pi', 'Inflation', p.piStar], ['u', 'Unemployment', p.uN], ['i', 'Interest rate', null]].forEach(function (spec) {
      var fig = document.createElement('figure');
      var cap = document.createElement('figcaption'); cap.textContent = spec[1] + ' (%)';
      var box = document.createElement('div'); box.className = 'chart';
      fig.appendChild(cap); fig.appendChild(box); cmp.appendChild(fig);
      fig._spec = spec;
    });
    var dlg = $('dlgEnd');
    if (!dlg.open) dlg.showModal();
    Array.prototype.forEach.call(cmp.children, function (fig) {
      var spec = fig._spec;
      C.compare(fig.querySelector('.chart'), { title: spec[1], key: spec[0], goal: spec[2], runs: { you: you, rules: rules, passive: passive }, labels: labels });
    });

    var tbl = $('scoreTable'); tbl.textContent = '';
    var head = tbl.createTHead().insertRow();
    ['Policy', 'Distance from goals', 'Inflation gap (RMS)', 'Unemployment gap (RMS)', 'Peak inflation', 'Peak unemployment', 'Debt added', 'Grade'].forEach(function (h) {
      var th = document.createElement('th'); th.scope = 'col'; th.textContent = h; head.appendChild(th);
    });
    var body = tbl.createTBody();
    var best = Math.min(s.dist, sR.dist, sP.dist);
    var start = g.hist[p.history - 1].debt;
    [['Your policy', s, you], ['Both on rules', sR, rules], ['Passive', sP, passive]].forEach(function (row) {
      var tr = body.insertRow();
      var th = document.createElement('th'); th.scope = 'row'; th.textContent = row[0]; tr.appendChild(th);
      var sc2 = row[1], recs = row[2];
      var cells = [f(sc2.dist, 2), f(sc2.rmsPi, 2), f(sc2.rmsU, 2), f(max(recs, 'pi')) + '%', f(max(recs, 'u')) + '%', signed(recs[recs.length - 1].debt - start) + ' pts', sc2.verdict.grade];
      cells.forEach(function (c, j) { var td = tr.insertCell(); td.textContent = c; if (j === 0 && sc2.dist === best) td.className = 'best'; });
    });
    renderCharts();
  }

  /* ------------------------------ demo mode ------------------------------ */
  function startDemo() {
    stopDemo();
    state.demoTimer = setInterval(function () {
      if (!state.game || state.game.done()) { stopDemo(); return; }
      var auto = state.game.ruleDecision(state.fedRule, state.fiscalRule);
      state.setting = { mu: auto.mu, G: auto.G, T: auto.T };
      playQuarter();
    }, 2200);
    renderDecision();
  }
  function stopDemo() {
    if (state.demoTimer) { clearInterval(state.demoTimer); state.demoTimer = null; }
    if (state.game) renderDecision();
  }

  /* ------------------------------ data export ------------------------------ */
  function tableRows() {
    var g = state.game, p = g.p;
    var rows = [['Quarter', 'Money growth', 'Real balances (% of GDP)', 'G (% of GDP)', 'T (% of GDP)', 'Interest rate', 'Real rate', 'Output (potential = 100)', 'Output gap', 'Inflation', 'Expected inflation', 'Unemployment', 'Investment (% of GDP)', 'Deficit (% of GDP)', 'Debt (% of GDP)', 'Zero bound']];
    g.hist.forEach(function (h, t) {
      rows.push([qLabel(p, t).text, f(h.mu, 2), f(h.x, 2), f(h.G, 2), f(h.T, 2), f(h.i, 2), f(h.r, 2), f(h.Y, 2), f(h.y, 2), f(h.pi, 2), f(h.Ee, 2), f(h.u, 2), f(h.I, 2), f(h.deficit, 2), f(h.debt, 2), h.zlb ? 'yes' : '']);
    });
    if (g.done()) { rows.push([]); rows.push(['Shock', g.scenario.name]); rows.push(['Seed', String(g.seed)]); rows.push(['Mode', MODES[state.mode]]); }
    return rows;
  }
  function copyTable() {
    var text = tableRows().map(function (r) { return r.join('\t'); }).join('\n');
    var msg = $('copyMsg');
    var done = function () { msg.textContent = 'Copied. Paste into a spreadsheet.'; setTimeout(function () { msg.textContent = ''; }, 3000); };
    try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e2) { msg.textContent = 'Select the table and copy it by hand.'; }
      document.body.removeChild(ta);
    }
  }
  function downloadCsv() {
    var csv = tableRows().map(function (r) { return r.map(function (c) { return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'crowding-out-' + state.game.seed + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    $('copyMsg').textContent = 'If no download started, use Copy table instead.';
    setTimeout(function () { $('copyMsg').textContent = ''; }, 4000);
  }

  /* ------------------------------ dialogs ------------------------------ */
  function fillParamTable() {
    var p = state.game ? state.game.p : M.mergeParams({}), tb = $('paramTable').tBodies[0];
    var m = M.multipliers(p);
    tb.textContent = '';
    [
      ['MPC', p.MPC, 'Marginal propensity to consume; Keynesian-cross multiplier 1/(1 − MPC) = ' + f(m.cross, 1)],
      ['d', p.d, 'Investment lost per point of the real interest rate, % of potential GDP'],
      ['e, f', p.e + ', ' + p.f, 'Money demand: response to income and to the nominal interest rate'],
      ['φ', p.phi, 'Phillips-curve slope: inflation per point of output gap'],
      ['λ', p.lambda, 'Speed of adaptive expectations (per quarter)'],
      ['a', p.anchored ? p.anchor : 'off', p.anchored ? 'Pull of expectations toward 2% each quarter' : 'Anchoring switched off: expectations purely adaptive'],
      ['π*', p.piStar + '%', 'Inflation goal'],
      ['uⁿ', p.uN + '%', 'Natural rate of unemployment'],
      ['r*', p.rStar + '%', 'Neutral real interest rate; neutral nominal rate = r* + π*'],
      ['ḡ', p.gBar + '%', 'Growth of potential output; neutral money growth = π* + ḡ = ' + p.muBar + '%'],
      ['Okun', p.okun, 'Points of output gap per point of unemployment'],
      ['Ḡ, T̄', p.Gbar + ', ' + p.Tbar, 'Baseline purchases and taxes, % of GDP; the 1% deficit keeps debt stable at the baseline'],
      ['debt₀', p.debt0 + '%', 'Starting government debt, % of GDP'],
      ['lag', plural(p.fiscalLag, 'quarter'), 'Inside lag of fiscal policy'],
      ['ZLB', p.zlb ? 'on' : 'off', 'Zero lower bound on the nominal interest rate']
    ].forEach(function (r) {
      var tr = tb.insertRow();
      r.forEach(function (c) { var td = tr.insertCell(); td.textContent = c; });
    });
    $('multNote').textContent = 'Impact multipliers at these parameters: a one-point rise in G raises output ' + f(m.G, 2) + ' (' + f(m.cross, 1) + ' in the Keynesian cross: the rest is crowded out) and the interest rate ' + f(m.iG, 2) + ' points; a one-point rise in real balances raises output ' + f(m.M, 2) + ' and lowers the interest rate ' + f(-m.iM, 2) + ' points.';
    $('anchorModel').textContent = p.anchored ? 'In this game a = ' + p.anchor + '.' : 'In this game anchoring is off.';
  }

  function fillSelect(sel, items) {
    if (sel.options.length) return;
    items.forEach(function (it) { var o = document.createElement('option'); o.value = it[0]; o.textContent = it[1]; sel.appendChild(o); });
  }
  function fillSettings() {
    fillSelect($('setScenario'), [['random', 'Random (students don’t know)']].concat(M.SCENARIO_KEYS.concat(['none']).map(function (k) { return [k, M.SCENARIOS[k].name + ' — ' + M.SCENARIOS[k].kind.toLowerCase()]; })));
    fillSelect($('setFedRule'), Object.keys(M.FED_RULES).map(function (k) { return [k, M.FED_RULES[k].name]; }));
    fillSelect($('setFiscalRule'), Object.keys(M.FISCAL_RULES).map(function (k) { return [k, M.FISCAL_RULES[k].name]; }));
    var o2 = state.opts, p = state.game.p;
    $('setMode').value = state.mode;
    $('setScenario').value = o2.scenario || 'random';
    $('setFedRule').value = state.fedRule;
    $('setFiscalRule').value = state.fiscalRule;
    $('setOnset').value = o2.onset ? String(o2.onset) : '';
    $('setSeed').value = o2.seed || '';
    $('setQuarters').value = p.quarters;
    $('setUn').value = p.uN;
    $('setLag').value = String(p.fiscalLag);
    $('setDebt').value = p.debt0;
    $('setAnchor').checked = p.anchored;
    $('setZlb').checked = p.zlb;
    $('setDemo').checked = !!o2.demo;
    updateShare();
  }
  function settingsFromForm() {
    var seed = parseInt($('setSeed').value, 10);
    var onset = parseInt($('setOnset').value, 10);
    var params = {
      quarters: clampInt($('setQuarters').value, 8, 40) || 16,
      uN: parseFloat($('setUn').value) || M.DEFAULTS.uN,
      fiscalLag: parseInt($('setLag').value, 10),
      debt0: isNaN(parseFloat($('setDebt').value)) ? M.DEFAULTS.debt0 : parseFloat($('setDebt').value),
      anchored: $('setAnchor').checked,
      zlb: $('setZlb').checked
    };
    return {
      mode: $('setMode').value,
      fedRule: $('setFedRule').value,
      fiscalRule: $('setFiscalRule').value,
      scenario: $('setScenario').value,
      seed: isNaN(seed) ? undefined : seed,
      onset: isNaN(onset) ? undefined : onset,
      params: params,
      demo: $('setDemo').checked
    };
  }
  function updateShare() {
    var o = settingsFromForm();
    var q = new URLSearchParams();
    if (o.mode !== 'fed') q.set('mode', o.mode);
    if (o.fedRule !== 'taylor') q.set('fed', o.fedRule);
    if (o.fiscalRule !== 'countercyclical') q.set('fiscal', o.fiscalRule);
    if (o.scenario && o.scenario !== 'random') q.set('scenario', o.scenario);
    q.set('seed', String(o.seed || state.game.seed));
    if (o.onset) q.set('onset', o.onset);
    if (o.params.quarters !== 16) q.set('quarters', o.params.quarters);
    if (o.params.uN !== M.DEFAULTS.uN) q.set('un', o.params.uN);
    if (o.params.fiscalLag !== M.DEFAULTS.fiscalLag) q.set('flag', o.params.fiscalLag);
    if (o.params.debt0 !== M.DEFAULTS.debt0) q.set('debt', o.params.debt0);
    if (!o.params.anchored) q.set('anchor', '0');
    if (!o.params.zlb) q.set('zlb', '0');
    if (o.demo) q.set('demo', '1');
    $('shareLink').textContent = '?' + q.toString();
  }

  /* ------------------------------ wiring ------------------------------ */
  function wire() {
    $('btnGDown').addEventListener('click', function () { nudge('G', -1); });
    $('btnGUp').addEventListener('click', function () { nudge('G', 1); });
    $('btnTDown').addEventListener('click', function () { nudge('T', -1); });
    $('btnTUp').addEventListener('click', function () { nudge('T', 1); });
    $('btnMuDown').addEventListener('click', function () { nudge('mu', -1); });
    $('btnMuUp').addEventListener('click', function () { nudge('mu', 1); });
    $('btnGo').addEventListener('click', playQuarter);
    $('btnNew').addEventListener('click', function () { newGame({ mode: state.mode, fedRule: state.fedRule, fiscalRule: state.fiscalRule, params: state.opts.params }); });
    $('btnHelp').addEventListener('click', function () {
      var r = document.querySelector('#modePick input[value="' + state.mode + '"]'); if (r) r.checked = true;
      $('dlgHelp').showModal();
    });
    $('btnModel').addEventListener('click', function () { fillParamTable(); $('dlgModel').showModal(); });
    $('btnSettings').addEventListener('click', function () { fillSettings(); $('dlgSettings').showModal(); });
    $('settingsForm').addEventListener('input', updateShare);
    $('btnCopy').addEventListener('click', copyTable);
    $('btnCsv').addEventListener('click', downloadCsv);

    $('dlgHelp').addEventListener('close', function () {
      var picked = document.querySelector('#modePick input:checked');
      if (picked && picked.value !== state.mode) {
        newGame({ mode: picked.value, fedRule: state.fedRule, fiscalRule: state.fiscalRule, scenario: state.opts.scenario, onset: state.opts.onset, seed: state.game.quarter() === 0 ? state.game.seed : undefined, params: state.opts.params });
      }
    });
    $('dlgSettings').addEventListener('close', function () {
      if ($('dlgSettings').returnValue === 'apply') newGame(settingsFromForm());
    });
    $('dlgEnd').addEventListener('close', function () {
      var v = $('dlgEnd').returnValue;
      C.hideTip();
      var base = { mode: state.mode, fedRule: state.fedRule, fiscalRule: state.fiscalRule, params: state.opts.params };
      if (v === 'new') newGame(Object.assign(base, { scenario: state.opts.scenario, onset: state.opts.onset }));
      else if (v === 'replay') newGame(Object.assign(base, { scenario: state.game.scenarioKey, onset: state.game.onset, seed: state.game.seed }));
    });
    $('dlgEnd').addEventListener('cancel', function () { C.hideTip(); });

    ['dlgHelp', 'dlgModel', 'dlgSettings', 'dlgEnd'].forEach(function (id) {
      $(id).addEventListener('close', function () {
        setTimeout(function () {
          if (document.querySelector('dialog[open]')) return;
          var go = $('btnGo');
          if (!go.disabled) go.focus({ preventScroll: true });
          else document.activeElement && document.activeElement.blur && document.activeElement.blur();
        }, 0);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (document.querySelector('dialog[open]')) return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      var primary = state.mode === 'fed' ? 'mu' : 'G';
      if (e.key === 'ArrowUp') { e.preventDefault(); nudge(primary, 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); nudge(primary, -1); }
      else if (state.mode === 'two' && e.key === 'ArrowRight') { e.preventDefault(); nudge('mu', 1); }
      else if (state.mode === 'two' && e.key === 'ArrowLeft') { e.preventDefault(); nudge('mu', -1); }
      else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'SUMMARY') { e.preventDefault(); playQuarter(); }
    });

    var rt = null;
    var redraw = function () { clearTimeout(rt); rt = setTimeout(function () { if (state.game) { renderCharts(); if ($('dlgEnd').open) showEnd(); } }, 120); };
    if (window.ResizeObserver) new ResizeObserver(redraw).observe($('tsChart').parentNode);
    else window.addEventListener('resize', redraw);
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', redraw);
    }
  }

  wire();
  var opts = readParams();
  newGame(opts);
  if (!opts.demo) {
    var seen = false;
    try { seen = sessionStorage.getItem('co-help') === '1'; sessionStorage.setItem('co-help', '1'); } catch (e) { seen = false; }
    if (!seen) {
      var r = document.querySelector('#modePick input[value="' + state.mode + '"]'); if (r) r.checked = true;
      $('dlgHelp').showModal();
    }
  }
})();
