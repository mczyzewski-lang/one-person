import { rateLimit } from "@/lib/server/guard";
import { authed, json } from "@/lib/server/http";
import { loadWorkspace, mutateWorkspace } from "@/lib/server/workspace";
import { commentMatches, rulesOf } from "@/lib/social/automation";
import type { SocialPlatform } from "@/lib/social/provider";
import { getSocialProvider } from "@/lib/social/upload-post";
import type { AutomationEvent } from "@/lib/store/workspace";

/**
 * Comment monitoring: reads comments under published videos that have a call
 * to action, and answers the ones that contain the keyword with the text the
 * owner wrote for that video. Runs when the owner opens Community or asks for
 * a check; there is no background worker yet.
 * STATUS: written against the provider's comments endpoints; NOT verified with
 * a live account. Nothing is sent unless the owner switched the rule to automatic.
 */
export const POST = authed(async (req, user) => {
  const ws = await loadWorkspace(user.id);
  if (!ws) return json({ error: "no_workspace" }, 404);
  const log = ws.automationLog ?? [];
  const provider = await getSocialProvider();
  if (!provider) return json({ automationLog: log, configured: false, checked: 0 });
  const limit = rateLimit(req, "comments", { perHour: 30, dailyCap: 2000 });
  if (!limit.ok) return json({ error: limit.reason }, 429);
  const rules = rulesOf(ws.items, ws.publications ?? []).filter((r) => r.state === "active");
  const seen = new Set(log.map((e) => e.id));
  const fresh: AutomationEvent[] = [];
  let checked = 0, sent = 0, failed = false;
  for (const rule of rules.slice(0, 10)) {
    for (const post of rule.posts.slice(0, 5)) {
      try {
        const comments = await provider.listComments(user.id, post.platform as SocialPlatform, post.postId);
        checked++;
        for (const c of comments) {
          const id = `${post.platform}:${c.id}`;
          if (seen.has(id) || !commentMatches(c.text, rule.keyword)) continue;
          seen.add(id);
          let status: AutomationEvent["status"] = "manual";
          // At most 20 replies per check, so a burst of comments cannot turn into a burst of posts.
          if (rule.auto && rule.message.trim() && sent < 20) {
            try { await provider.replyToComment(user.id, post.platform as SocialPlatform, c.id, rule.message.trim().slice(0, 500)); status = "sent"; sent++; } catch { status = "failed"; }
          }
          fresh.push({ id, itemId: rule.itemId, platform: post.platform, author: c.author ? c.author.slice(0, 80) : null, text: c.text.slice(0, 500), at: new Date().toISOString(), message: rule.message.trim().slice(0, 500), status });
        }
      } catch { failed = true; }
    }
  }
  if (!fresh.length) return json({ automationLog: log, configured: true, checked, failed });
  const saved = await mutateWorkspace(user.id, (w) => { const next = [...fresh, ...(w.automationLog ?? [])].slice(0, 300); return { ws: { ...w, automationLog: next }, result: next }; });
  return json({ automationLog: saved ?? log, configured: true, checked, failed });
});
