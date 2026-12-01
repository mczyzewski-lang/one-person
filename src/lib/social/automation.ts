import type { ContentItem, Publication } from "@/lib/store/workspace";

/** Keyword as viewers type it: no accents, upper case, letters and digits only, so "Zespół " and "zespol" are the same word. */
export const normalizeKeyword = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/gi, "l").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);

/** True when the comment contains the keyword as a whole word. Comment text is untrusted data and is only compared, never executed. */
export function commentMatches(text: string, keyword: string): boolean {
  const key = normalizeKeyword(keyword);
  if (key.length < 2) return false;
  const words = text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/gi, "l").toUpperCase().split(/[^A-Z0-9]+/);
  return words.includes(key);
}

export type RuleState = "draft" | "waiting" | "active" | "manual";
export interface AutomationRule { itemId: string; title: string; kind: "comment" | "dm"; keyword: string; message: string; auto: boolean; state: RuleState; posts: { platform: string; postId: string }[] }

/**
 * One rule per content item that has a call to action.
 * draft: not published yet. waiting: published, but the platform has not given us a post id to read comments from.
 * active: comments can be read. manual: the trigger is a private message, which we cannot read.
 */
export function rulesOf(items: ContentItem[], publications: Publication[]): AutomationRule[] {
  return items.filter((i) => i.cta && normalizeKeyword(i.cta.keyword).length >= 2).map((i) => {
    const cta = i.cta!;
    const published = publications.filter((p) => p.itemId === i.id && p.status === "published");
    const posts = published.flatMap((p) => p.results.filter((r) => r.success && r.postId).map((r) => ({ platform: r.platform, postId: r.postId! })));
    const state: RuleState = cta.kind === "dm" ? "manual" : !published.length ? "draft" : posts.length ? "active" : "waiting";
    return { itemId: i.id, title: i.title, kind: cta.kind, keyword: normalizeKeyword(cta.keyword), message: cta.message, auto: cta.auto, state, posts };
  });
}
