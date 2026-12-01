import "server-only";
import { getSetting } from "./settings";

export class OpenAINotConfigured extends Error {}

async function config() {
  const key = await getSetting("OPENAI_API_KEY");
  if (!key) throw new OpenAINotConfigured();
  return { key, model: (await getSetting("OPENAI_MODEL")) ?? "gpt-4o-mini" };
}

/** One JSON answer that follows `schema` (Chat Completions, structured output). */
export async function chatJson<T>(name: string, system: string, user: string, schema: object): Promise<T> {
  const { key, model } = await config();
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: user }], response_format: { type: "json_schema", json_schema: { name, strict: true, schema } } }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`openai ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return JSON.parse(data.choices?.[0]?.message?.content ?? "null") as T;
}

/**
 * Same, but the model may search the web first (Responses API, `web_search` tool).
 * Returns null when the account or model cannot use web search, so the caller can
 * fall back to a plain answer and label it accordingly.
 * STATUS: request shape from the public API reference; not yet run with a live key.
 */
export async function searchJson<T>(name: string, system: string, user: string, schema: object): Promise<T | null> {
  const { key, model } = await config();
  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, instructions: system, input: user, tools: [{ type: "web_search" }], text: { format: { type: "json_schema", name, strict: true, schema } } }),
      signal: AbortSignal.timeout(150_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { output_text?: string; output?: { type: string; content?: { type: string; text?: string }[] }[] };
    const searched = (data.output ?? []).some((o) => o.type === "web_search_call");
    const text = data.output_text ?? (data.output ?? []).flatMap((o) => o.content ?? []).find((c) => c.type === "output_text")?.text;
    if (!text || !searched) return null;
    return JSON.parse(text) as T;
  } catch { return null; }
}

/**
 * One vertical picture (PNG, base64) from OpenAI Images.
 * STATUS: request shape from the public API reference; not yet run with a live key.
 */
export async function generateImage(prompt: string): Promise<string | null> {
  const { key } = await config();
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1024x1536", quality: "medium", n: 1 }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { data?: { b64_json?: string }[] };
  return data.data?.[0]?.b64_json ?? null;
}
