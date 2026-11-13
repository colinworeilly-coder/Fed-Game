/*
 * Crowding Out: SVG charts (no libraries). Uses the helpers exported by
 * js/charts.js (FedCharts.util), so that file must be loaded first.
 *   ISLMCharts.timeSeries  - inflation, unemployment, the interest rate and money growth by quarter
 *   ISLMCharts.islm        - the IS-LM diagram for the current quarter
 *   ISLMCharts.phillips    - the Phillips curve this quarter (inflation against the output gap)
 *   ISLMCharts.budget      - government purchases and taxes by quarter
 *   ISLMCharts.compare     - small multiples for the end-of-game comparison
 */
(function (root) {
  'use strict';
  var U = root.FedCharts.util;
  var el = U.el, clamp = U.clamp, fmt = U.fmt, path = U.path, niceStep = U.niceStep, svgFor = U.svgFor;
  var showTip = U.showTip, hideTip = U.hideTip, cssVar = U.cssVar, spread = U.spread;

  function axisBox(svg, m, pw, ph, lo, hi, st, Y, pctTop) {
    var ax = el('g', { 'class': 'ax' }, svg);
    for (var v = lo; v <= hi + 1e-9; v += st) {
      el('line', { 'class': Math.abs(v) < 1e-9 ? 'base' : 'grid', x1: m.l, x2: m.l + pw + 6, y1: Y(v), y2: Y(v) }, ax);
      el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, ax, fmt(v, 0) + (pctTop && Math.abs(v - hi) < 1e-9 ? '%' : ''));
    }
    return ax;
  }

  /* ---------------------------- time series ---------------------------- */
  // opts: { n, historyLen, labels[], data[{pi,u,i,mu,zlb}], goalPi, goalU, shock:{index,name}|null }
  function timeSeries(container, opts) {
    var W = Math.max(300, container.clientWidth || 600);
    var narrow = W < 520;
    var H = Math.round(clamp(W * 0.42, 250, 390));
    var m = { l: 34, r: narrow ? 96 : 134, t: 22, b: 26 };
    var svg = svgFor(container, W, H);
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var n = opts.n, data = opts.data;

    var vals = [opts.goalPi, opts.goalU, 0];
    data.forEach(function (d) { vals.push(d.pi, d.u, d.i, d.mu); });
    var lo = Math.min(-1, Math.floor(Math.min.apply(null, vals) - 0.5));
    var hi = Math.max(8, Math.ceil(Math.max.apply(null, vals) + 0.5));
    var st = niceStep(hi - lo, 6);
    lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
    var X = function (i) { return m.l + (n > 1 ? i * pw / (n - 1) : 0); };
    var Y = function (v) { return m.t + (hi - v) * ph / (hi - lo); };

    var x0 = X(opts.historyLen - 0.5);
    el('rect', { 'class': 'term-shade', x: x0, y: m.t, width: X(n - 1) - x0 + 6, height: ph }, svg);
    el('text', { 'class': 'term-tag', x: x0 + 6, y: m.t - 8 }, svg, 'YOUR TERM');
    var ax = axisBox(svg, m, pw, ph, lo, hi, st, Y, true);
    opts.labels.forEach(function (lab, i) {
      if (i === 0) el('text', { x: X(i), y: H - 8, 'text-anchor': 'start' }, ax, 'Before');
      else if (lab.year > 0 && lab.q === 1) el('text', { x: X(i), y: H - 8, 'text-anchor': 'middle' }, ax, (narrow ? 'Y' : 'Year ') + lab.year);
    });
    el('line', { 'class': 'goal pi', x1: m.l, x2: m.l + pw + 6, y1: Y(opts.goalPi), y2: Y(opts.goalPi) }, svg);
    el('line', { 'class': 'goal u', x1: m.l, x2: m.l + pw + 6, y1: Y(opts.goalU), y2: Y(opts.goalU) }, svg);
    if (opts.shock) {
      var sx = X(opts.shock.index);
      el('line', { 'class': 'shock-line', x1: sx, x2: sx, y1: m.t, y2: m.t + ph }, svg);
      el('text', { 'class': 'shock-lbl', x: sx + 4, y: m.t + 12 }, svg, opts.shock.name);
    }
    var series = [
      { key: 'mu', name: 'Money growth', cls: 'mu', dash: '3 4' },
      { key: 'pi', name: 'Inflation', cls: 'pi' },
      { key: 'u', name: 'Unemployment', cls: 'u' },
      { key: 'i', name: 'Interest rate', cls: 'i' }
    ];
    if (data.length) {
      series.forEach(function (s) {
        var pts = data.map(function (d, i) { return [X(i), Y(d[s.key])]; });
        el('path', { 'class': 'series ' + s.cls, d: path(pts), 'stroke-dasharray': s.dash || null, 'stroke-width': s.dash ? 1.5 : null }, svg);
      });
      // mark quarters at the zero lower bound
      data.forEach(function (d, i) { if (d.zlb) el('circle', { 'class': 'zlb-dot', cx: X(i), cy: Y(d.i), r: 3 }, svg); });
      var li = data.length - 1, lx = X(li);
      var labs = series.map(function (s) { return { s: s, y: Y(data[li][s.key]), y0: Y(data[li][s.key]) }; });
      spread(labs, 15, m.t + 4, m.t + ph);
      labs.forEach(function (L) {
        el('circle', { 'class': 'dot ' + L.s.cls, cx: lx, cy: L.y0, r: L.s.dash ? 3 : 4.5 }, svg);
        var t = el('text', { 'class': 'endlbl', x: lx + 9, y: L.y + 4 }, svg);
        el('tspan', null, t, fmt(data[li][L.s.key], narrow ? 1 : 2) + '%');
        if (!narrow || li < n - 3) el('tspan', { 'class': 'nm', dx: 4 }, t, L.s.name);
      });
    }
    var cross = el('line', { 'class': 'cross', y1: m.t, y2: m.t + ph, visibility: 'hidden' }, svg);
    var hit = el('rect', { 'class': 'hit', x: m.l - 6, y: m.t, width: pw + 12, height: ph }, svg);
    function onMove(evt) {
      if (!data.length) return;
      var r = svg.getBoundingClientRect();
      var px = (evt.clientX - r.left) * W / r.width;
      var i = clamp(Math.round((px - m.l) / (pw / (n - 1))), 0, data.length - 1);
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      var d = data[i], lab = opts.labels[i];
      showTip(evt, lab.text, [
        { name: 'Inflation', value: fmt(d.pi, 2) + '%', color: cssVar('--pi') },
        { name: 'Unemployment', value: fmt(d.u, 2) + '%', color: cssVar('--u') },
        { name: 'Interest rate', value: fmt(d.i, 2) + '%' + (d.zlb ? ' (zero bound)' : ''), color: cssVar('--i') },
        { name: 'Money growth', value: fmt(d.mu, 1) + '%', color: cssVar('--mu') },
        { name: 'Output gap', value: fmt(d.y, 1) + '%' },
        { name: 'G / T (% of GDP)', value: fmt(d.G, 1) + ' / ' + fmt(d.T, 1) }
      ]);
    }
    hit.addEventListener('pointermove', onMove);
    hit.addEventListener('pointerdown', onMove);
    hit.addEventListener('pointerleave', function () { cross.setAttribute('visibility', 'hidden'); hideTip(); });
  }

  /* -------------------------------- IS-LM -------------------------------- */
  // opts: { cur, prev, trail:[{Y,r}], p, yBar }
  // cur/prev: records with Y, r, i, Ee, x, eta, G, T, eps, zlb.
  function isCurve(p, s) { // r as a function of Y along IS
    var A = p.Cbar - p.MPC * s.T + p.Ibar + s.G + s.eps;
    return function (Y) { return (A - (1 - p.MPC) * Y) / p.d; };
  }
  function lmCurve(p, s, zlb) { // r as a function of Y along LM (flat at i = 0)
    return function (Y) {
      var i = (p.e * Y - s.x + s.eta) / p.f;
      if (zlb) i = Math.max(0, i);
      return i - s.Ee;
    };
  }
  function islm(container, opts) {
    var W = Math.max(280, container.clientWidth || 420);
    var H = Math.round(clamp(W * 0.78, 270, 420));
    var m = { l: 40, r: 14, t: 14, b: 40 };
    var svg = svgFor(container, W, H);
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var cur = opts.cur, prev = opts.prev, p = opts.p;

    var xs = [cur.Y, 100], ys = [cur.r, p.rStar, -cur.Ee];
    if (prev) { xs.push(prev.Y); ys.push(prev.r); }
    (opts.trail || []).forEach(function (q) { xs.push(q.Y); ys.push(q.r); });
    var xlo = Math.min(92, Math.floor(Math.min.apply(null, xs) - 2)), xhi = Math.max(108, Math.ceil(Math.max.apply(null, xs) + 2));
    var ylo = Math.min(-2, Math.floor(Math.min.apply(null, ys) - 1)), yhi = Math.max(6, Math.ceil(Math.max.apply(null, ys) + 2));
    var sx = niceStep(xhi - xlo, 7), sy = niceStep(yhi - ylo, 6);
    xlo = Math.floor(xlo / sx) * sx; xhi = Math.ceil(xhi / sx) * sx;
    ylo = Math.floor(ylo / sy) * sy; yhi = Math.ceil(yhi / sy) * sy;
    var X = function (v) { return m.l + (v - xlo) * pw / (xhi - xlo); };
    var Y = function (v) { return m.t + (yhi - v) * ph / (yhi - ylo); };

    var clipId = 'isclip' + Math.floor(Math.random() * 1e6);
    var cp = el('clipPath', { id: clipId }, el('defs', null, svg));
    el('rect', { x: m.l, y: m.t, width: pw, height: ph }, cp);

    var ax = el('g', { 'class': 'ax' }, svg), v;
    for (v = xlo; v <= xhi + 1e-9; v += sx) {
      el('line', { 'class': 'grid', x1: X(v), x2: X(v), y1: m.t, y2: m.t + ph }, ax);
      el('text', { x: X(v), y: m.t + ph + 15, 'text-anchor': 'middle' }, ax, fmt(v, 0));
    }
    for (v = ylo; v <= yhi + 1e-9; v += sy) {
      el('line', { 'class': Math.abs(v) < 1e-9 ? 'base' : 'grid', x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v) }, ax);
      el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, ax, fmt(v, 0));
    }
    el('text', { 'class': 'title', x: m.l + pw / 2, y: H - 6, 'text-anchor': 'middle' }, ax, 'Output, Y (potential = 100)');
    el('text', { 'class': 'title', x: 12, y: m.t + ph / 2, transform: 'rotate(-90 12 ' + (m.t + ph / 2) + ')', 'text-anchor': 'middle' }, ax, 'Real interest rate, r (%)');

    var g = el('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    function sample(fn) {
      var pts = [], N = 40;
      for (var k = 0; k <= N; k++) { var yy = xlo + (xhi - xlo) * k / N; pts.push([X(yy), Y(fn(yy))]); }
      return pts;
    }
    function curves(s, ghost) {
      var cls = ghost ? ' ghost' : '';
      el('path', { 'class': 'curve is' + cls, d: path(sample(isCurve(p, s))) }, g);
      el('path', { 'class': 'curve lm' + cls, d: path(sample(lmCurve(p, s, p.zlb))) }, g);
    }
    // potential output
    el('line', { 'class': 'curve lras', x1: X(100), x2: X(100), y1: m.t, y2: m.t + ph }, g);
    if (prev) curves(prev, true);
    curves(cur, false);
    // neutral real rate guide
    el('line', { 'class': 'goal u', x1: m.l, x2: m.l + pw, y1: Y(p.rStar), y2: Y(p.rStar), opacity: 0.6 }, g);

    var trail = opts.trail || [];
    if (trail.length > 1) {
      el('path', { 'class': 'trail-line', d: path(trail.map(function (q) { return [X(q.Y), Y(q.r)]; })) }, g);
      trail.slice(0, -1).forEach(function (q, i) {
        el('circle', { 'class': 'trail', cx: X(q.Y), cy: Y(q.r), r: 2.5, opacity: (0.25 + 0.6 * (i + 1) / trail.length).toFixed(2) }, g);
      });
    }
    el('circle', { 'class': 'goalpt', cx: X(100), cy: Y(p.rStar), r: 7 }, svg);
    el('text', { 'class': 'goalpt-lbl', x: X(100) + 10, y: Y(p.rStar) + 18 }, svg, 'Goal');

    // labels
    var isF = isCurve(p, cur), lmF = lmCurve(p, cur, p.zlb);
    var isLx = xhi - 0.3, isLy = isF(isLx);
    if (isLy < ylo + 0.5) { isLy = ylo + 0.5; isLx = (p.Cbar - p.MPC * cur.T + p.Ibar + cur.G + cur.eps - p.d * isLy) / (1 - p.MPC); }
    el('text', { 'class': 'curve-lbl is', x: X(isLx) - 2, y: Y(isLy) - 6, 'text-anchor': 'end' }, svg, 'IS');
    var lmLx = xhi - 0.3, lmLy = lmF(lmLx);
    if (lmLy > yhi - 0.5) { lmLy = yhi - 0.5; lmLx = (p.f * (lmLy + cur.Ee) + cur.x - cur.eta) / p.e; }
    el('text', { 'class': 'curve-lbl lm', x: X(lmLx) - 2, y: Y(lmLy) + 16, 'text-anchor': 'end' }, svg, 'LM');
    el('text', { 'class': 'curve-lbl lras', x: X(100) + 5, y: m.t + 13 }, svg, 'Ȳ');
    if (cur.zlb) el('text', { 'class': 'zlb-lbl', x: X(xlo) + 6, y: Y(-cur.Ee) + 15 }, svg, 'i = 0: liquidity trap');

    var ex = X(cur.Y), ey = Y(cur.r);
    el('circle', { 'class': 'eqm', cx: ex, cy: ey, r: 6 }, svg);
    var right = ex < m.l + pw - 110;
    el('text', { 'class': 'eqm-lbl', x: right ? ex + 10 : ex - 10, y: ey - 9, 'text-anchor': right ? 'start' : 'end' }, svg,
      'Y ' + fmt(cur.Y) + ', r ' + fmt(cur.r) + '%, i ' + fmt(cur.i) + '%');
  }

  /* ----------------------------- Phillips curve ----------------------------- */
  // opts: { cur:{y,pi,Ee,nu}, prev, p, trail:[{y,pi}] }
  function phillips(container, opts) {
    var W = Math.max(240, container.clientWidth || 320);
    var H = Math.round(clamp(W * 0.7, 200, 300));
    var m = { l: 36, r: 12, t: 12, b: 36 };
    var svg = svgFor(container, W, H);
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var cur = opts.cur, prev = opts.prev, p = opts.p;
    var xs = [cur.y, 0], ys = [cur.pi, p.piStar, cur.Ee];
    if (prev) { xs.push(prev.y); ys.push(prev.pi); }
    (opts.trail || []).forEach(function (q) { xs.push(q.y); ys.push(q.pi); });
    var xlo = Math.min(-5, Math.floor(Math.min.apply(null, xs) - 1)), xhi = Math.max(5, Math.ceil(Math.max.apply(null, xs) + 1));
    var ylo = Math.min(-1, Math.floor(Math.min.apply(null, ys) - 1)), yhi = Math.max(5, Math.ceil(Math.max.apply(null, ys) + 1));
    var X = function (v) { return m.l + (v - xlo) * pw / (xhi - xlo); };
    var Y = function (v) { return m.t + (yhi - v) * ph / (yhi - ylo); };
    var ax = el('g', { 'class': 'ax' }, svg), v;
    var sx = niceStep(xhi - xlo, 6), sy = niceStep(yhi - ylo, 5);
    for (v = Math.ceil(xlo / sx) * sx; v <= xhi + 1e-9; v += sx) {
      el('line', { 'class': Math.abs(v) < 1e-9 ? 'base' : 'grid', x1: X(v), x2: X(v), y1: m.t, y2: m.t + ph }, ax);
      el('text', { x: X(v), y: m.t + ph + 14, 'text-anchor': 'middle' }, ax, (v > 0 ? '+' : '') + fmt(v, 0));
    }
    for (v = Math.ceil(ylo / sy) * sy; v <= yhi + 1e-9; v += sy) {
      el('line', { 'class': Math.abs(v) < 1e-9 ? 'base' : 'grid', x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v) }, ax);
      el('text', { x: m.l - 5, y: Y(v) + 4, 'text-anchor': 'end' }, ax, fmt(v, 0));
    }
    el('text', { 'class': 'title', x: m.l + pw / 2, y: H - 4, 'text-anchor': 'middle' }, ax, 'Output gap, Y − Ȳ (%)');
    el('text', { 'class': 'title', x: 11, y: m.t + ph / 2, transform: 'rotate(-90 11 ' + (m.t + ph / 2) + ')', 'text-anchor': 'middle' }, ax, 'Inflation (%)');
    var clipId = 'pcclip' + Math.floor(Math.random() * 1e6);
    var cp = el('clipPath', { id: clipId }, el('defs', null, svg));
    el('rect', { x: m.l, y: m.t, width: pw, height: ph }, cp);
    var g = el('g', { 'clip-path': 'url(#' + clipId + ')' }, svg);
    function pc(s, ghost) {
      el('line', { 'class': 'curve pc' + (ghost ? ' ghost' : ''), x1: X(xlo), y1: Y(s.Ee + s.nu + p.phi * xlo), x2: X(xhi), y2: Y(s.Ee + s.nu + p.phi * xhi) }, g);
    }
    if (prev) pc(prev, true);
    pc(cur, false);
    var trail = opts.trail || [];
    if (trail.length > 1) el('path', { 'class': 'trail-line', d: path(trail.map(function (q) { return [X(q.y), Y(q.pi)]; })) }, g);
    el('circle', { 'class': 'goalpt', cx: X(0), cy: Y(p.piStar), r: 6 }, svg);
    el('circle', { 'class': 'eqm', cx: X(cur.y), cy: Y(cur.pi), r: 5 }, svg);
    el('text', { 'class': 'curve-lbl pc', x: X(xhi) - 4, y: Y(cur.Ee + cur.nu + p.phi * xhi) - 6, 'text-anchor': 'end' }, svg, 'Phillips curve');
  }

  /* -------------------------------- budget -------------------------------- */
  // opts: { n, historyLen, labels, data:[{G,T}], Gbar, Tbar }
  function budget(container, opts) {
    var W = Math.max(240, container.clientWidth || 320);
    var H = Math.round(clamp(W * 0.45, 130, 190));
    var m = { l: 30, r: 54, t: 10, b: 20 };
    var svg = svgFor(container, W, H);
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var n = opts.n, data = opts.data;
    var vals = [opts.Gbar, opts.Tbar];
    data.forEach(function (d) { vals.push(d.G, d.T); });
    var lo = Math.floor(Math.min.apply(null, vals) - 1), hi = Math.ceil(Math.max.apply(null, vals) + 1);
    var st = niceStep(hi - lo, 3); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
    var X = function (i) { return m.l + (n > 1 ? i * pw / (n - 1) : 0); };
    var Y = function (v) { return m.t + (hi - v) * ph / (hi - lo); };
    var ax = el('g', { 'class': 'ax' }, svg);
    for (var v = lo; v <= hi + 1e-9; v += st) {
      el('line', { 'class': 'grid', x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v) }, ax);
      el('text', { x: m.l - 5, y: Y(v) + 4, 'text-anchor': 'end' }, ax, fmt(v, 0));
    }
    opts.labels.forEach(function (lab, i) { if (lab.year > 0 && lab.q === 1) el('text', { x: X(i), y: H - 6, 'text-anchor': 'middle' }, ax, 'Y' + lab.year); });
    var x0 = X(opts.historyLen - 0.5);
    el('rect', { 'class': 'term-shade', x: x0, y: m.t, width: X(n - 1) - x0, height: ph }, svg);
    [['G', 'g'], ['T', 't']].forEach(function (s) {
      var pts = [];
      data.forEach(function (d, i) { // step line: settings in force
        if (i > 0) pts.push([X(i) - pw / (n - 1) / 2, Y(d[s[0]])]);
        pts.push([X(i), Y(d[s[0]])]);
      });
      el('path', { 'class': 'series ' + s[1], d: path(pts), 'stroke-width': 2 }, svg);
      var li = data.length - 1;
      var t = el('text', { 'class': 'endlbl', x: X(li) + 7, y: Y(data[li][s[0]]) + 4 }, svg);
      el('tspan', null, t, s[0] + ' ' + fmt(data[li][s[0]], 1));
    });
  }

  /* ------------------------------ compare ------------------------------ */
  // opts: { title, key, goal, runs:{you,rules,passive}, labels }
  function compare(container, opts) {
    var W = Math.max(240, container.clientWidth || 300);
    var H = Math.round(clamp(W * 0.62, 170, 230));
    var m = { l: 30, r: 10, t: 10, b: 22 };
    var svg = svgFor(container, W, H);
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var runs = opts.runs, key = opts.key, n = runs.you.length;
    var keys = ['passive', 'rules', 'you'];
    var vals = [opts.goal === null ? 0 : opts.goal];
    keys.forEach(function (r) { runs[r].forEach(function (d) { vals.push(d[key]); }); });
    var lo = Math.floor(Math.min.apply(null, vals) - 0.3), hi = Math.ceil(Math.max.apply(null, vals) + 0.3);
    var st = niceStep(hi - lo, 4); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
    var X = function (i) { return m.l + i * pw / Math.max(1, n - 1); };
    var Y = function (v) { return m.t + (hi - v) * ph / (hi - lo); };
    var ax = el('g', { 'class': 'ax' }, svg);
    for (var v = lo; v <= hi + 1e-9; v += st) {
      el('line', { 'class': Math.abs(v) < 1e-9 ? 'base' : 'grid', x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v) }, ax);
      el('text', { x: m.l - 5, y: Y(v) + 4, 'text-anchor': 'end' }, ax, fmt(v, 0));
    }
    for (var q = 0; q < n; q += 4) el('text', { x: X(q), y: H - 6, 'text-anchor': q === 0 ? 'start' : 'middle' }, ax, 'Y' + (q / 4 + 1));
    if (opts.goal !== null) el('line', { 'class': 'cmp-goal', x1: m.l, x2: m.l + pw, y1: Y(opts.goal), y2: Y(opts.goal) }, svg);
    var cls = { passive: 'cmp-hold', rules: 'cmp-taylor', you: 'cmp-you' };
    keys.forEach(function (r) {
      el('path', { 'class': cls[r], d: path(runs[r].map(function (d, i) { return [X(i), Y(d[key])]; })) }, svg);
    });
    var hit = el('rect', { 'class': 'hit', x: m.l, y: m.t, width: pw, height: ph }, svg);
    var cross = el('line', { 'class': 'cross', y1: m.t, y2: m.t + ph, visibility: 'hidden' }, svg);
    hit.addEventListener('pointermove', function (evt) {
      var r = svg.getBoundingClientRect();
      var i = clamp(Math.round(((evt.clientX - r.left) * W / r.width - m.l) / (pw / Math.max(1, n - 1))), 0, n - 1);
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
      showTip(evt, opts.title + ', ' + opts.labels[i], [
        { name: 'Your policy', value: fmt(runs.you[i][key], 2) + '%', color: cssVar('--ink') },
        { name: 'Both on rules', value: fmt(runs.rules[i][key], 2) + '%', color: cssVar('--accent') },
        { name: 'Passive', value: fmt(runs.passive[i][key], 2) + '%', color: cssVar('--muted') }
      ]);
    });
    hit.addEventListener('pointerleave', function () { cross.setAttribute('visibility', 'hidden'); hideTip(); });
  }

  root.ISLMCharts = { timeSeries: timeSeries, islm: islm, phillips: phillips, budget: budget, compare: compare, hideTip: hideTip };
})(window);
