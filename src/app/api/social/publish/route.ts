import { randomUUID } from "node:crypto";
import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { mutateWorkspace } from "@/lib/server/workspace";
import { UploadPostError, getSocialProvider } from "@/lib/social/upload-post";
import type { SocialPlatform } from "@/lib/social/provider";
import type { Publication } from "@/lib/store/workspace";

const PLATFORMS: SocialPlatform[] = ["youtube", "instagram", "tiktok", "facebook", "linkedin"];

/**
 * Sends a finished video (uploaded from the user's device) to the publishing
 * partner: now or at a scheduled time. The post is recorded as "pending" or
 * "scheduled"; it becomes "published" only after the provider confirms it.
 */
export const POST = authed(async (req, user) => {
  const provider = await getSocialProvider();
  if (!provider) return json({ error: "not_configured" }, 503);
  const limit = rateLimit(req, "publish", { perHour: 20, dailyCap: 1000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const form = await req.formData().catch(() => null);
  const file = form?.get("video");
  if (!(file instanceof Blob) || file.size < 1000) return json({ error: "invalid_file" }, 400);
  if (file.size > 300_000_000) return json({ error: "file_too_large" }, 413);
  const platforms = String(form?.get("platforms") ?? "").split(",").filter((p): p is SocialPlatform => PLATFORMS.includes(p as SocialPlatform));
  const title = String(form?.get("title") ?? "").trim().slice(0, 200);
  if (!platforms.length || !title) return json({ error: "invalid_fields" }, 400);
  const description = String(form?.get("description") ?? "").trim().slice(0, 2000);
  const when = String(form?.get("scheduledAt") ?? "");
  const scheduledAt = when && !Number.isNaN(Date.parse(when)) && Date.parse(when) > Date.now() + 60_000 ? new Date(when).toISOString() : null;
  // The client sends one id per publication attempt, so a retry can never post twice.
  const id = /^[\w-]{8,64}$/.test(String(form?.get("id") ?? "")) ? String(form?.get("id")) : randomUUID();
  try {
    const sent = await provider.publishFile(user.id, file, `video.${file.type.includes("webm") ? "webm" : "mp4"}`, { platforms, title, description, scheduledAt: scheduledAt ?? undefined, timezone: String(form?.get("timezone") ?? "") || undefined, idempotencyKey: id });
    const pub: Publication = { id, itemId: String(form?.get("itemId") ?? "").slice(0, 80), title, description, platforms, scheduledAt, createdAt: new Date().toISOString(), status: scheduledAt ? "scheduled" : "pending", requestId: sent.requestId, jobId: sent.jobId, results: [] };
    const publications = await mutateWorkspace(user.id, (ws) => {
      const list = [pub, ...(ws.publications ?? []).filter((p) => p.id !== id)].slice(0, 300);
      return { ws: { ...ws, publications: list, items: ws.items.map((i) => (i.id === pub.itemId ? { ...i, status: scheduledAt ? "scheduled" as const : "processing" as const } : i)) }, result: list };
    });
    return json({ publications });
  } catch (e) {
    if (e instanceof UploadPostError) { console.error("[upload-post] publish", e.status, e.message); return json({ error: "provider_error", status: e.status }, 502); }
    throw e;
  }
});
