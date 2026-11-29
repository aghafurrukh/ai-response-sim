import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DashboardJobs } from '../dashboard.mjs';
import { SessionStore } from '../store.mjs';
import { createCaseScenario } from '../../src/lib/vireon-case.mjs';

async function fixture(t, engine) {
  const dir = await mkdtemp(join(tmpdir(), 'atenos-dashboard-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const jobs = new DashboardJobs({ store: new SessionStore(dir), engine });
  const chat = async command => JSON.parse((await jobs.chat({ message: `atenos-dashboard:${JSON.stringify(command)}`, conversation_id: 'test', source: 'dashboard' })).response);
  return { jobs, chat };
}
test('dashboard returns structured round results without replaying a completed job', async t => {
  let calls = 0;
  const { jobs, chat } = await fixture(t, { generateRound: async (s, i) => { calls++; return { round: i + 1, title: s.move }; } });
  const text = JSON.stringify({ action: 'round', scenario: createCaseScenario(), roundIndex: 0 });
  for (let index = 0; index * 3000 < text.length; index++) await chat({ op: 'chunk', index, text: text.slice(index * 3000, (index + 1) * 3000) });
  assert.equal((await chat({ op: 'start' })).state, 'running');
  await jobs.drain();
  const output = await chat({ op: 'status' });
  assert.equal(output.state, 'complete');
  assert.equal(output.result.round, 1);
  await chat({ op: 'start' });
  assert.equal(calls, 1);
});
test('failed dashboard jobs do not silently regenerate paid requests', async t => {
  let calls = 0;
  const { jobs, chat } = await fixture(t, { brief: async () => { calls++; throw new Error('failure'); } });
  const text = JSON.stringify({ action: 'brief', scenario: createCaseScenario() });
  for (let index = 0; index * 3000 < text.length; index++) await chat({ op: 'chunk', index, text: text.slice(index * 3000, (index + 1) * 3000) });
  await chat({ op: 'start' }); await jobs.drain();
  assert.equal((await chat({ op: 'status' })).state, 'failed');
  assert.equal((await chat({ op: 'start' })).state, 'failed');
  assert.equal(calls, 1);
});
test('out-of-order upload cannot launch inference on incomplete evidence', async t => {
  const { chat } = await fixture(t, {});
  await assert.rejects(chat({ op: 'chunk', index: 1, text: '{}' }), /sequence/);
});
for (const action of ['compare', 'brief']) {
  test(`dashboard delivers ${action} results as structured JSON`, async t => {
    const { jobs, chat } = await fixture(t, { [action]: async () => ({ summary: action }) });
    const text = JSON.stringify({ action, scenario: createCaseScenario() });
    for (let index = 0; index * 3000 < text.length; index++) await chat({ op: 'chunk', index, text: text.slice(index * 3000, (index + 1) * 3000) });
    await chat({ op: 'start' }); await jobs.drain();
    assert.deepEqual((await chat({ op: 'status' })).result, { summary: action });
  });
}