import { expect, test, vi } from 'vitest';
import { maritimeCommand, runMaritime, MARITIME_AGENT_ID } from '../lib/maritime.server';

test('dashboard forwards to the fixed private Maritime agent, not a model gateway', async () => {
  const calls: { url: string; body: { message: string; conversation_id: string } }[] = [];
  const fake = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { message: string; conversation_id: string };
    calls.push({ url: String(input), body });
    return Response.json({ response: JSON.stringify({ state: 'complete', result: { round: 1 } }) });
  }) as typeof fetch;
  expect(await runMaritime({ action: 'round', scenario: { move: 'Vireon' } }, 'test-only-token', fake)).toEqual({ round: 1 });
  expect(calls.length).toBe(2);
  expect(calls.every(c => c.url === `https://api.maritime.sh/api/agents/${MARITIME_AGENT_ID}/chat`)).toBe(true);
  expect(calls[0]?.body.conversation_id).toBe(calls[1]?.body.conversation_id);
});
test('a Maritime failure is surfaced, with no paid fallback or automatic replay', async () => {
  const fake = vi.fn(async () => new Response('', { status: 402 })) as typeof fetch;
  await expect(maritimeCommand('test-only-token', 'test-job', { op: 'status' }, fake)).rejects.toThrow('Maritime returned HTTP 402');
  expect(fake).toHaveBeenCalledTimes(1);
});