/*
 * Crowding Out: news headlines
 * Each quarter the game prints a headline. When a shock first hits (and for
 * two quarters after) the headline describes it without naming its category.
 * Otherwise the headline reports the data. A sentence on what Congress and
 * the Fed did is added to every item.
 */
(function (root) {
  'use strict';

  var SHOCK_NEWS = {
    fear: [
      ['Consumer confidence plunges to its lowest level in a decade', 'Households put off buying cars and homes, and firms shelve expansion plans.'],
      ['Retailers report weak sales as shoppers stay cautious', 'Surveys show families saving more and worrying about their jobs.'],
      ['Business investment falls again', 'Executives say they will wait for "more clarity" before hiring or building.']
    ],
    boom: [
      ['Stocks hit record highs as firms race to invest in new technology', 'Rising wealth sends shoppers to car dealers and furniture stores.'],
      ['Orders for new equipment surge; builders cannot keep up', 'Banks report strong demand for business loans.'],
      ['Spending stays hot; help-wanted signs everywhere', 'Restaurants and builders say they cannot hire fast enough.']
    ],
    financial: [
      ['Major lender collapses as asset prices crash', 'Banks stop lending to each other. Savers rush into cash and insured deposits.'],
      ['Bank failures spread; stocks fall sharply', 'Firms cannot roll over their loans. Families hoard cash.'],
      ['Credit stays frozen as fear grips markets', 'Lenders demand far higher rates on anything but government bonds.']
    ],
    oil: [
      ['Oil prices double as conflict cuts world supply', 'Gasoline prices spike. Airlines and truckers raise fares.'],
      ['Factories cut shifts as energy costs bite', 'Higher fuel bills leave consumers less to spend on everything else.'],
      ['Oil eases from its peak but stays high', 'Firms keep passing higher energy costs on to customers.']
    ],
    liquidity: [
      ['Investors flee risky assets and pile into cash', 'Money-market and checking balances jump to a record as savers seek safety.'],
      ['Banks report a surge in deposits; loan demand steady', 'Treasury yields rise as money proves scarce relative to the demand for it.'],
      ['Cash hoarding continues as nervous savers sit on the sidelines', 'Analysts say the flight to liquidity shows no sign of ending.']
    ],
    innovation: [
      ['New payment apps let households carry far less cash', 'Banks say checking balances are shrinking as money moves to interest-bearing accounts.'],
      ['Money demand falls as digital payments spread', 'Economists say the old link between money and spending has loosened.'],
      ['Checking balances keep shrinking; spending does not', 'Shoppers tap phones instead of holding cash or deposits.']
    ],
    tech: [
      ['Cheaper energy and new tools lift productivity', 'Firms report big gains in output per worker as costs fall.'],
      ['Productivity growth hits its fastest pace in 20 years', 'Prices of many goods and services rise more slowly as costs drop.'],
      ['Investment picks up as firms adopt new technology', 'Analysts debate how long the faster growth can last.']
    ],
    pandemic: [
      ['New virus forces shutdowns nationwide', 'Offices, schools and factories close. Spending collapses.'],
      ['Economy begins to reopen, but supply chains stay snarled', 'Factories restart slowly; shipping costs soar.'],
      ['Pent-up demand surges as shoppers return', 'Shortages spread as orders outrun what factories can make.']
    ],
    none: []
  };

  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }

  // What the fiscal authority decided this quarter (decisions, not settings in force).
  function fiscalLine(prev, r) {
    var dG = r.Gset - prev.Gset, dT = r.Tset - prev.Tset;
    var parts = [];
    if (Math.abs(dG) >= 1e-9) parts.push((dG > 0 ? 'raised' : 'cut') + ' government purchases to ' + f1(r.Gset) + '% of GDP');
    if (Math.abs(dT) >= 1e-9) parts.push((dT > 0 ? 'raised' : 'cut') + ' taxes to ' + f1(r.Tset) + '% of GDP');
    if (!parts.length) return 'Congress left the budget unchanged.';
    return 'Congress ' + parts.join(' and ') + '.';
  }

  function fedLine(prev, r) {
    var d = r.mu - prev.mu;
    if (Math.abs(d) < 1e-9) return 'The Fed held money growth at ' + f1(r.mu) + '%.';
    var big = Math.abs(d) >= 3 ? 'In a surprise move, the Fed ' : 'The Fed ';
    var where = r.zlb ? ', though with interest rates at zero the extra money is simply being held' : '';
    return big + (d > 0 ? 'sped money growth up' : 'slowed money growth') + ' to ' + f1(r.mu) + '%' + where + '.';
  }

  // game: the Game object; t: index of the quarter just played.
  function headline(game, t) {
    var p = game.p, h = game.hist, r = h[t], prev = h[t - 1];
    var k = (t - p.history + 1) - game.onset;
    var items = SHOCK_NEWS[game.scenarioKey] || [];
    var policy = prev ? ' ' + fiscalLine(prev, r) + ' ' + fedLine(prev, r) : '';
    if (k >= 0 && k < items.length) return { head: items[k][0], deck: items[k][1] + policy };
    var dU = prev ? r.u - prev.u : 0;
    var head, deck;
    if (r.zlb) {
      head = 'Interest rates hit zero as the economy slumps';
      deck = 'Unemployment is ' + f1(r.u) + '%. Banks are flush with reserves but see few borrowers.';
    } else if (r.pi < 0) {
      head = 'Prices fall for the first time in decades';
      deck = 'Inflation is ' + f1(r.pi) + '%. Falling prices make debts harder to repay.';
    } else if (r.pi > 5) {
      head = 'Inflation reaches ' + f1(r.pi) + '%, the highest in years';
      deck = 'Workers press for bigger raises to keep up with rising prices.';
    } else if (r.u > p.uN + 1.5 && dU > 0.05) {
      head = 'Unemployment climbs to ' + f1(r.u) + '% as layoffs spread';
      deck = 'Job seekers outnumber openings in most industries.';
    } else if (r.u > p.uN + 1 && dU < -0.05) {
      head = 'Hiring picks up; unemployment eases to ' + f1(r.u) + '%';
      deck = 'The recovery is gaining strength, though many are still out of work.';
    } else if (r.pi > p.piStar + 1.5) {
      head = 'Inflation runs hot at ' + f1(r.pi) + '%';
      deck = 'Shoppers notice higher prices at the grocery store and the gas pump.';
    } else if (r.u < p.uN - 1) {
      head = 'Labor shortage: unemployment falls to ' + f1(r.u) + '%';
      deck = 'Employers raise wages to attract workers.';
    } else if (r.pi < p.piStar - 1.2) {
      head = 'Inflation slows to ' + f1(r.pi) + '%, well below the Fed\'s goal';
      deck = 'Some economists warn of deflation if spending stays weak.';
    } else if (r.i > 7) {
      head = 'Interest rates climb to ' + f1(r.i) + '%; builders and car buyers feel the pinch';
      deck = 'Mortgage applications fall as borrowing costs rise.';
    } else if (r.g < 0) {
      head = 'Economy shrinks at a ' + f1(-r.g) + '% annual rate';
      deck = 'Two quarters like this would meet the popular definition of a recession.';
    } else if (r.g > p.gBar + 1.5) {
      head = 'Economy grows at a brisk ' + f1(r.g) + '% pace';
      deck = 'Strong spending lifts sales and hiring.';
    } else if (r.u > p.uN + 0.6) {
      head = 'Unemployment stuck at ' + f1(r.u) + '%';
      deck = 'Growth is too slow to bring many people back to work.';
    } else {
      head = 'Economy grows at a steady ' + f1(r.g) + '% pace';
      deck = 'Inflation is ' + f1(r.pi) + '% and unemployment ' + f1(r.u) + '%.';
    }
    if (r.debt > p.debt0 + 12) deck += ' Bond investors fret about the rising national debt.';
    return { head: head, deck: deck + policy };
  }

  var api = { headline: headline, SHOCK_NEWS: SHOCK_NEWS, fiscalLine: fiscalLine, fedLine: fedLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ISLMNews = api;
})(typeof window !== 'undefined' ? window : this);
