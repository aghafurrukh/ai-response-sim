import { randomUUID } from 'node:crypto';
import { createEngine, validateScenario, createCaseScenario } from '../src/lib/simulation-core.mjs';

const ACTORS = [
  { id: 'competitor', name: 'Competitors', side: 'external', category: 'Competitor', interest: 'Protect market position and margins.' },
  { id: 'customers', name: 'Customers', side: 'external', category: 'Customers', interest: 'Receive reliable service and value.' },
  { id: 'regulator', name: 'Regulators', side: 'external', category: 'Regulator', interest: 'Ensure compliance with applicable requirements; requirements are unverified.' },
  { id: 'partners', name: 'Partners', side: 'external', category: 'Partners', interest: 'Protect commercial terms and reliable collaboration.' },
  { id: 'employees', name: 'Employees', side: 'internal', category: 'Employees', interest: 'Protect skills, workload and job stability.' },
  { id: 'sales', name: 'Sales team', side: 'internal', category: 'Sales', interest: 'Win business without unprofitable promises.' },
  { id: 'operations', name: 'Operations team', side: 'internal', category: 'Operations', interest: 'Maintain capacity and service quality.' }
];
const list = items => items.map(item => `- ${item}`).join('\n');
export function formatRound(round) {
  return `## Round ${round.round}: ${round.title}\n\n${round.reactions.map(r => `### ${r.actorName} (${r.side})\n${r.reaction}\nRationale: ${r.rationale}\nUncertainty: ${r.uncertainty}\nAlternative: ${r.alternativeReaction}\n${list(r.impacts.map(i => `${i.area}: ${i.direction} — ${i.why}`))}`).join('\n\n')}\n\n### What compounds\n${round.chain.map(c => `${c.actor}: ${c.event}`).join(' → ')}\n\n### World update\n${round.worldUpdate}\n${list(Object.entries(round.worldState).map(([k, v]) => `${k}: ${v}`))}\n\n### Risks\n${list(round.risks)}\n\n### Opportunities\n${list(round.opportunities)}\n\n### Your response\n${round.responseOptions.map(o => `- ${o.id === 'learn' ? 'wait' : o.id}: ${o.title} — ${o.description}`).join('\n')}\n\nChoose pilot, commit, or wait, or send “respond: YOUR RESPONSE”. These are hypotheses, not forecasts.`;
}
export function formatOutputs(scenario) {
  const comparison = scenario.comparison;
  const labels = scenario.caseId === 'vireon' ? ['Commit to SEA', 'Gate SEA rollout', 'Revisit US'] : ['Proceed', 'Pilot', 'Wait'];
  const brief = scenario.aiBrief;
  return `# Decision brief: ${scenario.move}\n\n${brief.summary}\n\n## Plan rehearsed\n${list(scenario.rounds.map(r => `Round ${r.round}: ${r.responseTitle} — ${r.responseNote}`))}\n\n## Compare alternatives\n${comparison.rows.map(r => `### ${r.dimension}\n- ${labels[0]}: ${r.A}\n- ${labels[1]}: ${r.B}\n- ${labels[2]}: ${r.C}`).join('\n\n')}\n\n${comparison.question}\n${comparison.rationale}\n\n${[['Risks', brief.risks], ['Opportunities', brief.opportunities], ['Contingencies', brief.contingencies], ['Decision points', brief.decisionPoints], ['Signals to watch', brief.signals], ['Assumptions', scenario.assumptions]].map(([heading, items]) => `## ${heading}\n${list(items)}`).join('\n\n')}\n\nAI-generated hypotheses based on your inputs, not external research or a forecast. Validate assumptions before acting. Send new to begin another rehearsal.`;
}
function setupSummary(scenario) {
  return `Move: ${scenario.move}\nObjective: ${scenario.objective}\nContext: ${scenario.context || 'Not supplied; no company or market facts assumed.'}\nRounds: ${scenario.totalRounds}\nActors: ${scenario.actors.map(a => `${a.name} (${a.side})`).join(', ')}\n\nSend context: ... or objective: ... to refine the setup, rounds: 2/3/4, or actors: followed by a JSON array of {name, side, category, interest}. Send start when ready. Do not share information you are not authorized to send to OpenRouter.`;
}
function createScenario(move) {
  if (move.length > 200) throw new Error('Keep the move to 200 characters; add details separately with context: ...');
  return { move, objective: 'Expose weaknesses, interactions and opportunities before committing.', context: '', horizon: 'Next 12 months', totalRounds: 3,
    actors: structuredClone(ACTORS), assumptions: ['All actor reactions are AI-generated hypotheses, not actual stakeholder views.', 'No external research has been supplied.', 'Default actor profiles are provisional; confirm their relevance before starting.'],
    rounds: [], currentWorld: { customerConfidence: 'Unexamined', competitivePressure: 'Unexamined', deliveryReadiness: 'Unexamined', regulatoryClarity: 'Unexamined' } };
}

export class Facilitator {
  constructor({ store, complete, model, maxJobs = 4 }) {
    this.store = store;
    this.engine = createEngine({ complete, model, includeSurprises: true });
    this.running = new Set();
    this.tasks = new Map();
    this.maxJobs = maxJobs;
  }
  async chat(body) {
    const key = this.store.key(body.source, body.conversation_id);
    return this.store.locked(key, async () => {
      let session = await this.store.read(key);
      const message = body.message.trim();
      const lower = message.toLowerCase();
      if (session?.job?.state === 'running' && !this.running.has(key)) {
        session.job.state = 'failed';
        session.job.error = 'The previous job was interrupted; it was not automatically replayed. Check provider usage, then send retry.';
        await this.store.write(key, session);
      }
      if (session?.job?.state === 'running') return { response: 'The rehearsal is still generating. Send status to retrieve the result.', job_id: session.job.id };
      if (['vireon', '/vireon', 'load vireon', '/scenario vireon'].includes(lower) && (!session || ['intake', 'setup', 'complete'].includes(session.stage))) {
        session = { stage: 'setup', scenario: createCaseScenario() };
        await this.store.write(key, session);
        return { response: setupSummary(session.scenario) };
      }
      if (['help', '/help'].includes(lower)) return { response: 'Send vireon to load the fictional case, or your strategic move to frame a rehearsal. Then add context, confirm actors, and send start. After a round choose pilot, commit, wait, or respond: ... . Send status for results, brief after completion, retry after an error, or new to start over.' };
      if (['new', '/new', 'reset', '/reset'].includes(lower)) {
        await this.store.write(key, { stage: 'intake' });
        return { response: 'What strategic move should the team rehearse? Keep the move concise; we can add context next.' };
      }
      if (!session || session.stage === 'intake') {
        if (['status', '/status', 'start', '/start', 'brief', 'compare'].includes(lower)) return { response: 'What strategic move would you like to rehearse?' };
        session = { stage: 'setup', scenario: createScenario(message) };
        await this.store.write(key, session);
        return { response: setupSummary(session.scenario) };
      }
      if (['status', '/status', 'brief', '/brief', 'compare', '/compare'].includes(lower)) return { response: this.describe(session) };
      if (session.job?.state === 'failed') {
        if (!['retry', '/retry'].includes(lower)) return { response: `${session.job.error}\nSend retry to try the failed step again, or new to discard this rehearsal.` };
        return this.launch(key, session, session.job.action);
      }
      if (session.stage === 'setup') {
        if (['start', '/start'].includes(lower)) {
          validateScenario(session.scenario);
          return this.launch(key, session, 'round');
        }
        const match = message.match(/^\/?(context|objective|rounds|actors)\s*:\s*([\s\S]+)$/i);
        if (!match) return { response: setupSummary(session.scenario) };
        const name = match[1].toLowerCase();
        const value = match[2].trim();
        const next = structuredClone(session.scenario);
        if (name === 'context') { if (value.length > 5000) throw new Error('Context must be at most 5,000 characters.'); next.context = value; }
        if (name === 'objective') { if (value.length > 1000) throw new Error('Objective must be at most 1,000 characters.'); next.objective = value; }
        if (name === 'rounds') { if (!/^[234]$/.test(value)) throw new Error('Choose 2, 3, or 4 rounds.'); next.totalRounds = Number(value); }
        if (name === 'actors') {
          let actors;
          try { actors = JSON.parse(value); } catch { throw new Error('Actors must be a JSON array of {name, side, category, interest}.'); }
          if (!Array.isArray(actors) || actors.length < 2 || actors.length > 10) throw new Error('Choose 2–10 actors.');
          next.actors = actors.map((a, i) => {
            if (!a || typeof a.name !== 'string' || !['internal', 'external'].includes(a.side) || typeof a.interest !== 'string' || typeof a.category !== 'string' || a.category.length > 80) throw new Error('Each actor needs name, side (internal/external), category and interest.');
            return { id: `actor-${i + 1}`, name: a.name, side: a.side, category: a.category, interest: a.interest };
          });
        }
        validateScenario(next);
        session.scenario = next;
        await this.store.write(key, session);
        return { response: setupSummary(next) };
      }
      if (session.stage === 'complete') return { response: formatOutputs(session.scenario) };
      const round = session.scenario.rounds.at(-1);
      if (!round) throw new Error('Round history is incomplete. Send new to restart.');
      const id = ({ pilot: 'pilot', commit: 'commit', wait: 'learn', learn: 'learn', '1': 'pilot', '2': 'commit', '3': 'learn' })[lower.replace(/^\//, '')];
      const option = round.responseOptions.find(o => o.id === id || o.title.toLowerCase() === lower);
      const custom = message.match(/^respond\s*:\s*([\s\S]+)$/i)?.[1]?.trim();
      if (custom && custom.length > 1000) throw new Error('Keep the custom response under 1,000 characters.');
      if (!option && !custom) return { response: 'Choose pilot, commit, or wait, or send respond: YOUR RESPONSE. Send status to review the round.' };
      const next = structuredClone(session);
      const selected = next.scenario.rounds.at(-1);
      selected.responseId = option?.id || 'custom';
      selected.responseTitle = option?.title || 'Team-defined response';
      selected.responseNote = option?.description || custom;
      return this.launch(key, next, next.scenario.rounds.length === next.scenario.totalRounds ? 'outputs' : 'round');
    });
  }
  describe(session) {
    if (session.job?.state === 'failed') return session.job.error;
    if (session.stage === 'complete') return formatOutputs(session.scenario);
    if (session.stage === 'setup') return setupSummary(session.scenario);
    const round = session.scenario.rounds.at(-1);
    return round ? formatRound(round) : 'No round has been generated yet. Send start.';
  }
  async launch(key, session, action) {
    if (this.running.size >= this.maxJobs) return { response: 'Other rehearsals are generating. Please try your choice again shortly.' };
    session.job = { id: randomUUID(), action, state: 'running', startedAt: new Date().toISOString() };
    await this.store.write(key, session);
    this.running.add(key);
    const task = this.execute(key, structuredClone(session));
    this.tasks.set(key, task);
    void task.finally(() => { this.running.delete(key); this.tasks.delete(key); });
    return { response: 'Generating the rehearsal in the background. Send status to retrieve the result; your choices are saved.', job_id: session.job.id };
  }
  async execute(key, session) {
    try {
      if (session.job.action === 'round') {
        const round = await this.engine.generateRound(session.scenario, session.scenario.rounds.length);
        session.scenario.rounds.push(round);
        session.scenario.currentWorld = round.worldState;
        session.stage = 'decision';
      } else {
        // Checkpoint each output so a failed brief does not regenerate a paid comparison.
        if (!session.scenario.comparison) {
          session.scenario.comparison = await this.engine.compare(session.scenario);
          await this.store.locked(key, () => this.store.write(key, session));
        }
        if (!session.scenario.aiBrief) session.scenario.aiBrief = await this.engine.brief(session.scenario);
        session.stage = 'complete';
      }
      session.job.state = 'complete';
    } catch (error) {
      session.job.state = 'failed';
      session.job.error = error.name === 'ModelError' ? error.message : 'This step failed. Your choices are saved. Check provider usage before sending retry.';
    }
    try { await this.store.locked(key, () => this.store.write(key, session)); }
    catch { console.error('[agent] Could not persist job result; check /data permissions.'); }
  }
  async drain() { await Promise.all([...this.tasks.values()]); }
}
