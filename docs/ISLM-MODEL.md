# The model behind Crowding Out

The game runs a quarterly, discrete-time version of the IS–LM model in
N. Gregory Mankiw, *Macroeconomics*:

* ch. 11, *Aggregate Demand I: Building the IS–LM Model*: the Keynesian
  cross, investment falling in the interest rate, the theory of liquidity
  preference, the IS and LM curves;
* ch. 12, *Aggregate Demand II: Applying the IS–LM Model*: fiscal and monetary
  policy, crowding out, the interaction of the two policies, shocks to IS and
  LM, expected inflation and the real interest rate, the liquidity trap;
* ch. 14, *Aggregate Supply and the Short-Run Tradeoff between Inflation and
  Unemployment*: the Phillips curve, adaptive expectations, Okun's law,
  supply shocks;
* ch. 18 (stabilization policy) for the inside lag of fiscal policy, and
  ch. 19 (government debt) for the debt arithmetic.

It is a closed economy: no trade and no exchange rate. The code is in
[`js/islm-model.js`](../js/islm-model.js).

## Units

Output is an index with potential output Ȳ = 100, so Y − 100 is the output gap
in percent. Government purchases G, taxes T, investment and real money balances
M/P are in percent of potential output. Potential output grows at ḡ in the
background, so the IS–LM diagram stays put while the economy grows. All rates
are percent per year; a period is one quarter.

## Equations

| Block | Equation | Mankiw |
|---|---|---|
| Consumption | C = C̄ + MPC·(Y − T) | ch. 11, the consumption function |
| Investment | I = Ī − d·r | ch. 11, the investment function |
| IS | Y = C + I + G + ε | ch. 11; ε collects IS shocks (confidence, investment demand) |
| Fisher equation | r = i − E(π) | ch. 12, "IS–LM with expected inflation": investment depends on the ex ante real rate, money demand on the nominal rate |
| LM | M/P = e·Y − f·i + η, with i ≥ 0 | ch. 11, liquidity preference; η collects money-demand shocks |
| Real balances | x<sub>t</sub> = x<sub>t−1</sub>·[1 + (μ<sub>t</sub> − π<sub>t−1</sub> − ḡ)/400] | The Fed sets money growth μ; the price level is sticky within the quarter, so this quarter's P is set by last quarter's inflation |
| Phillips curve | π = E(π) + φ·(Y − 100) + ν | ch. 14, π = E(π) − β(u − uⁿ) + ν written in terms of the output gap; ν is a supply shock |
| Okun's law | u = uⁿ − (Y − 100)/2 | ch. 14, (Y − Ȳ)/Ȳ = −2(u − uⁿ) |
| Expectations | E(π)<sub>t+1</sub> = (1 − a)·[E(π)<sub>t</sub> + λ(π<sub>t</sub> − E(π)<sub>t</sub>)] + a·π\* | ch. 14, adaptive expectations, smoothed over quarters, with a small pull toward the target; a = 0 is Mankiw's purely adaptive case |
| Reported growth | g = ḡ + 4·(Y − Y<sub>−1</sub>) | |
| Government debt | debt<sub>t+1</sub> = debt<sub>t</sub> + (G − T)/4 + debt<sub>t</sub>·(r − ḡ)/400 | ch. 19; debt in percent of GDP |

Solving IS and LM together each quarter, with D = (1 − MPC) + d·e/f:

Y = [C̄ − MPC·T + Ī + G + ε + d·E(π) + (d/f)(x − η)] / D,  i = (e·Y − x + η)/f.

If that interest rate is negative, i = 0 and output is set by IS alone,
Y = [C̄ − MPC·T + Ī + G + ε + d·E(π)] / (1 − MPC). That is the liquidity trap
(Mankiw's case study): the LM curve is flat, more money is simply held, and
fiscal policy gets the full Keynesian-cross multiplier because there is no
crowding out. Expected deflation then raises the real rate and shifts IS left,
Mankiw's destabilizing effect of deflation.

Fiscal decisions take effect `fiscalLag` quarters after they are made (default
one quarter), Mankiw's inside lag of fiscal policy. Money growth takes effect
in the quarter it is chosen.

### Impact multipliers

With the default parameters, D = 0.917:

| Change | Keynesian cross | IS–LM | Interest rate |
|---|---|---|---|
| G up 1 point of GDP | +4.0 | +1.09 | +0.73 points |
| T down 1 point of GDP | +3.0 | +0.82 | +0.55 points |
| Real balances up 1 point of GDP | | +0.73 | −0.18 points |

The gap between the Keynesian-cross and IS–LM fiscal multipliers is crowding
out: the higher interest rate lowers investment by d·Δi. In the liquidity trap
the IS–LM multiplier equals the Keynesian-cross one.

### Why smoothed, lightly anchored expectations

Mankiw's textbook adaptive rule is E(π) = π<sub>−1</sub>. In a quarterly model
with a money-growth instrument that rule is explosive: a rise in expected
inflation lowers the real rate (Fisher), raises output, raises inflation and
so raises expected inflation again, and the only thing pulling back is the
slow fall in real balances as prices rise. With λ = 1 and no anchor the gap
diverges after any shock (`npm test` checks this). With expectations smoothed
over quarters (λ = 0.3, so that about a year of surprises is needed to move
expectations most of the way) and a small pull toward 2% (a = 0.12, a credible
inflation target), a fixed money growth rate stabilizes the economy, slowly:
after a shock the gap is back within 2 points of zero and inflation within
1.5 points of target by quarter 40 under passive policy. The instructor can
switch the anchor off (`anchor=0`) to show the purely adaptive case; active
policy is then required.

## Parameters

| Symbol | Value | Meaning |
|---|---|---|
| MPC | 0.75 | Marginal propensity to consume (Mankiw's running example) |
| d | 1.0 | Investment lost per point of the real interest rate, % of potential GDP |
| e, f | 1, 1.5 | Money demand: income and interest sensitivities |
| Ishare | 17 | Investment at the neutral real rate, % of GDP (sets Ī) |
| φ | 0.3 | Phillips-curve slope |
| λ | 0.3 | Adaptive-expectations speed per quarter |
| a | 0.12 | Pull of expectations toward π\* per quarter (0 when anchoring is off) |
| π\* | 2% | Inflation goal |
| uⁿ | 5% | Natural rate of unemployment |
| r\* | 2% | Neutral real interest rate; neutral nominal rate 4% |
| ḡ | 3% | Growth of potential output; neutral money growth μ̄ = π\* + ḡ = 5% |
| Okun | 2 | Points of output gap per point of unemployment |
| Ḡ, T̄ | 20, 19 | Baseline purchases and taxes, % of GDP. The 1% deficit keeps debt/GDP constant because r\* − ḡ = −1 |
| debt₀ | 100 | Starting debt, % of GDP |
| steps | 0.5 | One click of money growth, G or T |
| ranges | μ −10…20, G and T 10…35 | |
| lag | 1 quarter | Inside lag of fiscal policy |

Small random disturbances hit IS (an AR(1) with persistence 0.5, s.d. 0.5
points of GDP), money demand (s.d. 0.4) and the Phillips curve (s.d. 0.2) every
quarter.

## Shocks

One major shock hits each game, in a random quarter between 2 and 5. Students
are not told which. The categories follow Mankiw's shocks to IS, shocks to LM
and supply shocks.

| Shock | Curve | Profile | Lesson |
|---|---|---|---|
| A wave of pessimism | IS left | −3 points of GDP, decaying at 0.85 | The IS shock: both policies can restore output but leave the interest rate, investment and the debt in different places |
| Investment and stock-market boom | IS right | +3, decaying at 0.9 | A boom raises output and the interest rate; left alone it raises inflation, and the LM curve drifts left as prices rise |
| Financial crisis | IS far left, money demand up | IS −5 decaying at 0.9; money demand +4 decaying at 0.8 | The liquidity trap: i = 0, LM flat, money ineffective, fiscal policy gets the full multiplier |
| Oil price shock | Phillips curve up, IS slightly left | ν +2, 1.5, 1, 0.5; IS −1 decaying at 0.75 | The supply-shock dilemma: accommodate or fight inflation |
| Flight to cash | LM left | Money demand +3 decaying at 0.85 | With fixed money, a money-demand shock raises the rate and lowers output; the Fed should accommodate (an interest-rate target does so automatically) |
| Financial innovation | LM right | Money demand −3 for eight quarters, then fading | A k-percent rule lets inflation rise when money demand falls (the 1980s) |
| Favorable supply shock | Phillips curve down, IS slightly right | ν −1.5, −1, −0.5; IS +0.5 decaying at 0.8 | Output can run above potential without inflation for a while |
| Pandemic | IS collapse then rebound; supply bottlenecks | IS −5, −1.5, +2, +2.5, +2.5, +2, +1.5, +1, +0.5; ν +1, +1.5, +1, +0.5 from the reopening | Stimulus that is right for the collapse is too much for the rebound; both policies must turn in time |

## Computer policies

The computer takes whichever role the human does not. The instructor chooses
which rule it follows.

* **Fed, constant money growth** (Friedman's k-percent rule): μ = 5% every
  quarter.
* **Fed, Taylor rule** (default): compute the Taylor rate
  i\* = r\* + π̄₄ + 0.5(π̄₄ − 2) + 1.0·gap, where π̄₄ is inflation over the past
  four quarters and the gap is last quarter's output gap (the Taylor 1999
  weights). Then set money growth so that real balances move from where they
  were by what the LM curve needs: Δx = f·(i<sub>−1</sub> − i\*). This uses last
  quarter's observed money demand, so money-demand shocks are accommodated with
  a one-quarter delay. Money growth is rounded to the step and clamped to its
  range.
* **Congress, fixed budget**: G = 20, T = 19 throughout.
* **Congress, countercyclical spending** (default): G = 20 − 0.5·(last
  quarter's gap), rounded to the step; T unchanged. The decision goes through
  the same inside lag as a human's.

The end screen replays the player's shocks under two benchmarks: **both on
rules** (Taylor-rule Fed and countercyclical Congress) and **passive**
(constant money growth and a fixed budget).

## Scoring

Each quarter's miss is (π − 2)² + (u − uⁿ)². The **distance from goals** is the
square root of the average miss over the term, in percentage points. Both
sides share it.

| Distance | Grade | Fed chair | Congress |
|---|---|---|---|
| < 0.7 | A | Reappointed with acclaim | Re-elected in a landslide |
| 0.7 – 1.0 | B | Reappointed | Re-elected |
| 1.0 – 1.3 | C | Narrowly reappointed | Narrowly re-elected |
| 1.3 – 2.0 | D | Not reappointed | Voted out |
| ≥ 2.0 | F | Not reappointed | Voted out |

The fiscal side also answers for the **debt**: the change in debt/GDP over the
term is *sound* up to 5 points, *watch* up to 12, and *unsustainable* beyond
12, which costs one grade. The computer's role gets a verdict too, shown
dimmed.

### Calibration check

Median distance and share of games that kept the job, 200 random seeds per
shock, computer rules on both sides (`npm test` checks the main patterns):

| Shock | Passive: median | kept job | Taylor-rule Fed, fixed budget: median | kept job | Both on rules: median | kept job | Zero bound hit (passive) |
|---|---|---|---|---|---|---|---|
| A wave of pessimism | 1.26 | 62% | 0.91 | 100% | 0.85 | 100% | 1% |
| Investment and stock-market boom | 1.38 | 41% | 0.97 | 100% | 0.87 | 100% | 0% |
| Financial crisis | 3.41 | 0% | 3.21 | 0% | 2.02 | 0% | 90% |
| Oil price shock | 1.11 | 88% | 0.96 | 100% | 1.00 | 100% | 0% |
| Flight to cash | 0.92 | 95% | 0.59 | 100% | 0.65 | 100% | 0% |
| Financial innovation | 1.30 | 51% | 0.59 | 100% | 0.65 | 100% | 0% |
| Favorable supply shock | 0.80 | 98% | 0.73 | 100% | 0.76 | 100% | 0% |
| Pandemic | 1.86 | 0% | 1.56 | 1% | 1.74 | 1% | 30% |
| No major shock | 0.51 | 100% | 0.48 | 100% | 0.51 | 100% | 0% |

Patterns worth pointing out in class:

* Under a fixed money growth rate the economy does stabilize itself, but
  slowly: the price level has to move to shift LM back. An active Fed does
  much better on IS shocks and on money-demand shocks.
* Money-demand shocks are the case for interest-rate targeting: a k-percent
  rule turns them into output and inflation swings; the Taylor-rule Fed
  accommodates them with a one-quarter delay and barely notices.
* The financial crisis drives the interest rate to zero in nine games out of
  ten. The Fed alone fails; fiscal expansion cuts the distance by more than a
  third, though with a 16-quarter term even both rules do not keep their jobs.
  A player who raises G early and then unwinds it in time can do better than
  the rules.
* The pandemic punishes rules that react to last quarter's gap: the
  countercyclical Congress is still stimulating when the rebound arrives.
