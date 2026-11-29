import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createOpenRouterComplete } from './openrouter.mjs';
import { SessionStore } from './store.mjs';
import { Facilitator } from './facilitator.mjs';
import { DashboardJobs } from './dashboard.mjs';

export function createAgentServer(facilitator, dashboard) {
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'no-store');
    const send = (status, body) => { response.writeHead(status); response.end(JSON.stringify(body)); };
    if (request.method === 'GET' && request.url === '/health') return send(200, { ok: true });
    if (request.method !== 'POST' || request.url !== '/chat') return send(404, { error: 'Not found' });
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 32768) return send(413, { error: 'Request too large' });
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { error: 'Invalid JSON' }); }
      if (!body || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 10000 || typeof body.conversation_id !== 'string' || !body.conversation_id.trim() || body.conversation_id.length > 200 || typeof body.source !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(body.source)) return send(400, { error: 'Provide message (1–10,000 characters), conversation_id (1–200 characters), and source.' });
      // Forward only contract data. Transient context/tokens never reach storage or prompts.
      const handler = body.message.startsWith('atenos-dashboard:') && dashboard ? dashboard : facilitator;
      const result = await handler.chat({ message: body.message, conversation_id: body.conversation_id, source: body.source });
      return send(200, result);
    } catch (error) {
      return send(error.name === 'ModelError' ? error.status : 400, { response: error.name === 'ModelError' || error.message.startsWith('Keep ') || error.message.startsWith('Choose ') || error.message.startsWith('Each ') || error.message.startsWith('Actors ') || error.message.startsWith('Context ') || error.message.startsWith('Objective ') ? error.message : 'Could not process this message; your saved rehearsal is unchanged.' });
    }
  });
  server.requestTimeout = 25000;
  server.headersTimeout = 10000;
  return server;
}

export async function startAgent(env = process.env) {
  const port = Number(env['PORT'] || 18789);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.');
  const model = env['OPENROUTER_MODEL'] || 'openai/gpt-4.1';
  const store = new SessionStore(env['AGENT_DATA_DIR'] || '/data/atenos');
  const complete = createOpenRouterComplete({ apiKey: env['OPENROUTER_API_KEY'], model });
  const facilitator = new Facilitator({ store, complete, model });
  const dashboard = new DashboardJobs({ store, engine: facilitator.engine });
  const server = createAgentServer(facilitator, dashboard);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '0.0.0.0', resolve); });
  console.log(`[agent] Listening on port ${port}`);
  const stop = () => { server.close(() => { void Promise.all([facilitator.drain(), dashboard.drain()]).then(() => process.exit(0)); }); };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  return { server, facilitator };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startAgent().catch(() => { console.error('[agent] Startup failed. Check OPENROUTER_API_KEY, PORT and /data permissions.'); process.exitCode = 1; });
}
