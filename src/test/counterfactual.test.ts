import { test, expect } from 'vitest';
import { createRequire } from 'node:module';
import { createCaseScenario, generateCaseRound } from '../lib/vireon-case.mjs';
import { createBranches, runBranch, compareBranches, renderComparison, assertFair } from '../lib/counterfactual.mjs';
const require = createRequire(import.meta.url);
const loaded = require('../../public/legacy/simulation.js');
const M = loaded?.createScenario ? loaded : (globalThis as any).AtenosSimulation;

async function vireonBranches() {
  const base = createCaseScenario();
  const branches = createBranches(base);
  await Promise.all(branches.map(b => runBranch(b, generateCaseRound)));
  return { base, branches };
}

test('creates three independent branches with distinct ids and responses', async () => {
  const { branches } = await vireonBranches();
  expect(branches).toHaveLength(3);
  expect(new Set(branches.map(b => b.id)).size).toBe(3);
  expect(branches.map(b => b.response.title)).toEqual(['Commit €6M to Southeast Asia', 'Gate the Southeast Asia rollout', 'Revisit the US alternative']);
  branches.forEach(b => expect(b.status).toBe('complete'));
});
test('starting evidence, actors, horizon and rounds are identical across branches', async () => {
  const { branches } = await vireonBranches();
  expect(assertFair(branches)).toBe(true);
  expect(branches[1].startingEvidence).toEqual(branches[0].startingEvidence);
  const brno = branches[0].startingEvidence.observations.find((o: any) => o.id === 'brno-assembly-hours');
  expect(brno.value).toBe(376);
  expect(branches[0].startingEvidence.distinctions.join(' ')).toMatch(/separator tariff.*separate.*dosing pumps/i);
});
test('each branch has its own round history conditioned on its response', async () => {
  const { branches } = await vireonBranches();
  branches.forEach(b => {
    expect(b.rounds).toHaveLength(3);
    b.rounds.forEach((r: any) => expect(r.responseId).toBe(b.responseId));
  });
  const firstReactions = branches.map(b => b.rounds[0].reactions[0].reaction);
  expect(new Set(firstReactions).size).toBe(3);
  expect(new Set(branches.map(b => b.worldState.deliveryReadiness + b.worldState.competitivePressure)).size).toBeGreaterThan(1);
});
test('branches do not share or mutate state', async () => {
  const base = createCaseScenario();
  const snapshot = JSON.stringify(base);
  const branches = createBranches(base);
  expect(branches[0].scenario.actors).not.toBe(branches[1].scenario.actors);
  expect(branches[0].startingEvidence).not.toBe(branches[1].startingEvidence);
  await runBranch(branches[0], generateCaseRound);
  expect(branches[1].rounds).toHaveLength(0);
  branches[0].scenario.actors[0].name = 'Mutated';
  expect(branches[1].scenario.actors[0].name).not.toBe('Mutated');
  expect(JSON.stringify(base)).toBe(snapshot);
});
test('generic offline scenario also produces divergent branches', async () => {
  const branches = createBranches(M.createScenario());
  await Promise.all(branches.map(b => runBranch(b, M.generateRound)));
  expect(new Set(branches.map(b => b.rounds[0].reactions[0].reaction)).size).toBe(3);
});
test('a failing branch is isolated from the others', async () => {
  const branches = createBranches(createCaseScenario());
  await Promise.all(branches.map(b => runBranch(b, b.path === 'B' ? () => { throw new Error('model down'); } : generateCaseRound)));
  expect(branches.map(b => b.status)).toEqual(['complete', 'error', 'complete']);
});
test('renders all three branch comparisons labelled hypothetical, without invented financials', async () => {
  const { branches } = await vireonBranches();
  const c = compareBranches(branches);
  const html = renderComparison(c);
  branches.forEach(b => expect(html).toContain(`data-branch="${b.id}"`));
  expect(html.match(/HYPOTHETICAL SIMULATION/g)).toHaveLength(3);
  expect(html).toContain('not an observed fact or forecast');
  expect(c.stakeholders.some((s: any) => s.differs)).toBe(true);
  expect(c.gates).toHaveLength(7);
  expect(c.missingEvidence.join(' ')).toMatch(/No financial outcome/);
});
