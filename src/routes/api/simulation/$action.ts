import { createFileRoute } from "@tanstack/react-router";
import { ModelError, validateScenario } from "@/lib/ai-engine.server";
import { runMaritime } from "@/lib/maritime.server";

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
          validateScenario(body.scenario);
          const token = process.env['MARITIME_TOKEN'];
          if (!token) throw new ModelError('Maritime connection is not configured.', 503);
          let result;
          try { result = await runMaritime({ ...body, action }, token); }
          catch (error) { throw new ModelError(error instanceof Error ? error.message : 'Maritime request failed.', 502); }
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
