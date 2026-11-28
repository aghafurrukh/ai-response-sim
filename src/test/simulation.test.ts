// @ts-nocheck -- ported from the original node:test suite.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const loaded = createRequire(import.meta.url)('../../public/legacy/simulation.js');
const Simulation = loaded?.createScenario ? loaded : globalThis.AtenosSimulation ?? window.AtenosSimulation;

function sample() {
  const scenario = Simulation.createScenario({ totalRounds: 3, actors: Simulation.DEFAULT_ACTORS });
  scenario.rounds.push(Simulation.generateRound(scenario, 0));
  return scenario;
}

test('creates a valid, configurable scenario with transparent assumptions', () => {
  const scenario = Simulation.createScenario({ move: 'Change pricing', totalRounds: 9 });
  assert.equal(scenario.move, 'Change pricing');
  assert.equal(scenario.totalRounds, 4);
  assert.ok(scenario.assumptions.some(item => item.includes('synthetic')));
  assert.equal(Simulation.validateScenario(scenario), true);
});

test('generates actor-specific reactions for both external and internal actors', () => {
  const scenario = sample();
  const round = scenario.rounds[0];
  assert.ok(round.reactions.length >= 2);
  assert.ok(round.reactions.some(reaction => reaction.side === 'external'));
  assert.ok(round.reactions.some(reaction => reaction.side === 'internal'));
  assert.ok(round.reactions.every(reaction => reaction.actorName && reaction.rationale && reaction.uncertainty));
});

test('requires a response, carries it into later rounds, and creates a causal chain', () => {
  const scenario = sample();
  assert.throws(() => Simulation.advance(scenario), /Select a company response/);
  Simulation.selectResponse(scenario.rounds[0], 'pilot');
  const second = Simulation.advance(scenario);
  assert.equal(second.round, 2);
  assert.ok(second.reactions.some(reaction => reaction.reaction.includes('pilot')));
  assert.ok(second.chain.length >= 2);
  assert.ok(second.worldState.deliveryReadiness);
});

test('supports several rounds and marks the scenario complete', () => {
  const scenario = sample();
  for (let i = 0; i < scenario.totalRounds; i += 1) {
    const round = scenario.rounds[scenario.rounds.length - 1];
    Simulation.selectResponse(round, i === 0 ? 'pilot' : i === 1 ? 'learn' : 'commit');
    Simulation.advance(scenario);
  }
  assert.equal(scenario.rounds.length, 3);
  assert.equal(scenario.status, 'complete');
  assert.equal(scenario.rounds[2].responseTitle, 'Commit to the full move');
});

test('compares at least three qualitative paths without numeric forecasts', () => {
  const scenario = sample();
  for (const round of scenario.rounds) Simulation.selectResponse(round, 'pilot');
  const rows = ['Objective', 'Financial pressure', 'Key uncertainty'];
  for (const row of rows) {
    const values = ['A', 'B', 'C'].map(path => Simulation.qualitativeFor(path, row, scenario.rounds));
    assert.equal(new Set(values).size, 3);
    assert.ok(values.every(value => typeof value === 'string' && value.length > 5));
  }
});

test('builds a decision brief with plans, risks, contingencies and monitoring signals', () => {
  const scenario = sample();
  Simulation.selectResponse(scenario.rounds[0], 'pilot');
  const brief = Simulation.buildBrief(scenario);
  for (const field of ['selectedResponses', 'risks', 'opportunities', 'contingencies', 'decisionPoints', 'signals', 'assumptions']) {
    assert.ok(Array.isArray(brief[field]) && brief[field].length > 0, `${field} should be present`);
  }
  assert.match(brief.caveat, /synthetic/i);
});
