import { createFileRoute } from "@tanstack/react-router";
import { createEngine, ModelError } from "@/lib/ai-engine.server";

const MAX_BODY_BYTES = 1_000_000;

function json(status: number, value: unknown) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export const Route = createFileRoute("/api/simulation/$action")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const action = params.action;
        if (!["round", "compare", "brief"].includes(action)) {
          return json(404, { ok: false, error: { message: "Not found." } });
        }
        try {
          const text = await request.text();
          if (text.length > MAX_BODY_BYTES) throw new ModelError("Request is too large.", 413);
          let body: { scenario?: unknown; roundIndex?: unknown };
          try {
            body = JSON.parse(text);
          } catch {
            throw new ModelError("Request body must be valid JSON.", 400);
          }
          if (!body || !body.scenario) throw new ModelError("Request must include a scenario.", 400);
          const engine = createEngine();
          const result =
            action === "round"
              ? await engine.generateRound(body.scenario, body.roundIndex)
              : action === "compare"
                ? await engine.compare(body.scenario)
                : await engine.brief(body.scenario);
          return json(200, { ok: true, result });
        } catch (error) {
          const known = error instanceof ModelError;
          if (!known) console.error(`[simulation] ${action}:`, error);
          return json(known ? (error as unknown as { status: number }).status : 500, {
            ok: false,
            error: {
              message: known
                ? (error as Error).message
                : "The simulation request failed unexpectedly.",
            },
          });
        }
      },
    },
  },
});
