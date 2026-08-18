import "server-only";

import { createOpenRouter } from "@openrouter/ai-sdk-provider";

/**
 * The assistant's model, reached through OpenRouter.
 *
 * No `appName` or `appUrl` is passed, which is what the provider uses to send
 * OpenRouter's optional `X-OpenRouter-Title` and `HTTP-Referer` attribution
 * headers. Without them the requests carry no application name or origin, so
 * they are not tied to a named app on OpenRouter's side.
 *
 * That is the extent of it, and worth being precise about: OpenRouter still
 * records usage against the API key itself, as any metered API must. What is
 * withheld is which product the key is being used from. The key also lives only
 * on the server — the browser never sees it and never calls OpenRouter.
 */
const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY ?? "",
});

export const ASSISTANT_MODEL_ID =
  process.env.OPENROUTER_MODEL ?? "deepseek/deepseek-v4-flash-0731";

export const assistantModel = openrouter(ASSISTANT_MODEL_ID);

export function assertModelConfigured() {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Add it to .env.local to enable the assistant.",
    );
  }
}
