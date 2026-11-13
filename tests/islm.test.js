'use strict';
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/islm-model.js');
const News = require('../js/islm-news.js');

const quiet = { noiseIS: 0, noiseLM: 0, noiseNu: 0 };
const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const neutral = (g) => ({ mu: g.p.muBar, G: g.p.Gbar, T: g.p.Tbar });
const PASSIVE = { fed: 'kpercent', fiscal: 'passive' };
const TAYLOR = { fed: 'taylor', fiscal: 'passive' };
const RULES = { fed: 'taylor', fiscal: 'countercyclical' };

test('with no shocks and neutral settings the economy stays at the goals', () => {
  const g = new M.Game({ seed: 1, scenario: 'none', params: quiet });
  for (let q = 0; q < g.p.quarters; q++) g.play(neutral(g));
  for (const r of g.hist) {
    close(r.Y, 100); close(r.pi, g.p.piStar); close(r.u, g.p.uN); close(r.i, g.p.rStar + g.p.piStar);
    close(r.x, g.p.x0); close(r.debt, g.p.debt0, 1e-6); close(r.g, g.p.gBar);
  }
});

test('every quarter satisfies IS, LM and the Phillips curve', () => {
  const g = new M.Game({ seed: 42, scenario: 'oil' });
  let q = 0;
  while (!g.done()) { q++; g.play({ mu: 5 + 3 * Math.sin(q), G: 20 + (q % 3), T: 19 }); }
  const p = g.p;
  for (const r of g.hist) {
    close(r.Y, r.C + r.I + r.G + r.eps, 1e-9);                          // IS: Y = C + I + G
    close(r.C, p.Cbar + p.MPC * (r.Y - r.T), 1e-9);                       // consumption function
    close(r.I, p.Ibar - p.d * r.r, 1e-9);                                 // investment function
    close(r.r, r.i - r.Ee, 1e-9);                                         // Fisher
    if (!r.zlb) close(r.x, p.e * r.Y - p.f * r.i + r.eta, 1e-9);          // LM: M/P = L(i, Y)
    else assert.equal(r.i, 0);
    close(r.pi, r.Ee + p.phi * r.y + r.nu, 1e-9);                         // Phillips curve
    close(r.u, Math.max(0.5, p.uN - r.y / p.okun), 1e-9);                 // Okun's law
  }
});

test('crowding out: higher G raises output and the interest rate, by less than the Keynesian-cross multiplier', () => {
  const base = new M.Game({ seed: 3, scenario: 'none', params: Object.assign({ fiscalLag: 0 }, quiet) });
  const more = new M.Game({ seed: 3, scenario: 'none', params: Object.assign({ fiscalLag: 0 }, quiet) });
  base.play(neutral(base)); more.play(Object.assign(neutral(more), { G: more.p.Gbar + 2 }));
  const dY = more.last().Y - base.last().Y, di = more.last().i - base.last().i;
  const m = M.multipliers(more.p);
  assert.ok(dY > 0 && di > 0);
  close(dY, 2 * m.G, 1e-9);
  assert.ok(dY < 2 * m.cross, 'crowding out makes the IS-LM multiplier smaller than 1/(1-MPC)');
  assert.ok(more.last().I < base.last().I, 'investment is crowded out');
  // A tax cut works too, but less than the same change in G.
  const cut = new M.Game({ seed: 3, scenario: 'none', params: Object.assign({ fiscalLag: 0 }, quiet) });
  cut.play(Object.assign(neutral(cut), { T: cut.p.Tbar - 2 }));
  assert.ok(cut.last().Y > base.last().Y && cut.last().Y < more.last().Y);
});

test('faster money growth lowers the interest rate and raises output; slower does the opposite', () => {
  const base = new M.Game({ seed: 3, scenario: 'none', params: quiet });
  const loose = new M.Game({ seed: 3, scenario: 'none', params: quiet });
  const tight = new M.Game({ seed: 3, scenario: 'none', params: quiet });
  base.play(neutral(base)); loose.play(Object.assign(neutral(loose), { mu: 15 })); tight.play(Object.assign(neutral(tight), { mu: -5 }));
  assert.ok(loose.last().i < base.last().i && loose.last().Y > base.last().Y && loose.last().pi > base.last().pi);
  assert.ok(tight.last().i > base.last().i && tight.last().Y < base.last().Y && tight.last().u > base.last().u);
});

test('liquidity trap: at a zero interest rate money is ineffective and fiscal policy gets the full multiplier', () => {
  const mk = () => new M.Game({ seed: 1, scenario: 'financial', onset: 1, params: Object.assign({ fiscalLag: 0 }, quiet) });
  const a = mk(), b = mk(), c = mk();
  // Hold money growth and raise taxes until the crisis has driven the rate
  // well below zero, then branch.
  const austere = (g) => Object.assign(neutral(g), { T: g.p.Tbar + 2 });
  for (let n = 0; n < 5; n++) { a.play(austere(a)); b.play(austere(b)); c.play(austere(c)); }
  assert.ok(a.last().zlb, 'the crisis drives the interest rate to zero');
  a.play(austere(a)); b.play(Object.assign(austere(b), { mu: 20 })); c.play(Object.assign(austere(c), { G: c.p.Gbar + 0.25 }));
  assert.ok(a.last().zlb && b.last().zlb && c.last().zlb, 'a small fiscal push leaves the economy in the trap');
  assert.equal(a.last().i, 0);
  close(a.last().Y, b.last().Y, 1e-9, 'more money leaves output unchanged');
  close(c.last().Y - a.last().Y, 0.25 * M.multipliers(c.p).cross, 1e-9);
  // Without the zero bound the rate would be negative.
  const noZlb = new M.Game({ seed: 1, scenario: 'financial', onset: 1, params: Object.assign({ zlb: false }, quiet) });
  for (let n = 0; n < 6; n++) noZlb.play(neutral(noZlb));
  assert.ok(noZlb.last().i < 0 && !noZlb.last().zlb);
});

test('fiscal decisions take effect after the inside lag', () => {
  for (const lag of [0, 1, 2]) {
    const g = new M.Game({ seed: 2, scenario: 'none', params: Object.assign({ fiscalLag: lag }, quiet) });
    g.play(Object.assign(neutral(g), { G: 24 }));
    for (let q = 0; q < 3; q++) g.play(neutral(g));
    const pl = g.played();
    assert.equal(pl[0].Gset, 24);
    assert.equal(pl[lag].G, 24, `lag ${lag}: G in force ${lag} quarters later`);
    if (lag > 0) assert.equal(pl[0].G, g.p.Gbar);
    assert.equal(pl[lag + 1].G, g.p.Gbar);
  }
});

test('debt accounting: deficits add to debt, and the baseline keeps the debt ratio constant', () => {
  const g = new M.Game({ seed: 1, scenario: 'none', params: Object.assign({ fiscalLag: 0 }, quiet) });
  g.play(neutral(g));
  close(g.last().debt, g.p.debt0, 1e-6);
  g.play(Object.assign(neutral(g), { G: g.p.Gbar + 4 }));
  const r = g.last();
  assert.ok(r.debt > g.p.debt0, 'a bigger deficit raises debt');
  assert.equal(r.deficit, 4 + g.p.Gbar - g.p.Tbar);
  assert.equal(M.debtCheck(g.p, 100, 103).label, 'Sound');
  assert.equal(M.debtCheck(g.p, 100, 110).label, 'Watch');
  assert.equal(M.debtCheck(g.p, 100, 115).penalty, 1);
  assert.equal(M.verdict(0.5, 'fiscal', 1).grade, 'B');
});

test('the same seed reproduces the same economy; counterfactuals use the same shocks', () => {
  const a = new M.Game({ seed: 99 }), b = new M.Game({ seed: 99 });
  assert.equal(a.scenarioKey, b.scenarioKey); assert.equal(a.onset, b.onset);
  for (let q = 0; q < 16; q++) { a.play({ mu: 6, G: 21, T: 19 }); b.play({ mu: 6, G: 21, T: 19 }); }
  assert.deepEqual(a.hist, b.hist);
  const g = new M.Game({ seed: 8, scenario: 'fear' });
  while (!g.done()) g.play(neutral(g));
  g.counterfactual(PASSIVE).forEach((r, t) => close(r.pi, g.hist[t].pi, 1e-12));
});

test('under passive policy the economy returns to potential on its own after every shock', () => {
  for (const k of M.SCENARIO_KEYS) {
    const g = new M.Game({ seed: 1, scenario: k, onset: 2, params: quiet });
    const h = g.counterfactual(PASSIVE, 60);
    const tail = h.slice(-20);
    assert.ok(tail.every(r => Math.abs(r.y) < 2 && Math.abs(r.pi - g.p.piStar) < 1.5), `${k}: output gap and inflation settle`);
  }
});

test('purely adaptive expectations with a money instrument are unstable without active policy', () => {
  // Mankiw's E(pi) = pi(-1) is a one-quarter adaptive rule; with lambda = 1 and
  // no anchor, a fixed money growth rate does not stabilize the economy.
  const g = new M.Game({ seed: 1, scenario: 'fear', onset: 2, params: Object.assign({ lambda: 1, anchored: false }, quiet) });
  const h = g.counterfactual(PASSIVE, 40);
  const big = h.slice(20).some(r => !isFinite(r.y) || Math.abs(r.y) > 5);
  assert.ok(big, 'the output gap blows up');
});

test('calibration: rules beat passive policy, and the crisis is the hard case', () => {
  const N = 40, summary = {};
  for (const k of M.SCENARIO_KEYS) {
    const s = { pOk: 0, tOk: 0, rOk: 0, tBetter: 0, rBetter: 0, zlb: 0 };
    for (let seed = 1; seed <= N; seed++) {
      const g = new M.Game({ seed, scenario: k });
      const pa = g.counterfactual(PASSIVE).slice(g.p.history), ta = g.counterfactual(TAYLOR).slice(g.p.history), ru = g.counterfactual(RULES).slice(g.p.history);
      const sp = M.score(g.p, pa), st = M.score(g.p, ta), sr = M.score(g.p, ru);
      s.pOk += sp.verdict.ok; s.tOk += st.verdict.ok; s.rOk += sr.verdict.ok;
      s.tBetter += st.dist < sp.dist; s.rBetter += sr.dist < st.dist; s.zlb += ta.some(r => r.zlb);
    }
    summary[k] = s;
  }
  for (const k of ['fear', 'boom', 'liquidity', 'innovation', 'oil'])
    assert.ok(summary[k].tBetter > N * 0.8, `${k}: the Taylor rule should beat constant money growth`);
  for (const k of ['fear', 'boom', 'liquidity', 'innovation', 'oil', 'tech'])
    assert.ok(summary[k].tOk > N * 0.9, `${k}: the Taylor rule should usually be reappointed`);
  assert.ok(summary.boom.pOk < N * 0.8, 'a boom is costly under constant money growth');
  assert.ok(summary.innovation.pOk < N * 0.6, 'a fall in money demand is costly under constant money growth');
  assert.ok(summary.financial.zlb > N * 0.5, 'the financial crisis usually hits the zero lower bound');
  assert.ok(summary.financial.tOk < N * 0.2, 'the financial crisis is the hard case for the Fed alone');
  assert.ok(summary.financial.rBetter > N * 0.8, 'in the crisis, fiscal help improves on the Fed alone');
});

test('the computer policies return valid decisions', () => {
  const g = new M.Game({ seed: 5, scenario: 'boom' });
  while (!g.done()) {
    const d = g.ruleDecision('taylor', 'countercyclical');
    assert.ok(d.mu >= g.p.muMin && d.mu <= g.p.muMax && d.G >= g.p.gMin && d.G <= g.p.gMax && d.T === g.p.Tbar);
    g.play(d);
  }
  const k = new M.Game({ seed: 5, scenario: 'boom' });
  assert.equal(k.ruleDecision('kpercent', 'passive').mu, k.p.muBar);
});

test('every scenario produces headlines', () => {
  for (const k of M.SCENARIO_KEYS.concat(['none'])) {
    const g = new M.Game({ seed: 4, scenario: k });
    while (!g.done()) {
      g.play(g.ruleDecision('taylor', 'countercyclical'));
      const n = News.headline(g, g.hist.length - 1);
      assert.ok(n.head.length > 10 && n.deck.length > 10, k);
    }
  }
});
