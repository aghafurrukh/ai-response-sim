import { validateScenario } from '../src/lib/simulation-core.mjs';

// A JSON-over-chat bridge keeps the container private and survives the chat deadline.
export class DashboardJobs {
  constructor({ store, engine, maxJobs = 4 }) {
    this.store = store; this.engine = engine; this.maxJobs = maxJobs; this.tasks = new Map();
  }
  async chat(body) {
    const key = this.store.key('dashboard', body.conversation_id);
    const reply = value => ({ response: JSON.stringify(value) });
    return this.store.locked(key, async () => {
      const command = JSON.parse(body.message.slice('atenos-dashboard:'.length));
      let job = await this.store.read(key);
      if (command.op === 'chunk') {
        if (job?.state && job.state !== 'uploading') return reply({ state: job.state });
        if (!Number.isInteger(command.index) || command.index < 0 || command.index > 333 || typeof command.text !== 'string' || command.text.length > 3000) throw new Error('Invalid upload chunk.');
        job ||= { state: 'uploading', chunks: [] };
        if (command.index > job.chunks.length) throw new Error('Upload chunks in sequence.');
        if (command.index < job.chunks.length && job.chunks[command.index] !== command.text) throw new Error('Uploaded chunks cannot be changed.');
        job.chunks[command.index] = command.text;
        await this.store.write(key, job);
        return reply({ state: 'uploading' });
      }
      if (command.op === 'status') {
        if (!job) return reply({ state: 'missing' });
        if (job.state === 'running' && !this.tasks.has(key)) {
          job = { state: 'failed', error: 'Maritime job was interrupted. Check OpenRouter usage before explicitly retrying.' };
          await this.store.write(key, job);
        }
        return reply({ state: job.state, result: job.result, error: job.error });
      }
      if (command.op !== 'start' || !job) throw new Error('Upload a scenario before starting.');
      if (job.state !== 'uploading') return reply({ state: job.state, result: job.result, error: job.error });
      if (this.tasks.size >= this.maxJobs) return reply({ state: 'busy', error: 'Maritime is busy. Retry after current jobs finish.' });
      if (job.chunks.some(x => typeof x !== 'string') || job.chunks.join('').length > 1000000) throw new Error('Incomplete or oversized scenario.');
      const payload = JSON.parse(job.chunks.join(''));
      if (!['round', 'compare', 'brief'].includes(payload.action)) throw new Error('Invalid dashboard action.');
      validateScenario(payload.scenario);
      await this.store.write(key, { state: 'running' });
      const task = Promise.resolve().then(async () => {
        try {
          const result = payload.action === 'round'
            ? await this.engine.generateRound(payload.scenario, payload.roundIndex)
            : await this.engine[payload.action](payload.scenario);
          await this.store.locked(key, () => this.store.write(key, { state: 'complete', result }));
        } catch (error) {
          await this.store.locked(key, () => this.store.write(key, { state: 'failed', error: error.name === 'ModelError' ? error.message : 'Maritime generation failed. Check usage before retrying.' }));
        }
      }).finally(() => this.tasks.delete(key));
      this.tasks.set(key, task);
      return reply({ state: 'running' });
    });
  }
  async drain() { await Promise.all([...this.tasks.values()]); }
}