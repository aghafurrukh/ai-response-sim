import CASE from './vireon.json' with { type: 'json' };

export { CASE };
export function tripwireTriggered(value, operator, threshold) {
  if (!Number.isFinite(value) || !Number.isFinite(threshold)) return false;
  if (operator === '<') return value < threshold;
  if (operator === '>') return value > threshold;
  if (operator === '>=') return value >= threshold;
  return false;
}
export function observations() {
  return CASE.observations.map(item => ({ ...item, triggered: tripwireTriggered(item.value, item.operator, item.threshold) }));
}
export function createCaseScenario() {
  return {
    id: CASE.id, caseId: CASE.id, kind: 'sample', move: CASE.move, context: CASE.context,
    objective: CASE.objective, horizon: CASE.horizon, totalRounds: CASE.totalRounds,
    actors: structuredClone(CASE.actors), rounds: [], status: 'ready',
    currentWorld: { customerConfidence: 'Four price-protection requests', competitivePressure: 'US local-price advantage', deliveryReadiness: '376 hours planned; gate 400', regulatoryClarity: '15% EU-made US equipment tariff' },
    assumptions: [...CASE.assumptions, 'All case company records are fictional hackathon data. Actor reactions and future developments are hypotheses, not observed events.']
  };
}
export const comparisonLabels = ['Commit to SEA', 'Gate the SEA rollout', 'Revisit US alternative'];
export function comparisonValue(path, dimension) {
  return CASE.comparison[dimension]?.[({ A: 0, B: 1, C: 2 })[path]] || 'Needs validation.';
}
export function caseBrief(scenario) {
  return {
    summary: 'Test the €6M Southeast Asia proposal without losing sight of three existing US decisions whose assumptions need review. Separate capital allocation from immediate pricing, delivery and service actions.',
    contingencies: ['If SEA demand falls below 8%, revisit the next investment gate.', 'If effective US pump duty falls below 5%, tariff-end probability exceeds 70%, or price-related lost deals fall below 20%, reopen the US versus SEA comparison.', 'Brno is already below the 400-hour revisit gate: assign a capacity recovery owner before promising delivery dates.', 'Q3 renewals are below 90% and the separator tariff exceeds the 10% gate: review renewal terms and US pricing now.'],
    decisionPoints: ['Validate the full SEA budget: €2.5M sales, €1.5M partners/service, €1.2M marketing and €0.8M application engineering.', 'Compare holding US separator prices, a new separator surcharge and US assembly feasibility separately from the spearhead choice.', 'Confirm customs-origin eligibility, setup costs and timing before relying on US assembly to change duties.'],
    signals: observations().map(o => `${o.label}: ${o.value} ${o.unit} (${o.period}, ${o.basis}); revisit ${o.operator} ${o.threshold}. ${o.source}; ${o.id === 'tariffs-end-probability' ? 'daily' : o.id === 'brno-assembly-hours' ? 'weekly' : o.id === 'renewals' ? 'quarterly completed cohort' : o.id === 'sea-demand' ? 'annual estimate review' : 'monthly'} review.`),
    caveat: `Fictional Vireon case snapshot as of ${CASE.asOf}. Historical readings, generated mock observations and estimates are labelled. Future reactions are synthetic hypotheses; no live monitoring or external research is performed.`
  };
}
export function generateCaseRound(scenario, roundIndex) {
  const previous = scenario.rounds[roundIndex - 1];
  const rid = previous?.responseId || scenario.branch?.responseId;
  const effect = rid === 'commit' ? 'With the full SEA commitment, parallel US recovery and SEA expansion could compete for management attention.' : rid === 'pilot' ? 'The gated rollout could preserve budget flexibility, but learning gates need owners and representative evidence.' : rid ? 'Reopening the US alternative could preserve options but delay SEA coverage while rivals continue to invest.' : '';
  const hypotheses = {
    'harbor-ridge': 'Harbor Ridge could challenge a new separator surcharge because four of the eleven open orders request price protection; its 3% volume-growth rebate also creates an incentive to defend US volume.',
    customers: 'US water and food customers could ask for delivery assurance and price protection together, rather than treating the €6M SEA proposal as a solution to their current orders.',
    competitor: 'Tallgrass Pump Works could use local production and its reported 8-week lead-time offer to compete for price-sensitive US customers.',
    regulator: 'Trade authorities could require evidence of product origin before US final assembly changes the duty treatment; tariff removal is not established by this case.',
    sales: 'The Singapore team could welcome the €2.5M sales expansion but ask whether the €1.5M partner/service investment and €0.8M application engineering will arrive in time.',
    finance: 'Finance could challenge the unproven one-market-focus assumption while US separator margin falls from 31% to 18% at unchanged list prices.',
    operations: 'Operations could challenge delivery promises: Brno recorded 368 US hours on 16 November and plans 376 on 23 November, below the 400-hour gate.',
    services: 'Lifecycle services could propose targeted renewal exceptions after 16 of 19 Q3 contracts renewed at list price, recorded as 84%, below the 90% gate.'
  };
  const reactions = scenario.actors.map(actor => ({ actorId: actor.id, actorName: actor.name, side: actor.side, category: actor.category, interest: actor.interest,
    reaction: `${hypotheses[actor.id] || `${actor.name} could seek evidence about the investment and current US constraints.`} ${effect}`.trim(),
    rationale: `Hypothesis based on the stated interest: ${actor.interest}. Evidence: Vireon case snapshot, ${CASE.asOf}.`, uncertainty: roundIndex === 0 ? 'Medium' : 'High', alternativeReaction: 'The actor could support the plan if delivery, commercial terms and investment gates are credible.',
    impacts: [{ area: actor.side === 'internal' ? 'Execution' : 'Market', direction: 'uncertain', why: 'The outcome depends on the company response and validated evidence.' }], evidenceType: 'Synthetic hypothesis grounded in fictional case data', impact: actor.side === 'internal' ? 'Execution' : 'Market' }));
  const worldState = { customerConfidence: 'Protection and delivery need proof', competitivePressure: rid === 'learn' ? 'US opportunity; SEA delay risk' : 'US local-price advantage persists', deliveryReadiness: rid === 'commit' ? 'Parallel expansion and Brno recovery' : 'Brno below 400-hour revisit gate', regulatoryClarity: 'Assembly-origin eligibility unverified' };
  return { round: roundIndex + 1, title: ['The proposal meets existing US exposure', 'Investment and recovery compete', 'Evidence gates shape commitment', 'The next review tests the plan'][roundIndex], reactions,
    chain: [{ actor: 'US customers', event: 'Price-protection requests could constrain separator surcharge choices.' }, { actor: 'Harbor Ridge', event: 'Volume incentives could amplify pressure for commercial exceptions.' }, { actor: 'Finance', event: 'Margin exposure could intensify scrutiny of the €6M allocation.' }, { actor: 'Operations and Singapore sales', event: effect || 'Brno recovery and SEA service expansion could compete for resources.' }],
    worldUpdate: `Hypothetical round ${roundIndex + 1}: ${effect || 'The SEA proposal does not resolve existing US pricing, capacity and renewal tripwires.'} The factual snapshot remains 23 November 2026; no new observations are implied.`, worldState,
    risks: [...(rid === 'commit' ? ['Committing the full €6M before service milestones could lock capital while US recovery still needs attention.'] : rid === 'pilot' ? ['Gated tranches could slow SEA coverage if milestone evidence arrives late or is unrepresentative.'] : rid === 'learn' ? ['Deferring SEA could cede ground to rivals while US assembly feasibility stays unproven.'] : []), 'Full SEA investment could outrun validated service coverage or demand.', 'Brno capacity and US renewals already trigger review; ignoring them could weaken the installed base.', 'US final assembly costs and customs-origin eligibility are unknown.'],
    opportunities: ['Stage SEA investment behind demand and service milestones.', 'Address pricing, capacity and renewal recovery as explicit parallel decisions.'],
    responseOptions: structuredClone(CASE.responseOptions), responseId: null, responseTitle: null, responseNote: null, generatedAt: new Date().toISOString() };
}
