type Job = { state: string; result?: unknown; error?: string };
export const MARITIME_AGENT_ID = process.env.MARITIME_AGENT_ID || 'c88df784-0cc6-4f6b-a94b-6a4ab5423241';


export async function maritimeCommand(token: string, conversationId: string, command: unknown, fetchImpl = fetch): Promise<Job> {
  const response = await fetchImpl(`https://api.maritime.sh/api/agents/${MARITIME_AGENT_ID}/chat`, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(35000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `atenos-dashboard:${JSON.stringify(command)}`, conversation_id: conversationId, source: 'dashboard' }),
  });
  if (!response.ok) throw new Error(`Maritime returned HTTP ${response.status}. Check the agent status before retrying.`);
  const data = await response.json() as { response?: string };
  if (typeof data.response !== 'string') throw new Error('Maritime returned an unreadable response.');
  try {
    const job = JSON.parse(data.response) as Job;
    if (!job || typeof job.state !== 'string') throw new Error();
    return job;
  } catch { throw new Error('Maritime dashboard connection is unavailable. Check the deployed adapter.'); }
}

export async function runMaritime(payload: unknown, token: string, fetchImpl = fetch): Promise<unknown> {
  const id = `dashboard-${crypto.randomUUID()}`;
  const text = JSON.stringify(payload);
  for (let index = 0; index * 3000 < text.length; index++) {
    await maritimeCommand(token, id, { op: 'chunk', index, text: text.slice(index * 3000, (index + 1) * 3000) }, fetchImpl);
  }
  let job = await maritimeCommand(token, id, { op: 'start' }, fetchImpl);
  const deadline = Date.now() + 240000;
  while (job.state === 'running' && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    job = await maritimeCommand(token, id, { op: 'status' }, fetchImpl);
  }
  if (job.state !== 'complete') throw new Error(job.error || 'Maritime has not completed this step. Check OpenRouter usage before retrying.');
  return job.result;
}
