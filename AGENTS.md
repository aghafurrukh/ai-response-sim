<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Atenos migration
- The UI is the original vanilla app: markup in src/legacy/markup.ts, scripts in public/legacy/*.js, CSS in src/legacy/*.css; index.tsx injects markup and loads the scripts. Why: verbatim port keeps behaviour identical; edit those files rather than rewriting in React unless asked.
- Dashboard AI calls go through src/lib/maritime.server.ts to authenticated Maritime chat jobs; provider-independent logic lives in src/lib/simulation-core.mjs with injectable completion. Why: preserve dashboard responses while billing inference to the container's OpenRouter key, with no Gateway fallback.
- Rehearsal state stays in browser localStorage, as in the source (no accounts). Why: source app was stateless by design.

## Maritime agent
- Keep the standalone Node HTTP adapter under agent/ outside the TanStack import graph; the root Dockerfile packages only the adapter and shared engine. Why: Maritime has a full Node runtime while Lovable uses Workers.
- Maritime uses OpenRouter server-side credentials and atomic per-conversation files under /data; dashboard browser storage remains separate. Why: durable agent sessions must not change the original dashboard's stateless design.
- Acknowledge chat jobs before model generation, checkpoint results, and require explicit retries after errors or interrupted jobs. Why: the Maritime chat deadline is shorter than multi-actor inference and uncertain calls must not be replayed silently.
- Keep the agent's /chat private behind Maritime's authenticated front door, not a public web-agent URL; never persist or prompt transient context. Why: conversation identifiers alone are not authentication.
- Dashboard jobs use chunked JSON-over-chat messages and separate atomic job files; return structured results inside response and never replay failed jobs automatically. Why: Maritime's chat contract has a short deadline and returns a text response.

## Case scenarios
- Keep the fictional case pack in src/lib/vireon.json and pure case helpers in src/lib/vireon-case.mjs, shared by the dashboard and agent; include both in the agent container. Why: one sourced snapshot avoids divergent facts and preserves Worker-compatible logic.
- Keep case observation provenance, periods and plan/estimate labels distinct from hypothetical round outcomes; evaluate revisit thresholds independently of assumption status. Why: historical readings and mock series can disagree and a weakened assumption can already trigger review.

## Counterfactual branches
- src/lib/counterfactual.mjs builds three deep-cloned branches (commit/pilot/learn) from identical starting evidence and runs each through the existing round generator (offline or /api/simulation/round) with its response fixed from round 1 via scenario.branch. Why: genuine independent simulations, not three descriptions from one history; no per-branch financial numbers without case data.
