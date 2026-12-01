import { randomUUID } from "node:crypto";
import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { OpenAINotConfigured, generateImage } from "@/lib/server/openai";
import { loadWorkspace, reserveCredits, settleCredits } from "@/lib/server/workspace";

/**
 * Generates one picture for the video editor (an illustration or a simple
 * infographic that supports what is being said). The picture is returned to the
 * browser and stored on the device with the recording; nothing is kept here.
 * STATUS: not yet run with a live OpenAI key.
 */
export const POST = authed(async (req, user) => {
  const limit = rateLimit(req, "image", { perHour: 20, dailyCap: 80 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const body = (await req.json().catch(() => null)) as { prompt?: unknown } | null;
  const idea = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 600) : "";
  if (idea.length < 5) return json({ error: "too_short" }, 400);
  const ws = await loadWorkspace(user.id);
  const brand = ws?.brandKit;
  const prompt =
    `A clean vertical 2:3 illustration for a short social media video. Subject: ${idea}. ` +
    `Flat modern style, generous empty space, one clear focal point, readable on a phone. ` +
    (brand ? `Main colour ${brand.primary}, accent ${brand.accent}. ` : "") +
    `No logos, no watermarks, no real people, no brand names. Use at most a few large words of text, and only if the subject asks for it.`;
  const key = `image:${randomUUID()}`;
  const held = await reserveCredits(user.id, { operation: "image_generation", estUnits: 1, idempotencyKey: key });
  if (!held.ok) return json({ error: held.error }, 402);
  const fail = async (error: string, status: number) => { const r = await settleCredits(user.id, key, 0); return json({ error, ledger: r.ok ? r.ledger : undefined }, status); };
  try {
    const image = await generateImage(prompt);
    if (!image) return fail("provider_error", 502);
    const done = await settleCredits(user.id, key, 1);
    return json({ image, ledger: done.ok ? done.ledger : undefined });
  } catch (e) {
    return fail(e instanceof OpenAINotConfigured ? "not_configured" : "provider_unreachable", e instanceof OpenAINotConfigured ? 503 : 502);
  }
});
