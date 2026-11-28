// @ts-nocheck -- ported from the original node:test suite; model calls are mocked.
import { test } from "vitest";
import assert from "node:assert/strict";
import { createEngine, ModelError } from "../lib/ai-engine.server";
import { createCaseScenario } from '../lib/vireon-case.mjs';

const scenario = () => ({
  move: "Enter a regional market", context: "Fictional company, no market facts supplied.", objective: "Test demand safely.", horizon: "Next 12 months", totalRounds: 2,
  actors: [
    { id: "buyers", name: "Prospective buyers", side: "external", category: "Customers", interest: "Reduce switching risk." },
    { id: "ops", name: "Operations team", side: "internal", category: "Operations", interest: "Protect service quality." },
  ],
  assumptions: ["All reactions are hypotheses."], currentWorld: {}, rounds: [],
});

function fakeComplete() {
  const calls = [];
  const complete = async (system, input) => {
    calls.push({ system, input });
    if (input.actor) return { reaction: `${input.actor.name} asks for proof.`, rationale: `This follows its interest: ${input.actor.interest}`, uncertainty: "medium", alternativeReaction: "It may defer.", impacts: [{ area: "Customer confidence", direction: "uncertain", why: "Evidence missing." }] };
    if (system.includes("comparing strategic alternatives")) return { rows: input.dimensions.map((dimension) => ({ dimension, proceed: `P ${dimension}`, pilot: `Pi ${dimension}`, wait: `W ${dimension}` })), question: "What evidence should unlock scale?", rationale: "A pilot can test this." };
    if (system.includes("decision brief")) return { summary: "Stage learning before committing.", risks: ["Demand may be weak.", "Capacity may be constrained."], opportunities: ["A pilot can surface needs."], contingencies: ["Narrow scope.", "Delay expansion."], decisionPoints: ["Review at gate.", "Confirm owners."], signals: ["Track interest.", "Review competitors.", "Check readiness."] };
    return { title: "Opening responses", worldUpdate: "Test demand and capacity before scaling.", worldState: { customerConfidence: "Untested", competitivePressure: "Rivals may respond", deliveryReadiness: "Needs validation", regulatoryClarity: "Unverified" }, chain: [{ actor: "Buyers", event: "Request proof." }, { actor: "Operations", event: "Check capacity." }], risks: ["Demand may be weak.", "Capacity unvalidated."], opportunities: ["A pilot reveals needs."], responseOptions: [{ id: "pilot", title: "Pilot", description: "Small group." }, { id: "commit", title: "Commit", description: "Full launch." }, { id: "learn", title: "Learn", description: "Resolve unknowns." }] };
  };
  return { calls, complete };
}

test("one call per actor, then a synthesis call", async () => {
  const fake = fakeComplete();
  const result = await createEngine({ complete: fake.complete }).generateRound(scenario(), 0);
  assert.equal(fake.calls.length, 3);
  assert.equal(result.reactions.length, 2);
  assert.equal(result.worldState.deliveryReadiness, "Needs validation");
  assert.deepEqual(result.responseOptions.map((o) => o.id), ["pilot", "commit", "learn"]);
});

test("later rounds carry the chosen company response", async () => {
  const fake = fakeComplete();
  const input = scenario();
  input.rounds.push({ round: 1, reactions: [], responseId: "pilot", worldState: {} });
  await createEngine({ complete: fake.complete }).generateRound(input, 1);
  assert.equal(fake.calls[0].input.priorRounds[0].responseId, "pilot");
});

test("a next round requires a chosen response", async () => {
  const input = scenario();
  input.rounds.push({ round: 1, reactions: [], responseId: null, worldState: {} });
  await assert.rejects(createEngine({ complete: fakeComplete().complete }).generateRound(input, 1), (e) => e instanceof ModelError && e.status === 400);
});

test("compare and brief", async () => {
  const engine = createEngine({ complete: fakeComplete().complete });
  const input = scenario();
  input.rounds.push({ round: 1, reactions: [], responseId: "pilot", worldState: {} }, { round: 2, reactions: [], responseId: "learn", worldState: {} });
  assert.equal((await engine.compare(input)).rows.length, 7);
  assert.equal((await engine.brief(input)).signals.length, 3);
});

test("rejects invalid model output", async () => {
  const engine = createEngine({ complete: async () => ({ reaction: "x", uncertainty: "certain" }) });
  await assert.rejects(engine.generateRound(scenario(), 0), /invalid uncertainty/);
});

test('Vireon evidence reaches every actor, synthesis, comparison and brief', async () => {
  const fake = fakeComplete();
  const engine = createEngine({ complete: fake.complete });
  const input = createCaseScenario();
  input.rounds.push(await engine.generateRound(input, 0));
  assert.deepEqual(input.rounds[0].responseOptions.map(option => option.title), ['Commit €6M to Southeast Asia', 'Gate the Southeast Asia rollout', 'Revisit the US alternative']);
  input.rounds[0].responseId = 'pilot';
  input.rounds.push(await engine.generateRound(input, 1));
  input.rounds[1].responseId = 'commit';
  await engine.compare(input);
  const result = await engine.brief(input);
  assert.ok(fake.calls.every(call => call.input.scenario.caseEvidence.asOf === '2026-11-23'));
  assert.ok(fake.calls.every(call => call.input.scenario.caseEvidence.facts.us_separator_orders_open.length === 11));
  assert.equal(fake.calls.find(call => call.input.alternatives).input.alternatives.proceed, 'Commit to SEA');
  assert.equal(result.signals.length, 7);
});
