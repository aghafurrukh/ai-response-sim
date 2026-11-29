# Atenos Maritime agent

The dashboard remains on Lovable with its original UI and browser-local rehearsals. Live rounds, comparisons and briefs now run on the private Maritime agent using OpenRouter. The dashboard server holds MARITIME_TOKEN; no credentials go to the browser. Chunked JSON-over-chat jobs return structured results without changing conversational agent sessions. There is no automatic Lovable AI fallback.

## Configuration

- `OPENROUTER_API_KEY`: required server-side secret. Never commit it.
- `OPENROUTER_MODEL`: OpenRouter model slug; defaults to `openai/gpt-4.1` (verified with a complete real rehearsal). Alternative models must support strict JSON-schema output.
- `PORT`: injected by Maritime. Do not override on Maritime. Local default: 18789.
- `AGENT_DATA_DIR`: defaults to `/data/atenos`; only override for local development.
- `MARITIME_TOKEN`: deployment credential, used only by the CLI, **never injected into the running agent**.

Keys saved in Lovable do not automatically appear in Maritime. Configure OpenRouter as a secret in the Maritime agent's **Env** tab before starting it. OpenRouter and Maritime usage are billed separately from Lovable; dashboard hosting remains on Lovable. Never bake keys into Docker images.

## Local use

Use your terminal's secure environment mechanism to supply `OPENROUTER_API_KEY`. Run:

```sh
AGENT_DATA_DIR=/tmp/atenos-local npm run agent:start
npm run agent:test
npm test
```

The server binds `0.0.0.0:$PORT`, offers side-effect-free `GET /health`, and accepts `POST /chat`:

```json
{"message":"Enter a new market","conversation_id":"strategy-workshop-1","source":"cli"}
```

`conversation_id` and `source` are required. Keep them stable across turns. Request `context` is intentionally ignored and is never saved or sent to a model.

## Rehearsal conversation

1. Send `vireon` (or `load vireon`) to load the fictional 23 November 2026 Vireon case, or send a concise strategic move (up to 200 characters).
2. Optionally send `context: ...`, `objective: ...`, `rounds: 2` (2–4 supported), or `actors: [...]` (2–10 profiles). An actor has `name`, `side` (`internal` / `external`), `category`, `interest`.
3. Review the provisional actor list and send `start`.
4. Generation is acknowledged immediately with a job ID. Send `status` to retrieve results. This meets Maritime's 30-second chat reply contract without assuming inference finishes in that time.
5. Send `pilot`, `commit`, `wait`, or `respond: ...` after each round.
6. After the final response, send `status` / `brief` to read the comparison and decision brief. It includes the plan rehearsed, risks, opportunities, contingencies, decision gates and signals.
7. Send `new` to replace the active rehearsal, or `help` for commands.

Jobs are capped at four simultaneous conversations. Atomic files under `/data/atenos` isolate conversation histories. Restarted/interrupted jobs and provider failures are never silently replayed: check OpenRouter usage before sending `retry`. Comparisons are checkpointed before generating the brief. This is a single-process adapter; do not share one data directory between multiple server replicas. Protect and back up `/data` because it contains confidential scenario information. A new rehearsal replaces the previous active conversation state.

## Deploy to Maritime

### GitHub repository

Connect/export this project to your GitHub repository. Its root `Dockerfile` packages **only the agent**; it does not replace the Lovable dashboard. Install the Maritime CLI, authenticate securely (`maritime login` or an injected `MARITIME_TOKEN`), and run:

```sh
maritime create atenos-strategy-agent --framework custom --repo https://github.com/YOUR_ORG/YOUR_REPO --idle 600 --json
```

Set `OPENROUTER_API_KEY` securely in the agent's Env tab, set `OPENROUTER_MODEL` if desired, then restart it. Do **not** enable Public Web: the chat endpoint must stay behind Maritime's authenticated chat front door. Conversation IDs are not authorization. Configure an agent per customer for mutually untrusted teams.

```sh
maritime status atenos-strategy-agent --json
maritime chat atenos-strategy-agent "Enter a new market" --json
maritime chat atenos-strategy-agent "start" --json
maritime chat atenos-strategy-agent "status" --json
```

For updates:

```sh
maritime deploy atenos-strategy-agent --source github --repo https://github.com/YOUR_ORG/YOUR_REPO --wait --json
```

### Archive upload (no GitHub required)

Create a source-only ZIP containing `Dockerfile`, `agent/*.mjs`, `src/lib/simulation-core.mjs`, `src/lib/vireon-case.mjs`, and `src/lib/vireon.json`, maintaining these paths. Exclude secrets, tests, `.git`, dependencies, other dashboard files, and saved sessions. Maritime's ZIP upload does not apply `.dockerignore`.

The documented API supports:

1. `POST https://api.maritime.sh/api/upload/zip` with a multipart `file`, authenticated using your deployment token.
2. `POST /api/agents` with `framework: "custom"`, `uploadS3Key` from the upload, `publicWeb: false`, `hasWebUi: false`, and secret `initialEnvVars` containing `OPENROUTER_API_KEY`. Do not include `MARITIME_TOKEN` in those variables.
3. For updates, upload a new ZIP and `POST /api/deploy` with `agentId`, `source: "zip"`, and `uploadS3Key`.

Maritime account eligibility and available balance are required before deployment. No hosted agent has been created if this check refuses deployment.

References: [custom contract](https://maritime.sh/docs/frameworks/custom), [CLI](https://maritime.sh/docs/cli), [OpenAPI](https://api.maritime.sh/openapi.json).
