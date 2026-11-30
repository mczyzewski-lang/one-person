import { authed, json } from "@/lib/server/http";
import { loadWorkspace, mutateWorkspace } from "@/lib/server/workspace";
import { getSocialProvider } from "@/lib/social/upload-post";
import type { Publication } from "@/lib/store/workspace";

/** Refreshes the status of posts that are not final yet, straight from the provider. */
export const POST = authed(async (_req, user) => {
  const ws = await loadWorkspace(user.id);
  const provider = await getSocialProvider();
  const list = ws?.publications ?? [];
  if (!provider || !list.length) return json({ publications: list });
  const updates = new Map<string, Pick<Publication, "status" | "results">>();
  for (const p of list.filter((x) => x.status === "pending" || x.status === "scheduled").slice(0, 15)) {
    if (!p.requestId && !p.jobId) continue;
    try {
      const st = await provider.getStatus(p.jobId ? { jobId: p.jobId } : { requestId: p.requestId ?? undefined });
      const status = st.state === "published" ? "published" : st.state === "failed" ? "failed" : p.status;
      updates.set(p.id, { status, results: st.raw });
    } catch { /* keep the last known status */ }
  }
  if (!updates.size) return json({ publications: list });
  const result = await mutateWorkspace(user.id, (w) => {
    const pubs = (w.publications ?? []).map((p) => (updates.has(p.id) ? { ...p, ...updates.get(p.id)! } : p));
    const published = new Set(pubs.filter((p) => p.status === "published").map((p) => p.itemId));
    return { ws: { ...w, publications: pubs, items: w.items.map((i) => (published.has(i.id) ? { ...i, status: "published" as const } : i)) }, result: pubs };
  });
  return json({ publications: result ?? list });
});
