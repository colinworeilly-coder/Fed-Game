/*
 * Crowding Out: model engine
 * --------------------------
 * A quarterly version of the IS-LM model in Mankiw, Macroeconomics
 * (ch. 11-12), closed by the Phillips curve and Okun's law of ch. 14.
 * Closed economy: no trade, no exchange rate.
 *
 * Output is an index with potential output Ybar = 100, so Y - 100 is the
 * output gap in percent. G, T and real money balances are in percent of
 * potential output. All rates are percent per year.
 *
 *   Consumption :  C = Cbar + MPC*(Y - T)
 *   Investment  :  I = Ibar - d*r
 *   IS          :  Y = C + I + G + eps                 (eps: IS shocks)
 *   Fisher      :  r = i - Ee                          (ex ante real rate)
 *   LM          :  x = e*Y - f*i + eta, i >= 0         (x = M/P in % of Ybar; eta: money-demand shocks)
 *   Money       :  x_t = x_{t-1}*(1 + (mu - pi_{t-1} - gBar)/400)
 *                  (the price level is sticky within the quarter: P_t is set by
 *                  last quarter's inflation; potential output grows at gBar)
 *   Phillips    :  pi = Ee + phi*(Y - 100) + nu        (nu: supply shocks)
 *   Okun        :  u = uN - (Y - 100)/okun
 *   Expectations:  Ee_{t+1} = (1-a)*[Ee + lambda*(pi - Ee)] + a*piStar
 *                  (a = 0 is Mankiw's purely adaptive case)
 *   Debt        :  debt_{t+1} = debt + (G - T)/4 + debt*(r - gBar)/400
 *
 * The Fed chooses money growth mu each quarter; the fiscal authority chooses
 * G and T, which take effect fiscalLag quarters later (the inside lag).
 * When the LM curve would put i below zero, i = 0 and output is set by IS
 * alone: the liquidity trap.
 *
 * Works in the browser (window.ISLM) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    MPC: 0.75,      // marginal propensity to consume
    d: 1.0,         // investment lost per point of the real rate, % of potential GDP
    e: 1.0,         // money demand: income sensitivity
    f: 1.5,         // money demand: interest sensitivity (% of GDP per point of i)
    Ishare: 17,     // investment at the neutral real rate, % of GDP (sets Ibar)
    phi: 0.3,       // Phillips-curve slope: inflation per point of output gap
    lambda: 0.3,    // adaptive-expectations speed (per quarter)
    anchor: 0.12,   // pull of expectations toward piStar each quarter
    anchored: true, // false = purely adaptive expectations (Mankiw's default)
    piStar: 2.0,    // inflation goal
    uN: 5.0,        // natural rate of unemployment
    rStar: 2.0,     // neutral real interest rate
    gBar: 3.0,      // growth of potential output
    okun: 2.0,      // Okun's law: points of output gap per point of unemployment
    Gbar: 20,       // baseline government purchases, % of GDP
    Tbar: 19,       // baseline taxes, % of GDP (a 1% deficit keeps debt/GDP constant when r - g = -1)
    debt0: 100,     // starting government debt, % of GDP
    muStep: 0.5,    // one click of money growth
    gStep: 0.5,     // one click of G or T
    muMin: -10, muMax: 20,
    gMin: 10, gMax: 35,
    fiscalLag: 1,   // quarters between a fiscal decision and its effect
    zlb: true,      // enforce the zero lower bound on i
    taylorGap: 1.0, // the computer Fed's Taylor-rule weight on the output gap (Taylor 1999)
    quarters: 16,   // length of the term
    history: 6,     // pre-game quarters shown on the chart
    noiseIS: 0.5,   // s.d. of IS noise innovations
    rhoIS: 0.5,     // persistence of IS noise
    noiseLM: 0.4,   // s.d. of money-demand noise
    noiseNu: 0.2    // s.d. of supply noise
  };

  /* ---------------- random numbers (seeded, reproducible) ---------------- */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gaussian(rand) {
    var u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function roundStep(x, step) { return Math.round(x / step) * step; }

  /* ---------------------------- scenarios ---------------------------- */
  // Each scenario gives its contribution k quarters after it hits to the IS
  // shift (d, % of GDP), the money-demand shift (m, % of GDP: positive means
  // people want to hold more money, LM shifts left) and the supply shock (c,
  // points of inflation). Categories follow Mankiw's shocks to IS, shocks to
  // LM, and supply shocks in the Phillips curve.

  function geo(size, rho) { return function (k) { return size * Math.pow(rho, k); }; }
  function seq(arr, tail) { return function (k) { return k < arr.length ? arr[k] : (tail || 0); }; }

  var SCENARIOS = {
    fear: {
      name: 'A wave of pessimism',
      kind: 'Negative IS shock',
      curve: 'IS shifts left',
      blurb: 'Consumers and firms turn gloomy. Households save more and firms postpone investment, so planned spending falls at every interest rate.',
      lesson: 'Mankiw\'s shock to the IS curve: output and the interest rate both fall. Either faster money growth (LM right) or fiscal expansion (IS back to the right) can restore output, but they leave the interest rate, investment and the debt in different places.',
      d: geo(-3.0, 0.85)
    },
    boom: {
      name: 'Investment and stock-market boom',
      kind: 'Positive IS shock',
      curve: 'IS shifts right',
      blurb: 'Optimism about new technology sends stock prices up. Firms rush to build and households spend out of their new wealth.',
      lesson: 'A rightward IS shift raises output and the interest rate. Left alone, the boom pushes inflation up through the Phillips curve; the LM curve then drifts left on its own as prices rise and real balances fall.',
      d: geo(3.0, 0.9)
    },
    financial: {
      name: 'Financial crisis',
      kind: 'Large negative IS shock plus a flight to liquidity',
      curve: 'IS shifts far left; LM shifts left as money demand jumps',
      blurb: 'A collapse in asset prices triggers bank failures. Lending freezes, spending collapses, and frightened savers pile into cash and deposits.',
      lesson: 'The liquidity trap (Mankiw\'s case study): the interest rate hits zero, the LM curve goes flat, and more money no longer lowers the rate or raises output. Fiscal policy gets the full Keynesian-cross multiplier because there is no crowding out.',
      d: geo(-5.0, 0.9), m: geo(4.0, 0.8)
    },
    oil: {
      name: 'Oil price shock',
      kind: 'Adverse supply shock',
      curve: 'The Phillips curve shifts up; IS shifts left a little',
      blurb: 'War cuts world oil supply and the price of oil doubles. Firms pass on higher costs, and households have less left to spend on other goods.',
      lesson: 'Mankiw\'s supply-shock dilemma: the Phillips curve shifts up, so policy can hold unemployment down and accept higher inflation (accommodate) or hold inflation down and accept a recession, but not both.',
      d: geo(-1.0, 0.75), c: seq([2, 1.5, 1, 0.5])
    },
    liquidity: {
      name: 'Flight to cash',
      kind: 'Positive money-demand shock',
      curve: 'LM shifts left',
      blurb: 'Nervous investors pull out of risky assets and hold more money. The demand for real balances jumps even though nothing has happened to spending plans.',
      lesson: 'Mankiw\'s shock to the LM curve: with a fixed money supply, higher money demand raises the interest rate and lowers output. The textbook answer is to accommodate the shock by expanding the money supply, which is what an interest-rate target would do automatically.',
      m: geo(3.0, 0.85)
    },
    innovation: {
      name: 'Financial innovation',
      kind: 'Negative money-demand shock',
      curve: 'LM shifts right',
      blurb: 'New payment apps and interest-bearing accounts mean people need far less cash and checking balances for the same spending.',
      lesson: 'A fall in money demand shifts LM right: the interest rate falls and output rises. A Fed that keeps money growth constant (a k-percent rule) lets inflation rise; the money-demand instability of the 1980s led the Fed to target interest rates instead.',
      m: seq([-3, -3, -3, -3, -3, -3, -3, -3, -2, -1])
    },
    tech: {
      name: 'Favorable supply shock',
      kind: 'Favorable supply shock',
      curve: 'The Phillips curve shifts down; IS shifts right a little',
      blurb: 'Cheaper energy and faster productivity growth lower firms\' costs. Prices rise more slowly than expected, and firms invest to adopt the new tools.',
      lesson: 'A favorable supply shock lowers inflation at any level of output. Policy can let output run a little above potential without stoking inflation, as in the late 1990s.',
      d: geo(0.5, 0.8), c: seq([-1.5, -1, -0.5])
    },
    pandemic: {
      name: 'Pandemic',
      kind: 'IS collapse, then a rebound with supply bottlenecks',
      curve: 'IS shifts far left, then right; the Phillips curve shifts up as supply chains snarl',
      blurb: 'A new virus closes offices, schools and factories. Spending collapses. When the economy reopens, pent-up demand floods back while supply chains are still tangled.',
      lesson: 'Shocks can reverse. Stimulus that is right for the collapse can be too much for the rebound, and a supply shock on top makes the trade-off worse. Both policies have to turn around in time.',
      d: seq([-5, -1.5, 2, 2.5, 2.5, 2, 1.5, 1, 0.5]), c: seq([0, 0, 1, 1.5, 1, 0.5])
    },
    none: {
      name: 'No major shock',
      kind: 'Only small random disturbances',
      curve: 'Small shifts in IS, LM and the Phillips curve',
      blurb: 'The economy is buffeted only by ordinary, small surprises.',
      lesson: 'Even without a big shock, two policymakers overreacting to noise, and to each other, can create the instability they are trying to avoid.'
    }
  };
  var SCENARIO_KEYS = ['fear', 'boom', 'financial', 'oil', 'liquidity', 'innovation', 'tech', 'pandemic'];

  /* ----------------------------- parameters ----------------------------- */

  function mergeParams(over) {
    var p = {}, k;
    for (k in DEFAULTS) p[k] = DEFAULTS[k];
    if (over) for (k in over) if (over[k] !== undefined && over[k] !== null) p[k] = over[k];
    p.anchored = p.anchored !== false && p.anchored !== 'false' && p.anchored !== 0;
    p.zlb = p.zlb !== false && p.zlb !== 'false' && p.zlb !== 0;
    p.fiscalLag = clamp(Math.round(Number(p.fiscalLag) || 0), 0, 4);
    // Derived constants.
    p.muBar = p.piStar + p.gBar;                           // neutral money growth
    p.Ibar = p.Ishare + p.d * p.rStar;                     // investment intercept
    p.Cbar = 100 - p.Ishare - p.Gbar - p.MPC * (100 - p.Tbar); // consumption intercept
    p.x0 = p.e * 100 - p.f * (p.rStar + p.piStar);         // steady-state real balances
    p.D = (1 - p.MPC) + p.d * p.e / p.f;                   // IS-LM denominator
    return p;
  }

  // Impact multipliers of the IS-LM system (for the model dialog and tests).
  function multipliers(p) {
    return {
      cross: 1 / (1 - p.MPC),                 // Keynesian-cross spending multiplier
      G: 1 / p.D,                             // dY/dG with LM crowding out
      T: -p.MPC / p.D,                        // dY/dT
      iG: p.e / (p.f * p.D),                  // di/dG
      M: (p.d / p.f) / p.D,                   // dY/dx (x = M/P in % of GDP)
      iM: -(1 - p.e * (p.d / p.f) / p.D) / p.f // di/dx
    };
  }

  /* ------------------------------- shocks ------------------------------- */

  function drawShocks(p, seed, scenarioKey, onset) {
    var rand = mulberry32(seed);
    var n = p.history + p.quarters + 60; // extra quarters so counterfactual tests can run longer
    var raw = [], en = 0;
    for (var t = 0; t < n; t++) {
      en = p.rhoIS * en + p.noiseIS * gaussian(rand);
      raw.push({ eps: en, eta: p.noiseLM * gaussian(rand), nu: p.noiseNu * gaussian(rand) });
    }
    var key = scenarioKey;
    if (!key || key === 'random') key = SCENARIO_KEYS[Math.floor(rand() * SCENARIO_KEYS.length)];
    if (!SCENARIOS[key]) key = 'none';
    if (onset === undefined || onset === null) onset = 2 + Math.floor(rand() * 4);
    var sc = SCENARIOS[key];
    var shocks = raw.map(function (r, t) {
      var k = (t - p.history + 1) - onset;
      var eps = r.eps, eta = r.eta, nu = r.nu;
      if (k >= 0) {
        if (sc.d) eps += sc.d(k);
        if (sc.m) eta += sc.m(k);
        if (sc.c) nu += sc.c(k);
      }
      return { eps: eps, eta: eta, nu: nu };
    });
    return { key: key, onset: onset, shocks: shocks };
  }

  function initialState(p) {
    return {
      x: p.x0, pi: p.piStar, Ee: p.piStar, EeNext: p.piStar, Y: 100, y: 0, i: p.rStar + p.piStar, r: p.rStar,
      u: p.uN, debt: p.debt0, P: 100, M: p.x0, mu: p.muBar, G: p.Gbar, T: p.Tbar, Gset: p.Gbar, Tset: p.Tbar
    };
  }

  /* -------------------------------- step -------------------------------- */
  // One quarter. `dec` = { mu, G, T, Gset, Tset }: money growth this quarter,
  // the fiscal settings in force, and the fiscal decisions taken this quarter.
  function step(p, prev, dec, sh) {
    var mu = clamp(dec.mu, p.muMin, p.muMax);
    var G = clamp(dec.G, p.gMin, p.gMax), T = clamp(dec.T, p.gMin, p.gMax);
    var x = prev.x * (1 + (mu - prev.pi - p.gBar) / 400);
    var Ee = prev.EeNext;
    var eps = sh.eps, eta = sh.eta, nu = sh.nu;
    var A = p.Cbar - p.MPC * T + p.Ibar + G + eps + p.d * Ee; // IS intercept in i-space
    var Y = (A + (p.d / p.f) * (x - eta)) / p.D;
    var i = (p.e * Y - x + eta) / p.f;
    var zlb = false;
    if (p.zlb && i < 0) { i = 0; zlb = true; Y = A / (1 - p.MPC); }
    var r = i - Ee, y = Y - 100;
    var C = p.Cbar + p.MPC * (Y - T), I = p.Ibar - p.d * r;
    var pi = Ee + p.phi * y + nu;
    var u = Math.max(0.5, p.uN - y / p.okun);
    var g = p.gBar + 4 * (Y - prev.Y);
    var a = p.anchored ? p.anchor : 0;
    var EeNext = (1 - a) * (Ee + p.lambda * (pi - Ee)) + a * p.piStar;
    var deficit = G - T;
    var debt = prev.debt + deficit / 4 + prev.debt * (r - p.gBar) / 400;
    var P = prev.P * (1 + prev.pi / 400), M = prev.M * (1 + mu / 400);
    return {
      mu: mu, x: x, G: G, T: T, Gset: dec.Gset === undefined ? G : clamp(dec.Gset, p.gMin, p.gMax),
      Tset: dec.Tset === undefined ? T : clamp(dec.Tset, p.gMin, p.gMax),
      i: i, r: r, Y: Y, y: y, C: C, I: I, pi: pi, Ee: Ee, EeNext: EeNext, u: u, g: g,
      deficit: deficit, debt: debt, eps: eps, eta: eta, nu: nu, zlb: zlb, P: P, M: M,
      lmFlat: -Ee // real rate at which LM goes flat (i = 0)
    };
  }

  /* --------------------------- computer policies --------------------------- */

  var FED_RULES = {
    // Friedman's k-percent rule: money grows at its neutral rate, whatever happens.
    kpercent: { name: 'Constant money growth', short: 'k-percent rule', fn: function (p) { return p.muBar; } },
    // A Taylor rule implemented through the money supply: pick money growth so
    // that, at last quarter's output, the LM curve delivers the Taylor rate.
    taylor: {
      name: 'Taylor rule', short: 'Taylor rule',
      fn: function (p, hist) {
        var last = hist[hist.length - 1];
        var n = Math.min(4, hist.length), pi4 = 0;
        for (var j = 1; j <= n; j++) pi4 += hist[hist.length - j].pi / n;
        var iStar = p.rStar + pi4 + 0.5 * (pi4 - p.piStar) + p.taylorGap * last.y;
        if (p.zlb) iStar = Math.max(0, iStar);
        // Move real balances from where they were by what the LM curve needs
        // (this uses last quarter's observed money demand, shocks included).
        var xT = last.x + p.f * (last.i - iStar);
        var mu = 400 * (xT / last.x - 1) + last.pi + p.gBar;
        return clamp(roundStep(mu, p.muStep), p.muMin, p.muMax);
      }
    }
  };
  var FISCAL_RULES = {
    // Leave the budget alone.
    passive: { name: 'Fixed budget', short: 'fixed budget', fn: function (p) { return { G: p.Gbar, T: p.Tbar }; } },
    // Lean against last quarter's output gap with government purchases.
    countercyclical: {
      name: 'Countercyclical spending', short: 'countercyclical rule',
      fn: function (p, hist) {
        var last = hist[hist.length - 1];
        return { G: clamp(roundStep(p.Gbar - 0.5 * last.y, p.gStep), p.gMin, p.gMax), T: p.Tbar };
      }
    }
  };

  /* ----------------------------- Game object ----------------------------- */

  function Game(opts) {
    opts = opts || {};
    this.p = mergeParams(opts.params);
    this.seed = (opts.seed === undefined || opts.seed === null) ? Math.floor(Math.random() * 1e9) : opts.seed >>> 0;
    var drawn = drawShocks(this.p, this.seed, opts.scenario, opts.onset);
    this.scenarioKey = drawn.key;
    this.scenario = SCENARIOS[drawn.key];
    this.onset = drawn.onset;
    this.shocks = drawn.shocks;
    this.hist = [];
    var p = this.p, prev = initialState(p);
    for (var t = 0; t < p.history; t++) {
      prev = step(p, prev, { mu: p.muBar, G: p.Gbar, T: p.Tbar, Gset: p.Gbar, Tset: p.Tbar }, this.shocks[t]);
      this.hist.push(prev);
    }
  }

  Game.prototype.quarter = function () { return this.hist.length - this.p.history; };
  Game.prototype.done = function () { return this.quarter() >= this.p.quarters; };
  Game.prototype.last = function () { return this.hist[this.hist.length - 1]; };
  Game.prototype.played = function () { return this.hist.slice(this.p.history); };

  // The fiscal settings in force this quarter: the decisions taken fiscalLag quarters ago.
  function inForce(p, hist, dec) {
    if (p.fiscalLag === 0) return { G: dec.G, T: dec.T };
    var src = hist[hist.length - p.fiscalLag];
    return { G: src.Gset, T: src.Tset };
  }
  // What the fiscal decision taken this quarter will do, given the lag (for the UI).
  Game.prototype.pendingFiscal = function () {
    var p = this.p, out = [];
    for (var k = 1; k <= p.fiscalLag; k++) {
      var src = this.hist[this.hist.length - p.fiscalLag + k - 1];
      if (src) out.push({ inQuarters: k - 1, G: src.Gset, T: src.Tset });
    }
    return out;
  };

  // dec = { mu, G, T }: money growth for this quarter and the fiscal decisions taken now.
  Game.prototype.play = function (dec) {
    if (this.done()) return null;
    var p = this.p, t = this.hist.length;
    var eff = inForce(p, this.hist, dec);
    var rec = step(p, this.last(), { mu: dec.mu, G: eff.G, T: eff.T, Gset: dec.G, Tset: dec.T }, this.shocks[t]);
    this.hist.push(rec);
    return rec;
  };

  // The computer's decision for a role, given the history so far.
  Game.prototype.ruleDecision = function (fedKey, fiscalKey, hist) {
    hist = hist || this.hist;
    var out = {};
    if (fedKey) out.mu = FED_RULES[fedKey].fn(this.p, hist);
    if (fiscalKey) { var fd = FISCAL_RULES[fiscalKey].fn(this.p, hist); out.G = fd.G; out.T = fd.T; }
    return out;
  };

  // Replay the same shocks with both roles on rules (or with one role's
  // human decisions kept, via `keep`: { mu: [...] } or { G: [...], T: [...] }).
  Game.prototype.counterfactual = function (rules, quarters) {
    var p = this.p, hist = this.hist.slice(0, p.history);
    var n = quarters || p.quarters;
    for (var t = p.history; t < p.history + n; t++) {
      var dec = this.ruleDecision(rules.fed, rules.fiscal, hist);
      if (rules.keep) {
        var k = t - p.history, kp = rules.keep;
        if (kp.mu) dec.mu = kp.mu[k];
        if (kp.G) { dec.G = kp.G[k]; dec.T = kp.T[k]; }
      }
      var eff = inForce(p, hist, dec);
      hist.push(step(p, hist[hist.length - 1], { mu: dec.mu, G: eff.G, T: eff.T, Gset: dec.G, Tset: dec.T }, this.shocks[t]));
    }
    return hist;
  };

  /* ------------------------------- scoring ------------------------------- */

  function score(p, records) {
    var n = records.length;
    if (!n) return null;
    var sPi = 0, sU = 0, worstPi = records[0], worstU = records[0];
    records.forEach(function (r) {
      sPi += Math.pow(r.pi - p.piStar, 2);
      sU += Math.pow(r.u - p.uN, 2);
      if (Math.abs(r.pi - p.piStar) > Math.abs(worstPi.pi - p.piStar)) worstPi = r;
      if (Math.abs(r.u - p.uN) > Math.abs(worstU.u - p.uN)) worstU = r;
    });
    var dist = Math.sqrt((sPi + sU) / n);
    return { rmsPi: Math.sqrt(sPi / n), rmsU: Math.sqrt(sU / n), dist: dist, worstPi: worstPi.pi, worstU: worstU.u, verdict: verdict(dist) };
  }

  var GRADES = ['A', 'B', 'C', 'D', 'F'];
  function gradeOf(dist) { return dist < 0.7 ? 0 : dist < 1.0 ? 1 : dist < 1.3 ? 2 : dist < 2.0 ? 3 : 4; }
  var FED_TITLES = ['Reappointed with acclaim', 'Reappointed', 'Narrowly reappointed', 'Not reappointed', 'Not reappointed'];
  var FISCAL_TITLES = ['Re-elected in a landslide', 'Re-elected', 'Narrowly re-elected', 'Voted out', 'Voted out'];
  function verdict(dist, role, debtPenalty) {
    var k = Math.min(4, gradeOf(dist) + (debtPenalty || 0));
    var titles = role === 'fiscal' ? FISCAL_TITLES : FED_TITLES;
    return { grade: GRADES[k], title: titles[k], ok: k <= 2 };
  }

  // The debt check for the fiscal side: how much debt rose over the term.
  function debtCheck(p, startDebt, endDebt) {
    var delta = endDebt - startDebt;
    var label = delta <= 5 ? 'Sound' : delta <= 12 ? 'Watch' : 'Unsustainable';
    return { delta: delta, label: label, penalty: delta > 12 ? 1 : 0 };
  }

  Game.prototype.score = function (records) { return score(this.p, records || this.played()); };
  Game.prototype.debtCheck = function (records) {
    records = records || this.played();
    return debtCheck(this.p, this.hist[this.p.history - 1].debt, records[records.length - 1].debt);
  };

  var api = {
    DEFAULTS: DEFAULTS, SCENARIOS: SCENARIOS, SCENARIO_KEYS: SCENARIO_KEYS,
    FED_RULES: FED_RULES, FISCAL_RULES: FISCAL_RULES,
    Game: Game, step: step, score: score, verdict: verdict, debtCheck: debtCheck, gradeOf: gradeOf,
    mergeParams: mergeParams, multipliers: multipliers, mulberry32: mulberry32, roundStep: roundStep, clamp: clamp
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ISLM = api;
})(typeof window !== 'undefined' ? window : this);
