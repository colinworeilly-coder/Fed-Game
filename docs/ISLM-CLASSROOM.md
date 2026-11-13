# Using Crowding Out in class

These activities assume students have seen the IS–LM model (Mankiw ch. 11–12)
and are starting, or have finished, the Phillips curve (ch. 14).

The game has three modes, chosen on the briefing screen or in the
**Instructor** panel:

* **You run the Fed**: the student sets money growth; the computer runs the
  budget (a countercyclical rule by default, or a fixed budget).
* **You run fiscal policy**: the student sets G and T; the computer runs the
  Fed (a Taylor rule by default, or constant money growth).
* **Two players**: one student is Congress, the other the Fed. Both set their
  tools, then one of them presses *Run the quarter*. Both see everything; the
  point is the negotiation.

## 1. Demo: the policy mix (15 minutes)

1. Open **Instructor**, leave the shock on *Random*, tick **Classroom demo**,
   and start. Both roles follow their rules and a quarter plays every two
   seconds. (Or use a link such as `crowding-out.html?demo=1&seed=2027`.)
2. Point out the IS–LM panel: which curve moved this quarter, and why (the
   explanation column says). Point out the Phillips curve below it and the
   interest rate on the time-series chart.
3. At the end, the results screen names the shock and compares the rules with
   passive policy.

Debrief questions:

* Which curve did the shock move first, IS or LM? How could you tell from the
  headline and the diagram?
* When Congress raised G, what happened to the interest rate? To investment?
  (The explanation column reports the crowding out.)
* Why does the LM curve keep drifting even when the Fed holds money growth
  constant? (Inflation changes real balances.)

## 2. Students play (20–30 minutes)

Pairs work well: either both students share a role against the computer, or
they take the two roles in two-player mode. Ask them to keep a one-line log
per quarter: what each side chose and why.

To give the whole class the **same economy**, choose a shock and a seed in the
**Instructor** panel and share the link it shows (for example
`crowding-out.html?mode=two&scenario=fear&seed=31`).

Suggested assignment of shocks:

| Goal | Shocks |
|---|---|
| Fiscal versus monetary expansion after an IS shock | `fear`, `boom` |
| The liquidity trap | `financial` |
| Money-demand shocks and the case for interest-rate targeting | `liquidity`, `innovation` |
| The supply-shock dilemma | `oil` |
| Not every shock needs a response | `tech` |
| Shocks that reverse | `pandemic` |

## 3. Mankiw's three Fed responses to a fiscal change (exercise)

Mankiw ch. 12 asks what happens when Congress raises taxes and the Fed (a)
holds the money supply, (b) holds the interest rate, or (c) holds output
constant. Play it in two-player mode with no shock and no noise of
consequence (`?mode=two&scenario=none&seed=5&flag=0`):

1. Congress raises T by 2 points of GDP in Year 1, Q1 and leaves it there.
2. Run (a): the Fed holds money growth at 5%. Record Y, i, r and I.
3. Replay the same economy (*Replay the same economy* keeps the seed). Run
   (b): the Fed adjusts money growth each quarter until the interest rate is
   back at 4% (the panel shows where this quarter's money growth would put the
   rate). Record the same variables.
4. Replay again and run (c): the Fed expands until output is back at 100.
5. Compare: in which case does investment fall the most? The least? Relate to
   the three diagrams in the textbook.

## 4. Crowding out (exercise)

With a fixed Fed (`?mode=fiscal&fed=kpercent&scenario=none&flag=0`), raise G
by 2 points of GDP for one quarter and read off ΔY and Δi from the data table.
Compare ΔY with the Keynesian-cross multiplier 1/(1 − MPC) = 4 shown in **The
model**. The difference is the investment crowded out: d·Δi. Then repeat with
the Taylor-rule Fed (`fed=taylor`). Why is the multiplier larger now?

## 5. The liquidity trap (exercise)

Play the financial crisis as the Fed (`?mode=fed&scenario=financial&onset=2&
fiscal=passive`). Once the interest rate reaches zero, push money growth to
its maximum. What happens to the interest rate and to output? Why? Now play
the same seed as Congress (`mode=fiscal`): how much G is needed, and what
does it do to the debt? Finally play it in two-player mode and agree a plan.

## 6. Discussion prompts

* **Crowding out.** When Congress expanded, how much did the interest rate
  rise, and how much investment was lost? What could the Fed have done about
  it, and at what cost?
* **Who moves first.** In two-player mode, did one of you end up doing all
  the work? Did you ever work against each other? What would a rule for
  coordination look like?
* **Money versus interest rates.** In the flight-to-cash game, what did a
  constant money supply do? What would a Fed that fixed the interest rate have
  done? Which shocks favor a money target and which an interest-rate target?
* **The debt.** How much debt did fiscal stabilization add? Was it worth it?
  What happens to the debt when r rises above g?
* **Expectations.** Why does inflation keep rising for a while after the
  boom ends? Untick *Pull expectations toward 2%* in the Instructor panel and
  play again: what changes?
* **Lags.** With the fiscal inside lag at two quarters (`flag=2`), did your
  stimulus arrive in time? Did you overshoot?
* **Rules versus discretion.** Did you beat both-on-rules? In which shocks did
  discretion help, and where did the rules do better?

## 7. Homework ideas

1. Play three games in different modes. Attach the results screen (or the
   copied data table) and answer: which shock hit, which curve moved, what
   each side did, and what you would do differently.
2. From one game's data table, plot the quarter-by-quarter path in the IS–LM
   diagram (output against the real interest rate). Mark the quarters where
   IS shifted and where LM shifted.
3. Play the oil shock twice with the same seed, once accommodating (keeping
   unemployment near 5%) and once fighting inflation. Compare the paths of
   inflation and unemployment and relate them to Mankiw's discussion of supply
   shocks and the sacrifice ratio.

## URL parameters

| Parameter | Example | Effect |
|---|---|---|
| `mode` | `two` | `fed` (default), `fiscal` or `two` |
| `fed` | `kpercent` | Rule the computer Fed follows: `taylor` (default) or `kpercent` |
| `fiscal` | `passive` | Rule the computer Congress follows: `countercyclical` (default) or `passive` |
| `scenario` | `oil` | Fix the shock: `fear`, `boom`, `financial`, `oil`, `liquidity`, `innovation`, `tech`, `pandemic`, `none` |
| `seed` | `2027` | Fix the random numbers (same seed and shock = same economy) |
| `onset` | `3` | Quarter in which the shock hits |
| `quarters` | `20` | Length of the term |
| `un` | `5.5` | Natural rate of unemployment |
| `flag` | `2` | Inside lag of fiscal policy in quarters (default `1`) |
| `debt` | `60` | Starting debt, % of GDP (default `100`) |
| `anchor` | `0` | Switch off the pull of expectations toward 2% (purely adaptive) |
| `zlb` | `0` | Allow negative interest rates (no liquidity trap) |
| `demo` | `1` | Classroom demo: both roles on their rules, auto-play |
