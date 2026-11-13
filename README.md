# Two classroom macro policy games

This repository holds two browser games for teaching macroeconomic policy.
Both are plain HTML and JavaScript with no dependencies.

| Game | Page | Model | You control |
|---|---|---|---|
| **Long and Variable** | `index.html` | Cowen & Tabarrok's dynamic AD–AS model | The federal funds rate |
| **Crowding Out** | `crowding-out.html` | Mankiw's IS–LM model with a Phillips curve | Fiscal policy, monetary policy, or both (two players) |

## Long and Variable: A Monetary Policy Game

A classroom monetary policy game. You chair the Fed for one four-year term.
Each quarter you set the federal funds rate and try to keep inflation near 2%
and unemployment near its natural rate while the economy is hit by a shock you
have to diagnose from the news and the data. The name comes from Milton
Friedman's observation that monetary policy works with "long and variable
lags."

Behind the game is a quarterly version of the dynamic AD–AS model in Cowen &
Tabarrok, *Modern Principles of Economics* (ch. 13, 15, 16; macro ch. 32, 34,
35): AD from π + g = M̃ + ṽ, a vertical LRAS at the Solow growth rate, and an
SRAS curve indexed by expected inflation. The funds rate moves spending growth
through the real interest rate, with a lag.

The game is an independent teaching tool, inspired by the San Francisco Fed's
discontinued *Chair the Fed* game. It is not affiliated with the Federal
Reserve.

### What's on screen

* **Time-series chart** of inflation, unemployment and the funds rate, with the
  goals marked, and a hover readout for every quarter.
* **AD–AS diagram** for the current quarter in C&T's growth–inflation space,
  with last quarter's curves ghosted, so students see which curve moved and why.
* **Newspaper headlines** that describe the shock without naming it.
* **Data tiles**: inflation, unemployment, growth, the funds rate, expected
  inflation, the real rate, and a Fed credibility meter.
* **Results screen**: grade, the shock revealed with the textbook lesson, and a
  comparison with a Taylor rule and with never changing the rate, under the
  same shocks.
* **Data table** with copy and CSV export for homework.

### For instructors

* [`docs/CLASSROOM.md`](docs/CLASSROOM.md): a demo activity, a play session,
  discussion prompts, homework ideas and URL parameters.
* [`docs/MODEL.md`](docs/MODEL.md): equations, parameters, how they map to the
  textbook, the ten shocks, scoring, and a calibration check.
* The **Instructor** button sets the shock, its timing, the random seed, the
  natural rate, the Solow rate, the term length, a **policy lags** slider
  (from short and predictable to long and variable), a **starting
  credibility** slider, and a switch that turns off anchoring of expectations
  to 2% (so a lasting stimulus moves the economy up LRAS to higher inflation),
  and gives a link that recreates the same economy for the whole class.

## Crowding Out: A Fiscal and Monetary Policy Game

A closed-economy game built on the IS–LM model in Mankiw's *Macroeconomics*
(ch. 11–12), closed by the Phillips curve and Okun's law of ch. 14. Each
quarter the Fed sets the growth rate of the money supply (the LM curve) and
Congress sets government purchases and taxes (the IS curve), which take effect
after a one-quarter inside lag. Prices adjust through the Phillips curve, so
the LM curve drifts on its own as inflation changes real balances. At a zero
interest rate the LM curve goes flat: the liquidity trap.

Three modes: play the Fed against a computer Congress, play Congress against a
computer Fed, or two players on one screen, one in each role. Both sides share
the stabilization score; the fiscal side also answers for the debt it adds.

* **IS–LM diagram** for the current quarter with last quarter's curves ghosted
  and a sentence explaining which curve moved and why, including the crowding
  out of investment.
* **Phillips curve** and **budget** panels, time-series chart with money
  growth and zero-bound markers, headlines, data tiles with a debt meter.
* **Results screen**: a verdict for each role, the shock revealed with the
  textbook lesson, and a comparison with both-on-rules and passive policy.
* **Instructor** settings: mode, the computer's rules, shock, seed, term
  length, natural rate, fiscal lag, starting debt, anchoring of expectations
  and the zero lower bound, with a share link.

Documentation: [`docs/ISLM-MODEL.md`](docs/ISLM-MODEL.md) (equations,
parameters, shocks, computer rules, scoring, calibration) and
[`docs/ISLM-CLASSROOM.md`](docs/ISLM-CLASSROOM.md) (activities, Mankiw's
three-Fed-responses exercise, discussion prompts, URL parameters).

## Running the games

No build step and no dependencies. Either:

* open `index.html` or `crowding-out.html` in a browser, or
* serve the folder (for example with GitHub Pages) and share the links, or
* run `npm run build` and hand out the single files `dist/long-and-variable.html`
  and `dist/crowding-out.html`.

## Development

```
npm test        # model tests for both games (Node 18+)
npm run build   # writes dist/long-and-variable.html and dist/crowding-out.html
```

| File | Contents |
|---|---|
| `js/model.js` | Long and Variable: the model, shocks, benchmark rules and scoring (runs in browser and Node) |
| `js/news.js` | Long and Variable: headlines |
| `js/charts.js` | SVG charts, no libraries; exports helpers used by both games |
| `js/app.js` | Long and Variable: interface |
| `js/islm-model.js` | Crowding Out: the IS–LM model, shocks, computer policies and scoring |
| `js/islm-news.js` | Crowding Out: headlines |
| `js/islm-charts.js` | Crowding Out: IS–LM, Phillips-curve, budget and comparison charts |
| `js/islm-app.js` | Crowding Out: interface |
| `css/style.css` | Styles for both games, light and dark |
| `tests/model.test.js`, `tests/islm.test.js` | Tests, including calibration checks |

## License

Released under the [MIT License](LICENSE): anyone may use, copy, modify and
share the game and its documentation, including in their own courses, as long
as the copyright notice is kept.
