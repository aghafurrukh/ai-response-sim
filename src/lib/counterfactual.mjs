// Counterfactual branches: three independently simulated paths from identical starting evidence.
import { CASE, observations } from './vireon-case.mjs';

export const HYPOTHETICAL_LABEL = 'Hypothetical simulation — not an observed fact or forecast';
const GENERIC_OPTIONS = [
  { id: 'commit', title: 'Commit to the full move', description: 'Move quickly and resource the launch across teams.', tone: 'blue' },
  { id: 'pilot', title: 'Stage a guarded pilot', description: 'Limit exposure and set clear stop/go gates.', tone: 'green' },
  { id: 'learn', title: 'Pause and learn first', description: 'Resolve key unknowns before committing.', tone: 'sand' }
];
const BRANCH_ORDER = [['A', 'commit'], ['B', 'pilot'], ['C', 'learn']];
const clone = value => JSON.parse(JSON.stringify(value));

export function responseOptionsFor(scenario) {
  return clone(scenario.caseId === 'vireon' ? CASE.responseOptions : GENERIC_OPTIONS);
}

export function startingEvidence(scenario) {
  if (scenario.caseId === 'vireon') {
    return {
      kind: 'case', asOf: CASE.asOf, fictional: true,
      observations: observations().map(o => ({ id: o.id, label: o.label, value: o.value, unit: o.unit, period: o.period, basis: o.basis, source: o.source, operator: o.operator, threshold: o.threshold, assumptionStatus: o.assumptionStatus, triggered: o.triggered })),
      distinctions: [
        'US separator tariff (15% on EU-made separators) is separate from the effective US duty on EU dosing pumps.',
        'Brno: 368 hours is a recorded actual (16 Nov); 376 hours is a plan (23 Nov); the gate is 400.',
        'Renewals: 84% is the completed Q3 cohort; Q4 data is incomplete and is not used.',
        'Recorded observations, estimates (e.g. SEA demand) and model hypotheses are labelled separately.'
      ],
      assumptions: clone(CASE.assumptions)
    };
  }
  return { kind: 'scenario', context: scenario.context || '', objective: scenario.objective || '', assumptions: clone(scenario.assumptions || []), distinctions: ['No company facts beyond the scenario text are assumed.'] };
}

export function createBranches(base) {
  if (!base || !Array.isArray(base.actors) || base.actors.length < 2) throw new Error('A scenario with at least two actors is required.');
  const options = responseOptionsFor(base);
  return BRANCH_ORDER.map(([path, responseId]) => {
    const option = options.find(o => o.id === responseId);
    const scenario = clone({
      id: `${base.id || 'scenario'}-branch-${path}`, caseId: base.caseId, kind: base.kind, mode: base.mode,
      move: base.move, context: base.context, objective: base.objective, horizon: base.horizon,
      totalRounds: base.totalRounds, actors: base.actors, assumptions: base.assumptions || [],
      currentWorld: base.initialWorld || base.currentWorld, rounds: [], status: 'ready'
    });
    scenario.branch = { path, responseId, title: option.title, description: option.description };
    return {
      id: `branch-${path}-${responseId}`, path, responseId, response: option,
      startingEvidence: startingEvidence(base), scenario,
      status: 'pending', rounds: scenario.rounds, worldState: clone(scenario.currentWorld),
      risks: [], opportunities: [], assumptions: clone(base.assumptions || []), uncertainty: [], label: HYPOTHETICAL_LABEL, error: ''
    };
  });
}

function applyResponse(round, branch) {
  const option = (round.responseOptions || []).find(o => o.id === branch.responseId) || branch.response;
  round.responseId = branch.responseId; round.responseTitle = option.title; round.responseNote = option.description;
  return round;
}

export function finalizeBranch(branch) {
  const rounds = branch.scenario.rounds;
  branch.rounds = rounds;
  const last = rounds[rounds.length - 1];
  branch.worldState = clone(last ? last.worldState : branch.scenario.currentWorld);
  branch.risks = rounds.map(r => ({ round: r.round, items: [...(r.risks || [])] }));
  branch.opportunities = [...new Set(rounds.flatMap(r => r.opportunities || []))];
  branch.uncertainty = last ? last.reactions.map(r => ({ actorId: r.actorId, actorName: r.actorName, uncertainty: r.uncertainty })) : [];
  branch.status = rounds.length === branch.scenario.totalRounds ? 'complete' : branch.status;
  return branch;
}

// generateRound(scenario, index) may be sync (offline) or async (model API); each branch runs on its own copy.
export async function runBranch(branch, generateRound) {
  branch.status = 'running'; branch.error = '';
  try {
    for (let i = branch.scenario.rounds.length; i < branch.scenario.totalRounds; i++) {
      const round = clone(await generateRound(clone(branch.scenario), i));
      applyResponse(round, branch);
      branch.scenario.rounds.push(round);
      branch.scenario.currentWorld = clone(round.worldState);
    }
    return finalizeBranch(branch);
  } catch (error) {
    branch.status = 'error'; branch.error = error instanceof Error ? error.message : String(error);
    finalizeBranch(branch); return branch;
  }
}

export function assertFair(branches) {
  const key = b => JSON.stringify([b.startingEvidence, b.scenario.actors, b.scenario.totalRounds, b.scenario.horizon, b.scenario.move]);
  return branches.length === 3 && branches.every(b => key(b) === key(branches[0])) && new Set(branches.map(b => b.responseId)).size === 3;
}

export function compareBranches(branches) {
  const complete = branches.filter(b => b.status === 'complete');
  const actors = branches[0].scenario.actors;
  const stakeholders = actors.map(actor => {
    const byBranch = branches.map(b => {
      const r = b.rounds[b.rounds.length - 1]?.reactions.find(x => x.actorId === actor.id);
      return { path: b.path, reaction: r?.reaction || 'Not simulated.', uncertainty: r?.uncertainty || '—' };
    });
    return { actorId: actor.id, actorName: actor.name, differs: new Set(byBranch.map(x => x.reaction)).size > 1, byBranch };
  });
  const evidence = branches[0].startingEvidence;
  const gates = evidence.kind === 'case'
    ? evidence.observations.map(o => ({ label: o.label, rule: `${o.operator} ${o.threshold} ${o.unit}`, current: `${o.value} ${o.unit} (${o.period}, ${o.basis})`, triggered: o.triggered }))
    : [];
  return {
    fair: assertFair(branches), complete: complete.length === 3, label: HYPOTHETICAL_LABEL,
    paths: branches.map(b => ({ path: b.path, id: b.id, title: b.response.title, status: b.status, error: b.error, summary: b.rounds.map(r => `R${r.round}: ${r.title}`), worldState: b.worldState, finalUpdate: b.rounds[b.rounds.length - 1]?.worldUpdate || '', risks: b.risks, opportunities: b.opportunities })),
    stakeholders,
    assumptions: evidence.assumptions,
    gates,
    missingEvidence: evidence.kind === 'case'
      ? ['No financial outcome per branch is calculated: the case has no branch revenue or return data.', 'US final-assembly costs and customs-origin eligibility are unknown.', 'Q4 renewal data is incomplete.']
      : ['No financial outcome per branch is calculated: no supporting data was provided.']
  };
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ul = items => `<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;

export function renderComparison(c) {
  const pathCards = c.paths.map(p => `<article class="cf-path" data-branch="${esc(p.id)}"><div class="eyebrow muted">PATH ${esc(p.path)} · ${esc(p.status.toUpperCase())}</div><h3>${esc(p.title)}</h3><span class="hypothesis-pill">◈ HYPOTHETICAL SIMULATION</span>${p.error ? `<p class="case-warning">${esc(p.error)}</p>` : ''}<b>What happens</b>${ul(p.summary)}<p>${esc(p.finalUpdate)}</p><b>World state</b>${ul(Object.entries(p.worldState || {}).map(([k, v]) => `${k}: ${v}`))}<b>How risks compound</b>${ul(p.risks.map(r => `Round ${r.round}: ${r.items.join(' · ')}`))}<b>Opportunities</b>${ul(p.opportunities)}</article>`).join('');
  const stake = c.stakeholders.map(s => `<tr><th>${esc(s.actorName)}${s.differs ? ' <span class="case-warning">DIFFERS</span>' : ''}</th>${s.byBranch.map(x => `<td>${esc(x.reaction)}<br><small>Uncertainty: ${esc(x.uncertainty)}</small></td>`).join('')}</tr>`).join('');
  return `<div class="compare-banner"><span>◈</span><div><b>${esc(c.label)}</b><p>${c.fair ? 'All three branches share identical starting evidence, actors, horizon and number of rounds.' : 'Fairness check failed: branches do not share identical starting conditions.'}</p></div></div><div class="cf-paths">${pathCards}</div><h3>Which stakeholders react differently</h3><div class="compare-table-wrap"><table class="compare-table"><thead><tr><th>STAKEHOLDER</th>${c.paths.map(p => `<th>${esc(p.path)} · ${esc(p.title)}</th>`).join('')}</tr></thead><tbody>${stake}</tbody></table></div><div class="cf-grid"><section><h3>Most consequential assumptions</h3>${ul(c.assumptions)}</section><section><h3>Decision gates to monitor</h3>${c.gates.length ? ul(c.gates.map(g => `${g.label}: revisit ${g.rule}; current ${g.current} — ${g.triggered ? 'REVIEW TRIGGERED' : 'not triggered'}`)) : '<p>Define gates from the scenario assumptions.</p>'}</section><section><h3>Missing evidence</h3>${ul(c.missingEvidence)}</section></div>`;
}
