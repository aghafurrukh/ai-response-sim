(function (root, factory) {
  const model = factory(root?.AtenosVireon);
  if (typeof module === 'object' && module.exports) module.exports = model;
  if (root) root.AtenosSimulation = model;
})(typeof window !== 'undefined' ? window : globalThis, function (Vireon) {
  'use strict';

  const DEFAULT_ACTORS = [
    { id: 'competitor', name: 'Regional competitor', side: 'external', category: 'Competitor', interest: 'Protect its customer base and defend market position.' },
    { id: 'customers', name: 'Prospective customers', side: 'external', category: 'Customers', interest: 'Reduce risk and get dependable service and value.' },
    { id: 'regulator', name: 'Local regulator', side: 'external', category: 'Regulator', interest: 'Ensure market entry meets local rules and public expectations.' },
    { id: 'sales', name: 'Sales team', side: 'internal', category: 'Sales', interest: 'Win credible opportunities without unworkable promises.' },
    { id: 'operations', name: 'Operations team', side: 'internal', category: 'Operations', interest: 'Deliver reliably with available people and capacity.' }
  ];

  const RESPONSE_OPTIONS = [
    { id: 'pilot', title: 'Stage a guarded pilot', description: 'Limit exposure, learn from a small set of customers, and set clear stop/go gates.', tone: 'green' },
    { id: 'commit', title: 'Commit to the full move', description: 'Move quickly to establish a position and resource the launch across teams.', tone: 'blue' },
    { id: 'learn', title: 'Pause and learn first', description: 'Resolve key unknowns through customer conversations and local expertise.', tone: 'sand' }
  ];

  const clone = value => JSON.parse(JSON.stringify(value));

  function createScenario(input = {}) {
    if (input.caseId === 'vireon') return { ...Vireon.createCaseScenario(), ...clone(input), caseId: 'vireon', rounds: [], status: 'ready' };
    const actors = (input.actors && input.actors.length ? input.actors : DEFAULT_ACTORS).map((actor, i) => ({
      id: String(actor.id || `actor-${i + 1}`), name: String(actor.name || `Actor ${i + 1}`).trim(),
      side: actor.side === 'internal' ? 'internal' : 'external', category: String(actor.category || 'Stakeholder'),
      interest: String(actor.interest || '').trim()
    })).filter(actor => actor.name);
    return {
      id: input.id || `scenario-${Date.now()}`, move: String(input.move || 'Enter a new regional market').trim(),
      context: String(input.context || '').trim(), objective: String(input.objective || '').trim(),
      kind: input.kind === 'sample' ? 'sample' : 'custom',
      horizon: String(input.horizon || 'Next 12 months'), totalRounds: Math.max(2, Math.min(4, Number(input.totalRounds) || 3)),
      actors, assumptions: Array.isArray(input.assumptions) ? input.assumptions : [
        'Actor reactions are synthetic prompts, not views from real people or organisations.',
        'No company-specific Vireon background or market research was supplied.',
        'The team can change pace, scope or sequencing as new information arrives.'
      ], rounds: [], currentWorld: { customerConfidence: 'Unexamined', competitivePressure: 'Unexamined', deliveryReadiness: 'Unexamined', regulatoryClarity: 'Unexamined' },
      createdAt: input.createdAt || new Date().toISOString(), status: 'ready'
    };
  }

  function reactionFor(actor, scenario, roundIndex, previousResponse) {
    const move = scenario.move.toLowerCase();
    const isPrice = /price|discount|tariff|cost/.test(move);
    const isMarket = /market|region|launch|enter|expand/.test(move);
    const stage = roundIndex + 1;
    const follow = previousResponse === 'pilot' ? 'A bounded pilot gives them a chance to observe before making a larger commitment.' :
      previousResponse === 'commit' ? 'The company’s stronger commitment changes the stakes and raises expectations.' :
      previousResponse === 'learn' ? 'The pause creates room for evidence, though others may use the time to move first.' :
      'The initial move gives them a reason to assess what changes for them.';
    const byCategory = {
      competitor: isPrice ? ['A rival tests a targeted discount in the segment most exposed to the price change.', 'A second player watches the first response, then considers undercutting the new market price.', 'Competitive offers begin to look harder to unwind; rivals test whether the company will defend its position.'] : ['A rival studies the entry and may answer where customer overlap looks strongest.', 'A competitor tests a local partnership or a narrower offer to protect its accounts.', 'The competitor’s move prompts customers to compare service commitments as well as price.'],
      customers: isPrice ? ['Customers welcome the headline price but ask whether service and total cost will hold up.', 'A large buyer requests matching terms, while smaller buyers wait to see if discounts spread.', 'Procurement starts comparing offers; switching interest depends on credible delivery assurances.'] : ['Prospects ask for local references, support coverage and proof the offer fits their needs.', 'A first interested account asks for a pilot, shifting attention from market size to delivery detail.', 'Customer feedback separates genuine demand from curiosity; evidence is still limited.'],
      regulator: ['Local requirements and approval steps need checking before scope or timing is fixed.', 'A clarification request could change the launch sequence; the applicable rules are not yet verified.', 'The team should confirm whether the planned operating model triggers additional obligations.'],
      sales: isPrice ? ['Sellers see a simpler opening conversation but need guardrails to avoid unplanned discounting.', 'Requests for matching terms put pressure on deal approvals and margin discipline.', 'The team needs a clear exception path or inconsistent promises may spread.'] : ['The team needs a clear offer and escalation path before making commitments to prospects.', 'Early interest creates pressure to promise coverage that may not yet be staffed.', 'Sales feedback can reveal demand, but anecdotes need to be separated from validated evidence.'],
      operations: ['Delivery capacity and local support need testing against the launch scope.', 'A wider commitment increases coordination needs; bottlenecks could surface before demand is proven.', 'A controlled sequence gives the team time to learn, provided ownership and service levels are explicit.'],
      employees: ['Employees look for clarity about workload, skills and how the move affects existing priorities.', 'Uncertainty may spread if teams hear commitments before plans and responsibilities are clear.', 'A pause can reduce disruption, but prolonged ambiguity may weaken ownership.'],
      legislation: ['Applicable local rules and approval steps need verification before a launch commitment.', 'A rule interpretation could affect timing or operating requirements; confirm with qualified local advice.', 'The team should monitor for requirements that could change the permitted scope.']
    };
    let pool = byCategory[actor.id] || (actor.side === 'internal' ? byCategory.operations : byCategory.customers);
    let reaction = pool[(stage - 1) % pool.length];
    if (stage > 1 || previousResponse) reaction += ` ${follow}`;
    return { actorId: actor.id, actorName: actor.name, side: actor.side, category: actor.category, interest: actor.interest, reaction, rationale: `${actor.name} is responding through the lens of its stated interest: ${actor.interest || 'its own objectives and constraints'}`, uncertainty: stage === 1 ? 'Medium' : 'High', evidenceType: 'Synthetic hypothesis', impact: actor.side === 'internal' ? 'Execution' : 'Market' };
  }

  function generateRound(scenario, roundIndex) {
    if (!scenario || !Array.isArray(scenario.actors) || scenario.actors.length < 2) throw new Error('A scenario needs at least two named actors.');
    if (roundIndex < 0 || roundIndex >= scenario.totalRounds) throw new Error('This round is outside the configured simulation.');
    if (scenario.caseId === 'vireon') return Vireon.generateCaseRound(scenario, roundIndex);
    const prev = scenario.rounds[roundIndex - 1];
    const reactions = scenario.actors.map(actor => reactionFor(actor, scenario, roundIndex, (prev && prev.responseId) || (scenario.branch && scenario.branch.responseId)));
    const external = reactions.filter(r => r.side === 'external');
    const internal = reactions.filter(r => r.side === 'internal');
    const chain = [];
    if (external.length) chain.push({ actor: external[0].actorName, event: external[0].reaction });
    if (external.length > 1) chain.push({ actor: external[1].actorName, event: `${external[0].actorName}'s response changes what ${external[1].actorName} needs to evaluate.` });
    if (internal.length) chain.push({ actor: internal[0].actorName, event: `The internal team must adjust to the resulting ${internal[0].impact.toLowerCase()} pressure.` });
    if (internal.length > 1) chain.push({ actor: internal[1].actorName, event: `${internal[1].actorName} absorbs the second-order effect: coordination and capacity become more important.` });
    const roundNo = roundIndex + 1;
    const update = roundNo === 1 ? 'The move is now a set of questions the team can test.' : prev.responseId === 'pilot' ? 'The pilot contains exposure, but learning speed and delivery discipline become the next constraints.' : prev.responseId === 'commit' ? 'The larger commitment increases visibility and internal load before key uncertainties are resolved.' : 'The pause creates room to validate assumptions, while competitors and customers continue to make their own choices.';
    const risks = roundNo === 1 ? ['Demand may be weaker or slower than early interest suggests.', 'Local requirements and delivery capacity are not yet validated.'] : prev.responseId === 'commit' ? ['Resource commitments could outrun validated demand.', 'A public commitment may be difficult to reverse if assumptions fail.'] : prev.responseId === 'pilot' ? ['A small pilot may not represent the broader market.', 'Clear stop/go criteria are needed to prevent scope creep.'] : ['Delay may give faster-moving rivals an advantage.', 'Customer interest may cool while the team gathers evidence.'];
    const opportunities = roundNo === 1 ? ['A bounded customer test could reveal what buyers value most.', 'The team can adapt scope before making a larger commitment.'] : prev.responseId === 'pilot' ? ['Use pilot feedback to refine the offer before scaling.', 'A staged plan can preserve the option to stop or expand.'] : prev.responseId === 'commit' ? ['A clear commitment may attract partners and early customers.', 'Early execution can expose operational issues while there is time to adapt.'] : ['Targeted research can resolve the highest-impact unknowns.', 'A deliberate pause can protect resources and clarify entry conditions.'];
    const state = { customerConfidence: external.some(r => /customer/i.test(r.category)) ? (roundNo > 1 ? 'Interest needs proof' : 'Interest untested') : 'Unexamined', competitivePressure: external.some(r => /competitor/i.test(r.category)) ? (roundNo > 1 ? 'Response taking shape' : 'Rivals may respond') : 'Unexamined', deliveryReadiness: internal.some(r => /operations|employee/i.test(r.category)) ? (prev && prev.responseId === 'commit' ? 'Capacity under pressure' : 'Needs validation') : 'Unexamined', regulatoryClarity: external.some(r => /regulator|legislation/i.test(r.category)) ? 'Requirements unverified' : 'Not assessed' };
    return { round: roundNo, title: ['The opening move', 'Responses start to compound', 'The pressure becomes clearer', 'A decision point emerges'][roundNo - 1], reactions, chain, worldUpdate: update, worldState: state, risks, opportunities, responseOptions: clone(RESPONSE_OPTIONS), responseId: null, responseTitle: null, responseNote: null, generatedAt: new Date().toISOString() };
  }

  function selectResponse(round, responseId) {
    const option = round.responseOptions.find(item => item.id === responseId);
    if (!option) throw new Error('Choose one of the available company responses.');
    round.responseId = option.id; round.responseTitle = option.title; round.responseNote = option.description;
    return round;
  }

  function advance(scenario) {
    if (!scenario.rounds.length) scenario.rounds.push(generateRound(scenario, 0));
    const last = scenario.rounds[scenario.rounds.length - 1];
    if (!last.responseId) throw new Error('Select a company response before advancing.');
    if (scenario.rounds.length >= scenario.totalRounds) { scenario.status = 'complete'; return null; }
    const next = generateRound(scenario, scenario.rounds.length);
    scenario.rounds.push(next); scenario.currentWorld = clone(next.worldState); scenario.status = 'running';
    return next;
  }

  function qualitativeFor(path, row, history) {
    const responses = history.map(round => round.responseId);
    const chosenPilot = responses.includes('pilot');
    if (path === 'A') {
      return ({ Objective: 'Direct progress; assumptions remain exposed.', 'Customer response': 'Demand and willingness to switch need validation.', 'Financial pressure': 'Higher exposure before the response is known.', 'Operational load': 'More teams coordinate at once.', 'Regulatory exposure': 'Unverified requirements could affect timing.', 'Execution complexity': 'High; sequence and ownership matter.', 'Key uncertainty': 'Can demand, delivery and local conditions align?' })[row];
    }
    if (path === 'B') return ({ Objective: 'Progress with a learning gate before scaling.', 'Customer response': 'Pilot feedback can test the offer with real prospects.', 'Financial pressure': 'More bounded if scope and stop criteria hold.', 'Operational load': 'Staged workload, with pilot support still required.', 'Regulatory exposure': 'Verify requirements before expanding scope.', 'Execution complexity': 'Moderate; the gates need an owner.', 'Key uncertainty': 'Will the pilot be representative enough to guide scale?' })[row];
    return ({ Objective: 'Preserve options while key unknowns are checked.', 'Customer response': 'Conversations can clarify demand; interest may cool.', 'Financial pressure': 'Lower immediate commitment, with possible opportunity cost.', 'Operational load': 'More time to plan capacity and ownership.', 'Regulatory exposure': 'Time to seek qualified local clarification.', 'Execution complexity': 'Lower now; restarting later may be harder.', 'Key uncertainty': 'What is the cost of waiting for more evidence?' })[row];
  }

  function buildBrief(scenario) {
    const caseOutput = scenario.caseId === 'vireon' ? Vireon.caseBrief(scenario) : {};
    const rounds = scenario.rounds || [];
    const risks = [...new Set(rounds.flatMap(round => round.risks || []))].slice(0, 5);
    const opportunities = [...new Set(rounds.flatMap(round => round.opportunities || []))].slice(0, 4);
    const responses = rounds.filter(round => round.responseTitle).map(round => `Round ${round.round}: ${round.responseTitle} — ${round.responseNote}`);
    const last = rounds[rounds.length - 1];
    const decisionPoints = [
      'Before committing: confirm which evidence is essential to the go / no-go decision.',
      'At the next review: compare actual customer signals and delivery readiness with the scenario assumptions.',
      'If requirements or operating conditions change: pause expansion and reassess scope.'
    ];
    const signals = [
      'Customer discovery: repeated requests for a pilot, proof points or specific service terms (review weekly during discovery).',
      'Competitive response: changes in rival offers or account activity (review at each planning meeting).',
      'Delivery readiness: named owners, capacity and support coverage for the proposed scope (check before each gate).',
      'Local requirements: written confirmation from qualified local expertise before any market commitment.'
    ];
    return { title: scenario.move, objective: scenario.objective || 'Clarify what evidence supports the move.', horizon: scenario.horizon, completedRounds: rounds.length, selectedResponses: responses, risks: risks.length ? risks : ['Validate demand, delivery capacity and applicable requirements before committing.'], opportunities: opportunities.length ? opportunities : ['Use focused discovery to resolve the highest-impact uncertainty.'], contingencies: ['If customer evidence is weak, narrow the scope or defer the next investment.', 'If delivery capacity is constrained, stage the rollout and assign accountable owners.', 'If local requirements change the economics or timing, revisit the move before expanding.'], decisionPoints, signals, assumptions: scenario.assumptions, finalWorld: last ? last.worldState : scenario.currentWorld, caveat: 'Scenario hypotheses based on synthetic demo logic. No external research or company-specific facts were used.', ...caseOutput };
  }

  function validateScenario(value) {
    return Boolean(value && typeof value.move === 'string' && value.move.trim() && Array.isArray(value.actors) && value.actors.length >= 2 && Number.isInteger(value.totalRounds) && value.totalRounds >= 2 && value.totalRounds <= 4 && Array.isArray(value.rounds));
  }

  return { DEFAULT_ACTORS, RESPONSE_OPTIONS, createScenario, generateRound, selectResponse, advance, qualitativeFor, buildBrief, validateScenario, clone };
});
