'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const M = require('../js/model');
const News = require('../js/news');
const root = path.join(__dirname, '..');

// A small DOM double for exercising the real rendering and event handlers in
// Node without browser dependencies. This does not test browser layout.
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {};
    this.events = {}; this.style = {}; this.value = ''; this.checked = false;
    this.classList = { toggle() {}, add() {}, remove() {} };
    this.clientWidth = 600; this.tBodies = []; this.open = false;
  }
  set textContent(v) { this._text = String(v); this.children = []; this.tBodies = []; }
  get textContent() { return (this._text || '') + this.children.map(c => c.textContent).join(''); }
  set value(v) {
    v = String(v);
    this._value = this.tagName === 'SELECT' && !this.children.some(c => c.value === v) ? '' : v;
  }
  get value() { return this.tagName === 'OPTION' && !this._value ? this.textContent : this._value; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  appendChild(n) { n.parentNode = this; this.children.push(n); return n; }
  get options() { return this.children; }
  addEventListener(k, fn) { (this.events[k] ||= []).push(fn); }
  fire(k) { for (const fn of this.events[k] || []) fn({ target: this }); }
  click() { if (!this.disabled) this.fire('click'); }
  showModal() { this.open = true; }
  close(value) { this.open = false; if (value !== undefined) this.returnValue = value; this.fire('close'); }
  focus() {}
  querySelector(selector) {
    if (selector === '.chart') return this.children.find(c => c.className === 'chart');
    return this._small ||= new Element('small');
  }
  createTHead() { return this.appendChild(new Element('thead')); }
  createTBody() { const b = this.appendChild(new Element('tbody')); this.tBodies.push(b); return b; }
  insertRow() { return this.appendChild(new Element('tr')); }
  insertCell() { return this.appendChild(new Element('td')); }
}
function harness() {
  const nodes = {}, selectors = {}, timers = [];
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    const n = nodes[match[3]] = new Element(match[1]);
    n.parentNode = new Element();
    for (const a of match[2].matchAll(/([\w-]+)="([^"]*)"/g)) { n.attrs[a[1]] = a[2]; n[a[1]] = a[2]; }
    n.checked = /\bchecked\b/.test(match[2]);
    if (n.tagName === 'SELECT') {
      const contents = html.slice(match.index + match[0].length).split('</select>')[0];
      for (const option of contents.matchAll(/<option(?: value="([^"]*)")?>([^<]*)<\/option>/g)) {
        const o = new Element('option'); o.textContent = option[2];
        o.value = option[1] === undefined ? option[2] : option[1]; n.appendChild(o);
      }
    }
    if (n.tagName === 'TABLE') n.createTBody();
  }
  const document = {
    body: new Element('body'), getElementById: id => nodes[id],
    createElement: tag => new Element(tag), createElementNS: (_, tag) => new Element(tag),
    createTextNode: text => { const n = new Element(); n.textContent = text; return n; },
    querySelectorAll: () => [],
    querySelector: selector => selector === 'dialog[open]'
      ? Object.values(nodes).find(n => n.tagName === 'DIALOG' && n.open)
      : (selectors[selector] ||= new Element()),
    addEventListener() {}
  };
  const context = {
    window: { FedModel: M, FedNews: News, FedCharts: { timeSeries() {}, adas() {}, compare() {}, hideTip() {} }, addEventListener() {} },
    document, URLSearchParams, location: { search: '' },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {},
    setInterval: () => 1, clearInterval() {}
  };
  vm.createContext(context);
  // Expose the closure only in the test VM; keep production globals unchanged.
  const source = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  assert.ok(source.includes('  wire();\n'));
  vm.runInContext(source.replace('  wire();\n',
    '  window.testApp = { state, wire, newGame, describeShift, fillSettings, settingsFromForm, updateShare, readParams }; return;\n'), context);
  return { ...context, nodes, timers, ui: context.window.testApp };
}

test('SRAS explanation agrees with the net curve shift during an oil-shock recovery', () => {
  const { ui } = harness();
  const g = new M.Game({ scenario: 'oil', seed: 31, onset: 2 });
  g.play(4); g.play(4); const prev = g.last(); g.play(4);
  const cur = g.last();
  assert.ok(cur.Ee > prev.Ee, 'expectations still rise');
  const intercept = r => r.Ee + r.c + r.slack - g.p.kappa * r.gStar;
  assert.ok(intercept(cur) < intercept(prev), 'the plotted SRAS moves down');
  const text = ui.describeShift(cur, prev, g.p);
  assert.match(text, /SRAS shifted down by 0\.4 points overall/);
  assert.match(text, /Higher expected inflation.*pushed it up/);
  assert.match(text, /lower costs.*higher Solow growth rate.*pushed it down/i);
});

test('SRAS explanations account for offsetting forces and unchanged cost levels', () => {
  const { ui } = harness(), p = M.mergeParams({});
  const prev = { S: 5, Ee: 2, c: 2, slack: 0, gStar: 3, g: 3, pi: 4 };
  const cur = { ...prev, Ee: 3, c: 1 };
  const text = ui.describeShift(cur, prev, p);
  assert.match(text, /SRAS changed little overall/);
  assert.doesNotMatch(text, /SRAS shifted (up|down)/);
  assert.match(text, /Higher expected inflation pushed it up/);
  assert.match(text, /Lower costs pushed it down/);
  assert.doesNotMatch(ui.describeShift(prev, prev, p), /costs pushed SRAS/);
});

test('reported SRAS directions match the curves across all scenarios', () => {
  const { ui } = harness();
  for (const scenario of M.SCENARIO_KEYS) {
    const g = new M.Game({ scenario, seed: 31, onset: 2 });
    while (!g.done()) {
      const prev = g.last(); g.play(M.RULES.taylor(g.p, g.hist)); const cur = g.last();
      const atGrowthZero = r => r.Ee + g.p.kappa * (0 - r.gStar) + r.slack + r.c;
      const shift = atGrowthZero(cur) - atGrowthZero(prev);
      if (Math.abs(shift) < 0.15) continue;
      assert.match(ui.describeShift(cur, prev, g.p), new RegExp('SRAS shifted ' + (shift > 0 ? 'up' : 'down')));
    }
  }
});

test('results can be closed and reopened without advancing the game, then replayed', () => {
  const { ui, nodes, timers } = harness(); ui.wire(); ui.newGame({ seed: 31, scenario: 'oil' });
  for (let q = 0; q < 16; q++) nodes.btnGo.click();
  timers.find(t => t.ms === 500).fn();
  const history = JSON.stringify(ui.state.game.hist), scores = nodes.scoreTable.textContent;
  const game = ui.state.game;
  for (let i = 0; i < 2; i++) {
    nodes.dlgEnd.close('close');
    assert.equal(nodes.btnGo.disabled, false);
    assert.equal(nodes.btnGo.textContent, 'View results');
    nodes.btnGo.click();
    assert.equal(nodes.dlgEnd.open, true);
    assert.equal(JSON.stringify(game.hist), history);
    assert.equal(nodes.scoreTable.textContent, scores);
  }
  nodes.dlgEnd.close('replay');
  assert.equal(ui.state.game.quarter(), 0);
  assert.equal(ui.state.game.seed, game.seed);
  assert.equal(ui.state.game.onset, game.onset);
  assert.equal(ui.state.game.scenarioKey, game.scenarioKey);
  assert.notEqual(nodes.btnGo.textContent, 'View results');
});

test('instructor settings preserve any valid shock quarter in the form and shared link', () => {
  for (const onset of [1, 7, 9, 16, 24, 40]) {
    const { ui, nodes, location } = harness();
    ui.newGame({ seed: 31, scenario: 'oil', onset, params: { quarters: 40 } });
    ui.fillSettings();
    assert.equal(ui.settingsFromForm().onset, onset);
    assert.equal(nodes.setOnset.min, '1');
    assert.equal(nodes.setOnset.max, '40');
    location.search = nodes.shareLink.textContent;
    assert.equal(ui.readParams().onset, onset);
    ui.newGame(ui.settingsFromForm());
    assert.equal(ui.state.game.onset, onset);
  }
  const { ui, nodes } = harness(); ui.newGame({ seed: 31 }); ui.fillSettings();
  nodes.setOnset.value = ''; nodes.setQuarters.value = '8'; ui.updateShare();
  assert.equal(nodes.setOnset.max, '8');
  assert.equal(ui.settingsFromForm().onset, undefined);
  assert.doesNotMatch(nodes.shareLink.textContent, /onset=/);
});

test('comparison chart limits stay fixed even with a long sequence of extreme outcomes', () => {
  const { window, document } = harness();
  const context = vm.createContext({ window, document });
  vm.runInContext(fs.readFileSync(path.join(root, 'js/charts.js'), 'utf8'), context);
  const g = new M.Game({ seed: 3, scenario: 'financial', params: { quarters: 40, cred0: 0 } });
  const runs = {};
  for (const [key, rule] of Object.entries({ you: 'taylor', taylor: 'taylor', level: 'ngdpLevel', ngdp: 'ngdp', hold: 'hold' }))
    runs[key] = g.counterfactual(rule).slice(g.p.history);
  const render = hold => {
    const box = new Element();
    window.FedCharts.compare(box, { title: 'Inflation', key: 'pi', goal: 2, runs: { ...runs, hold }, labels: [] });
    const axis = box.children[0].children.find(n => n.attrs.class === 'ax');
    return axis.children.filter(n => n.tagName === 'TEXT' && n.attrs['text-anchor'] === 'end').map(n => Number(n.textContent));
  };
  const ticks = render(runs.hold);
  assert.ok(Math.min(...ticks) >= -10, 'runaway hold policy must not stretch the scale below -10');
  assert.deepEqual(ticks, render([...runs.hold].reverse()), 'axis bounds must not depend on observation order');
  const positive = runs.hold.map((r, i) => ({ ...r, pi: 10 + i * 10 }));
  assert.ok(Math.max(...render(positive)) <= 15, 'cap upward outliers too');
});
