// @ts-nocheck -- preserves the original engine API while sharing provider-independent logic.
import { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } from "@lovable.dev/ai-gateway";
import { createEngine as createCoreEngine, ModelError, validateScenario, DIMENSIONS, parseContent } from "./simulation-core.mjs";

function createEngine(config = {}) {
  async function completeViaGateway(system, input, label, maxTokens = 1200) {
    let response;
    try {
      response = await generateResponse({
        model: "openai/gpt-6-astra",
        max_output_tokens: Math.max(maxTokens * 4, 4000),
        text: { format: { type: "json_object" } },
        input: [
          { role: "system", content: system + " Respond with a JSON object only." },
          { role: "user", content: JSON.stringify(input) }
        ]
      });
    } catch (error) {
      if (error instanceof RateLimitError) throw new ModelError('The AI rate limit was reached. Wait briefly, then retry.', 429);
      if (error instanceof PaymentRequiredError) throw new ModelError('AI credits are exhausted for this workspace. Add credits, then retry.', 402);
      if (error instanceof GatewayError) { console.error('[simulation] gateway error', label, error.code, error.httpStatus); throw new ModelError(`The AI request failed during ${label}. Retry the step.`, 502); }
      throw error;
    }
    let content = '';
    for (const item of response.output || []) {
      if (item.type === 'message') for (const part of item.content || []) if (part.type === 'output_text') content += part.text;
    }
    return parseContent(content, label);
  }

  return createCoreEngine({ ...config, complete: config.complete || completeViaGateway });
}

export { createEngine, ModelError, validateScenario, DIMENSIONS };
