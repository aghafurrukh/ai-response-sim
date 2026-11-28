import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SessionStore } from '../store.mjs';
import { Facilitator } from '../facilitator.mjs';
import { createAgentServer } from '../server.mjs';
import { createOpenRouterComplete } from '../openrouter.mjs';
import { outputSchema } from '../output-schema.mjs';

function fakeComplete(calls = []) {
  return async (system, input) => {
    calls.push(input);
    if (input.actor) return { reaction: `${input.actor.name} requests evidence.`, rationale: 'This reflects its stated interests.', uncertainty: 'medium', alternativeReaction: 'It may wait instead.', impacts: [{ area: 'Capacity', direction: 'pressure', why: 'Additional work.' }] };
    if (system.includes('comparing strategic alternatives')) return { rows: input.dimensions.map(dimension => ({ dimension, proceed: 'Greater exposure.', pilot: 'Bounded learning.', wait: 'Preserve options.' })), question: 'What evidence would justify scaling?', rationale: 'Use a learning gate.' };
    if (system.includes('decision brief')) return { summary: 'Stage a pilot before committing.', risks: ['Weak demand.', 'Limited capacity.'], opportunities: ['Learn before investing.'], contingencies: ['Narrow scope if demand falls.', 'Pause if capacity is inadequate.'], decisionPoints: ['Review demand before scale.', 'Confirm delivery owners.'], signals: ['Review buyer interest weekly.', 'Check rival activity weekly.', 'Check capacity at each gate.'] };
    return { title: 'Responses compound', worldUpdate: 'Buyer requests put pressure on operations.', worldState: { customerConfidence: 'Needs evidence', competitivePressure: 'Increasing', deliveryReadiness: 'Under pressure', regulatoryClarity: 'Unverified' }, chain: [{ actor: 'Customers', event: 'Request proof.' }, { actor: 'Operations', event: 'Capacity is tested.' }], risks: ['Demand is untested.', 'Capacity is limited.'], opportunities: ['Pilot can test demand.'], responseOptions: [{ id: 'pilot', title: 'Guarded pilot', description: 'Test a small cohort.' }, { id: 'commit', title: 'Full commitment', description: 'Launch fully.' }, { id: 'learn', title: 'Pause and learn', description: 'Gather evidence.' }] };
  };
}
async function fixture(t, complete = fakeComplete()) {
  const directory = await mkdtemp(join(tmpdir(), 'atenos-agent-test-'));
  const store = new SessionStore(directory);
  const facilitator = new Facilitator({ store, complete, model: 'test/model' });
  t.after(async () => { await facilitator.drain(); await rm(directory, { recursive: true, force: true }); });
  const chat = message => facilitator.chat({ message, conversation_id: 'leadership-team', source: 'cli' });
  return { directory, store, facilitator, chat };
}

test('defaults to a three-round rehearsal with internal and external actors', async t => {
  const f = await fixture(t);
  await f.chat('Enter a new market');
  const s = await f.store.read(f.store.key('cli', 'leadership-team'));
  assert.equal(s.scenario.totalRounds, 3);
  assert.equal(s.scenario.actors.some(a => a.side === 'internal'), true);
  assert.equal(s.scenario.actors.some(a => a.side === 'external'), true);
});

test('Vireon command loads sourced facts and completes a persistent case rehearsal', async t => {
  const calls = [];
  const f = await fixture(t, fakeComplete(calls));
  await f.chat('vireon');
  await f.chat('rounds: 2');
  await f.chat('start');
  await f.facilitator.drain();
  await f.chat('pilot');
  await f.facilitator.drain();
  await f.chat('commit');
  await f.facilitator.drain();
  const s = await f.store.read(f.store.key('cli', 'leadership-team'));
  assert.equal(s.stage, 'complete');
  assert.equal(s.scenario.caseId, 'vireon');
  assert.equal(s.scenario.actors.length, 8);
  assert.equal(s.scenario.aiBrief.signals.length, 7);
  assert.ok(calls.every(call => call.scenario.caseEvidence.asOf === '2026-11-23'));
  assert.match((await f.chat('brief')).response, /Commit to SEA/);
  const restart = new Facilitator({ store: new SessionStore(f.directory), complete: fakeComplete(), model: 'test/model' });
  assert.match((await restart.chat({ message: 'status', source: 'cli', conversation_id: 'leadership-team' })).response, /376/);
});

test('HTTP flow persists a two-round rehearsal, custom response, seven comparison dimensions and full brief', async t => {
  const calls = [];
  const f = await fixture(t, fakeComplete(calls));
  const server = createAgentServer(f.facilitator);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const send = async message => {
    const res = await fetch(`${base}/chat`, { method: 'POST', body: JSON.stringify({ message, source: 'cli', conversation_id: 'leadership-team', context: { user_id: 'private-user', token: 'transient-test-token' } }) });
    assert.equal(res.status, 200);
    return res.json();
  };
  assert.equal((await fetch(`${base}/health`)).status, 200);
  await send('Cut prices by 10%');
  await send('context: Fictional supplier; margins are under pressure.');
  await send('rounds: 2');
  const ack = await send('start');
  assert.ok(ack.job_id);
  await f.facilitator.drain();
  assert.match((await send('status')).response, /Round 1/);
  await send('respond: Hold prices for existing customers and pilot new-account discounts.');
  await f.facilitator.drain();
  assert.match((await send('status')).response, /Round 2/);
  const secondCall = calls.find(c => c.roundIndex === 1 && c.actor);
  assert.match(secondCall.priorRounds[0].responseNote, /existing customers/);
  await send('wait');
  await f.facilitator.drain();
  const state = await f.store.read(f.store.key('cli', 'leadership-team'));
  assert.equal(state.stage, 'complete');
  assert.equal(state.scenario.rounds.length, 2);
  assert.equal(state.scenario.comparison.rows.length, 7);
  assert.equal(state.scenario.aiBrief.contingencies.length, 2);
  assert.equal(state.scenario.aiBrief.decisionPoints.length, 2);
  assert.equal(state.scenario.aiBrief.signals.length, 3);
  const restart = new Facilitator({ store: new SessionStore(f.directory), complete: fakeComplete(), model: 'test/model' });
  assert.match((await restart.chat({ message: 'brief', source: 'cli', conversation_id: 'leadership-team' })).response, /Hold prices for existing customers/);
  const files = await readdir(f.directory);
  const persisted = await readFile(join(f.directory, files[0]), 'utf8');
  assert.equal(persisted.includes('transient-test-token'), false);
  assert.equal(persisted.includes('private-user'), false);
  assert.equal(JSON.stringify(calls).includes('transient-test-token'), false);
});

test('acknowledges slow work immediately and serializes concurrent decisions', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const fake = fakeComplete();
  const f = await fixture(t, async (...args) => { await gate; return fake(...args); });
  await f.chat('Enter a market');
  const first = await f.chat('start');
  const second = await f.chat('start');
  assert.equal(first.job_id, second.job_id);
  assert.equal(f.facilitator.running.size, 1);
  release();
  await f.facilitator.drain();
  const state = await f.store.read(f.store.key('cli', 'leadership-team'));
  assert.equal(state.scenario.rounds.length, 1);
});

test('failed jobs require an explicit retry and retain setup', async t => {
  let count = 0;
  const fake = fakeComplete();
  const f = await fixture(t, async (...args) => { count++; if (count <= 7) throw new Error('test failure'); return fake(...args); });
  await f.chat('Enter a market');
  await f.chat('start');
  await f.facilitator.drain();
  const before = count;
  await f.chat('status');
  assert.equal(count, before);
  await f.chat('retry');
  await f.facilitator.drain();
  assert.match((await f.chat('status')).response, /Round 1/);
});

test('interrupted persisted jobs are not replayed after process restart', async t => {
  const f = await fixture(t);
  await f.chat('Change prices');
  const key = f.store.key('cli', 'leadership-team');
  const state = await f.store.read(key);
  state.job = { id: 'interrupted', action: 'round', state: 'running' };
  await f.store.write(key, state);
  const response = await f.chat('status');
  assert.match(response.response, /interrupted/);
  assert.equal(f.facilitator.running.size, 0);
});

test('source-scoped conversation IDs cannot cross-read stored histories', async t => {
  const f = await fixture(t);
  await f.chat('Change prices');
  const other = await f.facilitator.chat({ message: 'status', conversation_id: 'leadership-team', source: 'telegram' });
  assert.match(other.response, /What strategic move/);
  assert.notEqual(f.store.key('cli', 'leadership-team'), f.store.key('telegram', 'leadership-team'));
});

test('invalid HTTP payloads cannot mutate rehearsals', async t => {
  const f = await fixture(t);
  const server = createAgentServer(f.facilitator);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const res = await fetch(`http://127.0.0.1:${address.port}/chat`, { method: 'POST', body: JSON.stringify({ message: 'start' }) });
  assert.equal(res.status, 400);
  assert.equal(await f.store.read(f.store.key('cli', 'leadership-team')), null);
});

test('OpenRouter requests use the configured model, key and JSON format without forwarding secrets', async () => {
  let payload;
  const complete = createOpenRouterComplete({ apiKey: 'provider-test-credential', model: 'openai/gpt-4.1', fetchImpl: async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer provider-test-credential');
    payload = JSON.parse(options.body);
    return Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
  } });
  assert.deepEqual(await complete('Return JSON.', { move: 'Test market entry' }, 'test'), { ok: true });
  assert.equal(payload.model, 'openai/gpt-4.1');
  assert.equal(payload.response_format.type, 'json_object');
  assert.equal(JSON.stringify(payload).includes('provider-test-credential'), false);
});

test('OpenRouter credit errors are surfaced safely without automatic retries', async () => {
  let calls = 0;
  const complete = createOpenRouterComplete({ apiKey: 'provider-test-credential', model: 'openai/gpt-4.1', fetchImpl: async () => { calls++; return new Response('secret provider details', { status: 402 }); } });
  await assert.rejects(complete('JSON', {}, 'test'), /credits are exhausted/);
  assert.equal(calls, 1);
});

test('OpenRouter uses strict output schemas for decision briefs and comparisons', async () => {
  let payload;
  const complete = createOpenRouterComplete({ apiKey: 'provider-test-credential', model: 'openai/gpt-4.1', fetchImpl: async (_url, options) => {
    payload = JSON.parse(options.body);
    return Response.json({ choices: [{ message: { content: '{"summary":"Bound exposure."}' } }] });
  } });
  await complete('Write a brief.', {}, 'decision brief');
  assert.equal(payload.response_format.type, 'json_schema');
  assert.equal(payload.response_format.json_schema.strict, true);
  assert.equal(payload.response_format.json_schema.schema.properties.summary.maxLength, 450);
  assert.equal(outputSchema('alternative comparison').properties.question.maxLength, 140);
  assert.deepEqual(payload.response_format.json_schema.schema.required, ['summary', 'risks', 'opportunities', 'contingencies', 'decisionPoints', 'signals']);
});
