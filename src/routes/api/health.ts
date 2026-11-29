import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          { ok: true, modelConfigured: Boolean(process.env['MARITIME_TOKEN']), model: "openai/gpt-4.1", provider: "Maritime / OpenRouter" },
          { headers: { "Cache-Control": "no-store" } },
        ),
    },
  },
});
