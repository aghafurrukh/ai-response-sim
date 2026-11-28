// @ts-nocheck -- verbatim port of the original ai-engine.js; model calls go through the Lovable AI Gateway.
import { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";

const WORLD_FIELDS = ['customerConfidence', 'competitivePressure', 'deliveryReadiness', 'regulatoryClarity'];
const DIMENSIONS = ['Objective', 'Customer response', 'Financial pressure', 'Operational load', 'Regulatory exposure', 'Execution complexity', 'Key uncertainty'];
const RESPONSES = [
  { id: 'pilot', tone: 'green' },
  { id: 'commit', tone: 'blue' },
  { id: 'learn', tone: 'sand' }
];

class ModelError extends Error {
  constructor(message, status = 502) { super(message); this.name = 'ModelError'; this.status = status; }
}

function needString(value, label, max = 1200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new ModelError(`The model returned an invalid ${label}.`, 502);
  return value.trim();
}
function needList(value, label, { min = 1, max = 8 } = {}) {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new ModelError(`The model returned an invalid ${label} list.`, 502);
  return value;
}
function parseContent(content, label) {
  if (typeof content !== 'string') throw new ModelError(`The model returned no ${label} content.`, 502);
  try { const value = JSON.parse(content); if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error(); return value; }
  catch { throw new ModelError(`The model returned malformed JSON for ${label}.`, 502); }
}

function createEngine(config = {}) {
  const model = 'openai/gpt-6-astra';

  const complete = config.complete || completeViaGateway;
  async function completeViaGateway(system, input, label, maxTokens = 1200) {
    let response;
    try {
      response = await generateResponse({
        model: "openai/gpt-6-astra",
        max_output_tokens: Math.max(maxTokens * 4, 4000),
        text: { format: { type: "json_object" } },
        input: [
          { role: "system", content: system + " Respond with a JSON object only." },
          { role: "user", content: JSON.stringify(input) }
        ]
      });
    } catch (error) {
      if (error instanceof RateLimitError) throw new ModelError('The AI rate limit was reached. Wait briefly, then retry.', 429);
      if (error instanceof PaymentRequiredError) throw new ModelError('AI credits are exhausted for this workspace. Add credits, then retry.', 402);
      if (error instanceof GatewayError) { console.error('[simulation] gateway error', label, error.code, error.httpStatus); throw new ModelError(`The AI request failed during ${label}. Retry the step.`, 502); }
      throw error;
    }
    let content = '';
    for (const item of response.output || []) {
      if (item.type === 'message') for (const part of item.content || []) if (part.type === 'output_text') content += part.text;
    }
    return parseContent(content, label);
  }

  async function generateRound(scenario, roundIndex) {
    validateScenario(scenario);
    if (!Number.isInteger(roundIndex) || roundIndex !== scenario.rounds.length || roundIndex >= scenario.totalRounds) throw new ModelError('The requested round does not match the saved simulation state.', 400);
    if (roundIndex > 0 && !scenario.rounds[roundIndex - 1].responseId) throw new ModelError('Choose a company response before generating the next round.', 400);
    const currentState = roundIndex ? scenario.rounds[roundIndex - 1].worldState : scenario.currentWorld;
    const actorSystem = [
      'You are one stakeholder-perspective analyst inside a strategic scenario rehearsal. Produce a plausible hypothetical reaction from the single actor provided.',
      'Use only the supplied scenario facts, actor profile, prior rounds, and current world state. Never claim to know a real person\'s private intent. Do not invent facts, sources, laws, market figures, or company details.',
      'Clearly treat the reaction as a hypothesis. Make it specific to the actor\'s stated interests, incentives, constraints, and the move. Distinguish rationale from evidence.',
      'Return only a JSON object with: reaction (1-3 sentences), rationale (1-2 sentences), uncertainty (low|medium|high), alternativeReaction (one plausible alternative), and impacts (array of 1-3 {area,direction,why}, where direction is pressure|opportunity|uncertain).'
    ].join(' ');
    const reactions = await Promise.all(scenario.actors.map(async actor => {
      const result = await complete(actorSystem, { scenario: compactScenario(scenario), assumptions: scenario.assumptions || [], priorRounds: scenario.rounds, roundIndex, currentState, actor }, `actor reaction for ${actor.name}`, 700);
      const uncertainty = String(result.uncertainty || '').toLowerCase();
      if (!['low', 'medium', 'high'].includes(uncertainty)) throw new ModelError(`The model returned invalid uncertainty for ${actor.name}.`, 502);
      const impacts = needList(result.impacts, `${actor.name} impacts`, { min: 1, max: 3 }).map(item => {
        if (!item || !['pressure', 'opportunity', 'uncertain'].includes(item.direction)) throw new ModelError(`The model returned an invalid impact for ${actor.name}.`, 502);
        return { area: needString(item.area, `${actor.name} impact area`, 80), direction: item.direction, why: needString(item.why, `${actor.name} impact rationale`, 400) };
      });
      return {
        actorId: actor.id, actorName: actor.name, side: actor.side, category: actor.category, interest: actor.interest,
        reaction: needString(result.reaction, `${actor.name} reaction`, 700), rationale: needString(result.rationale, `${actor.name} rationale`, 500),
        uncertainty: uncertainty[0].toUpperCase() + uncertainty.slice(1), alternativeReaction: needString(result.alternativeReaction, `${actor.name} alternative reaction`, 500),
        impacts, evidenceType: 'AI-generated hypothesis', impact: impacts.map(item => item.area).join(', ')
      };
    }));

    const synthesisSystem = [
      'You facilitate a strategic response simulation for a leadership team. Synthesize actor reactions into a plausible causal update, not a forecast.',
      'Only use provided scenario context and the supplied reactions. Do not invent evidence, sources, real-world facts, numbers, or laws. State uncertainty and preserve competing possibilities.',
      'Show how reactions connect in a cause-and-effect chain, including second-order effects. Update qualitative world-state labels only; do not assign numerical scores.',
      'Return only JSON: title (short), worldUpdate (2-4 sentences), worldState (strings for customerConfidence, competitivePressure, deliveryReadiness, regulatoryClarity), chain (3-6 {actor,event} links), risks (2-5 strings), opportunities (1-4 strings), responseOptions (exactly three options with ids pilot, commit, learn; each has title and description).'
    ].join(' ');
    const synthesis = await complete(synthesisSystem, { scenario: compactScenario(scenario), assumptions: scenario.assumptions || [], priorRounds: scenario.rounds, roundIndex, currentState, reactions }, 'round synthesis', 1800);
    const worldState = {};
    for (const field of WORLD_FIELDS) worldState[field] = needString(synthesis.worldState && synthesis.worldState[field], `world state ${field}`, 120);
    const chain = needList(synthesis.chain, 'causal chain', { min: 2, max: 6 }).map(link => ({ actor: needString(link.actor, 'causal actor', 80), event: needString(link.event, 'causal event', 320) }));
    const risks = needList(synthesis.risks, 'risks', { min: 2, max: 5 }).map(item => needString(item, 'risk', 300));
    const opportunities = needList(synthesis.opportunities, 'opportunities', { min: 1, max: 4 }).map(item => needString(item, 'opportunity', 300));
    const rawOptions = needList(synthesis.responseOptions, 'company responses', { min: 3, max: 3 });
    const responseOptions = RESPONSES.map(definition => {
      const option = rawOptions.find(item => item && item.id === definition.id);
      if (!option) throw new ModelError('The model did not return all three required company response paths.', 502);
      return { ...definition, title: needString(option.title, 'response title', 80), description: needString(option.description, 'response description', 260) };
    });
    return {
      round: roundIndex + 1, title: needString(synthesis.title, 'round title', 100), reactions,
      chain, worldUpdate: needString(synthesis.worldUpdate, 'world update', 700), worldState, risks, opportunities,
      responseOptions, responseId: null, responseTitle: null, responseNote: null, generatedAt: new Date().toISOString(), modelGenerated: true
    };
  }

  async function compare(scenario) {
    validateScenario(scenario);
    if (scenario.rounds.length < 2) throw new ModelError('Complete at least two rounds before comparing paths.', 400);
    const system = [
      'You are comparing strategic alternatives for a leadership-team scenario rehearsal. This is qualitative scenario reasoning, not prediction.',
      'Use the same scenario facts, actor profiles, and observed reactions for every path. Do not invent data or present false precision.',
      'Return JSON with rows: exactly one object per supplied dimension, each containing dimension, proceed, pilot, wait. Also return question and rationale strings.'
    ].join(' ');
    const result = await complete(system, { scenario: compactScenario(scenario), rounds: scenario.rounds, dimensions: DIMENSIONS, alternatives: { proceed: 'Proceed with the proposed move', pilot: 'Stage a guarded pilot', wait: 'Wait and learn first' } }, 'alternative comparison', 1800);
    const rows = needList(result.rows, 'comparison rows', { min: DIMENSIONS.length, max: DIMENSIONS.length }).map((row, index) => {
      if (!row || row.dimension !== DIMENSIONS[index]) throw new ModelError('The model returned comparison dimensions in an unexpected order.', 502);
      return { dimension: DIMENSIONS[index], A: needString(row.proceed, 'proceed comparison', 300), B: needString(row.pilot, 'pilot comparison', 300), C: needString(row.wait, 'wait comparison', 300) };
    });
    return { rows, question: needString(result.question, 'comparison question', 180), rationale: needString(result.rationale, 'comparison rationale', 600), modelGenerated: true };
  }

  async function brief(scenario) {
    validateScenario(scenario);
    if (!scenario.rounds.length) throw new ModelError('Run a round before preparing the decision brief.', 400);
    const system = [
      'You are a strategy workshop analyst writing a concise decision brief from a simulated scenario. This is not a forecast or recommendation based on external research.',
      'Use only the scenario and round outputs. Do not invent evidence, legal requirements, market facts, or company details. Keep advice conditional and operational.',
      'Return JSON with summary, risks (2-5), opportunities (1-4), contingencies (2-4), decisionPoints (2-4), and signals (3-5). Each item is one concise actionable sentence. Signals must include what to watch and a reasonable cadence.'
    ].join(' ');
    const result = await complete(system, { scenario: compactScenario(scenario), rounds: scenario.rounds, selectedResponses: scenario.rounds.map(round => ({ round: round.round, title: round.responseTitle, note: round.responseNote })) }, 'decision brief', 1800);
    return {
      summary: needString(result.summary, 'brief summary', 500),
      risks: needList(result.risks, 'brief risks', { min: 2, max: 5 }).map(item => needString(item, 'brief risk', 300)),
      opportunities: needList(result.opportunities, 'brief opportunities', { min: 1, max: 4 }).map(item => needString(item, 'brief opportunity', 300)),
      contingencies: needList(result.contingencies, 'contingencies', { min: 2, max: 4 }).map(item => needString(item, 'contingency', 300)),
      decisionPoints: needList(result.decisionPoints, 'decision points', { min: 2, max: 4 }).map(item => needString(item, 'decision point', 300)),
      signals: needList(result.signals, 'signals to watch', { min: 3, max: 5 }).map(item => needString(item, 'signal', 300)),
      modelGenerated: true
    };
  }

  return { generateRound, compare, brief, model, isConfigured: () => true, ModelError };
}

function validateScenario(scenario) {
  if (!scenario || typeof scenario.move !== 'string' || !scenario.move.trim() || !Array.isArray(scenario.actors) || scenario.actors.length < 2 || scenario.actors.length > 10 || !Array.isArray(scenario.rounds) || !Number.isInteger(scenario.totalRounds) || scenario.totalRounds < 2 || scenario.totalRounds > 4) {
    throw new ModelError('Scenario is incomplete or outside the supported limits (2-10 actors, 2-4 rounds).', 400);
  }
  if (scenario.move.length > 200 || String(scenario.context || '').length > 5000 || String(scenario.objective || '').length > 1000) throw new ModelError('Scenario text exceeds the supported length.', 400);
  if (scenario.actors.some(actor => !actor || typeof actor.name !== 'string' || !actor.name.trim() || actor.name.length > 80 || !['external', 'internal'].includes(actor.side) || String(actor.interest || '').length > 500)) throw new ModelError('Each actor needs a valid name, side, and concise interest.', 400);
  if (scenario.rounds.length > scenario.totalRounds || scenario.rounds.some(round => !round || !Array.isArray(round.reactions) || (round.round > 1 && !round.responseId))) throw new ModelError('Saved round history is invalid or incomplete.', 400);
}
function compactScenario(scenario) {
  return {
    move: scenario.move, context: scenario.context || '', objective: scenario.objective || '', horizon: scenario.horizon || '', totalRounds: scenario.totalRounds,
    actors: scenario.actors.map(({ id, name, side, category, interest }) => ({ id, name, side, category, interest }))
  };
}

export { createEngine, ModelError, validateScenario, DIMENSIONS };
