import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          { ok: true, modelConfigured: true, model: "openai/gpt-6-astra" },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
