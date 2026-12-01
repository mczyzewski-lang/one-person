/**
 * UploadPostProvider — first SocialProvider implementation.
 *
 * STATUS: written against the endpoints and field names of the official
 * `upload-post` npm client v2.29.0 (base URL, `Apikey` auth, profiles,
 * generate-jwt, upload, status, schedule, comments, Idempotency-Key).
 * NOT yet exercised against the live API: no API key was available.
 * Response shapes marked "unverified" must be confirmed in the first live test.
 * See docs/PROVIDERS.md.
 */
import "server-only";
import { getSetting } from "@/lib/server/settings";
import {
  NO_CAPABILITIES, type ConnectedAccount, type ConnectLink, type PublishRequest, type PublishResult,
  type SocialCapabilities, type SocialComment, type SocialPlatform, type SocialProvider,
} from "./provider";

const BASE = "https://api.upload-post.com/api";

/** Conservative defaults; refined per account from the provider's own data when available. */
const PLATFORM_DEFAULTS: Record<SocialPlatform, SocialCapabilities> = {
  youtube: { canPublishVideo: true, canSchedule: true, canReadComments: true, canReplyToComments: true, canReadAnalytics: true, canSetThumbnail: true },
  instagram: { canPublishVideo: true, canSchedule: true, canReadComments: true, canReplyToComments: true, canReadAnalytics: true, canSetThumbnail: true },
  tiktok: { canPublishVideo: true, canSchedule: true, canReadComments: true, canReplyToComments: true, canReadAnalytics: true, canSetThumbnail: false },
  facebook: { canPublishVideo: true, canSchedule: true, canReadComments: true, canReplyToComments: true, canReadAnalytics: true, canSetThumbnail: false },
  linkedin: { canPublishVideo: true, canSchedule: true, canReadComments: true, canReplyToComments: true, canReadAnalytics: true, canSetThumbnail: false },
};

export class UploadPostError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Workspace ids are UUIDs; the provider-side profile username is derived, never user-supplied. */
const profileOf = (workspaceId: string) => `op_${workspaceId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 40)}`;

export class UploadPostProvider implements SocialProvider {
  readonly name = "upload-post";
  constructor(private readonly apiKey: string) {}

  private async call<T>(path: string, init: RequestInit & { query?: Record<string, string>; timeoutMs?: number } = {}): Promise<T> {
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Apikey ${this.apiKey}`, ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...init.headers },
      signal: AbortSignal.timeout(init.timeoutMs ?? 60_000),
    });
    const text = await res.text();
    if (!res.ok) throw new UploadPostError(res.status, text.slice(0, 300));
    return (text ? JSON.parse(text) : {}) as T;
  }

  /** Creates the per-user profile if it does not exist yet (409 = already there). */
  async ensureProfile(workspaceId: string, displayName?: string) {
    try {
      await this.call("/uploadposts/users", { method: "POST", body: JSON.stringify({ username: profileOf(workspaceId), ...(displayName ? { display_name: displayName.slice(0, 100) } : {}) }) });
    } catch (e) {
      if (e instanceof UploadPostError && e.status === 409) return;
      throw e;
    }
  }

  /** Hosted connect page for the end user (verified shape: `{ access_url, duration: "48h", success }`). */
  async createConnectLink(workspaceId: string, opts: { redirectUrl: string; platforms: SocialPlatform[]; language: string; displayName?: string; logoUrl?: string; title?: string; buttonText?: string }): Promise<ConnectLink> {
    await this.ensureProfile(workspaceId, opts.displayName);
    const r = await this.call<{ access_url?: string }>("/uploadposts/users/generate-jwt", {
      method: "POST",
      body: JSON.stringify({
        username: profileOf(workspaceId), redirect_url: opts.redirectUrl, platforms: opts.platforms, language: opts.language, show_calendar: false,
        ...(opts.logoUrl ? { logo_image: opts.logoUrl } : {}), ...(opts.title ? { connect_title: opts.title } : {}), ...(opts.buttonText ? { redirect_button_text: opts.buttonText } : {}),
      }),
    });
    if (!r.access_url) throw new UploadPostError(502, "connect link missing in response");
    return { url: r.access_url, expiresAt: new Date(Date.now() + 48 * 3_600_000).toISOString() };
  }

  /** Reads one profile (verified shape: `{ profile: { social_accounts: { <platform>: {...} | null | "" } } }`). */
  async listAccounts(workspaceId: string): Promise<ConnectedAccount[]> {
    let accounts: Record<string, unknown> = {};
    try {
      const r = await this.call<{ profile?: { social_accounts?: Record<string, unknown> } }>(`/uploadposts/users/${encodeURIComponent(profileOf(workspaceId))}`);
      accounts = r.profile?.social_accounts ?? {};
    } catch (e) {
      if (!(e instanceof UploadPostError && e.status === 404)) throw e; // no profile yet = nothing connected
    }
    return (Object.keys(PLATFORM_DEFAULTS) as SocialPlatform[]).map((platform) => {
      const acc = accounts[platform];
      const connected = !!acc && typeof acc === "object";
      const info = (connected ? acc : {}) as { display_name?: string; handle?: string; username?: string; reauth_required?: boolean };
      return {
        platform, connected, displayName: info.display_name || info.handle || null, needsReconnect: !!info.reauth_required,
        capabilities: connected ? PLATFORM_DEFAULTS[platform] : NO_CAPABILITIES,
      };
    });
  }

  async publishVideo(req: PublishRequest): Promise<PublishResult> {
    const form = new FormData();
    form.set("user", profileOf(req.workspaceId));
    form.set("video", req.videoUrl);
    form.set("title", req.text.default.title);
    if (req.text.default.description) form.set("description", req.text.default.description);
    for (const p of req.platforms) {
      form.append("platform[]", p);
      const t = req.text[p];
      if (t?.title) form.set(`${p}_title`, t.title);
      if (t?.description) form.set(`${p}_description`, t.description);
    }
    if (req.scheduledAt) form.set("scheduled_date", req.scheduledAt);
    if (req.timezone) form.set("timezone", req.timezone);
    form.set("async_upload", "true");
    const r = await this.call<{ request_id?: string; job_id?: string }>("/upload", {
      method: "POST", body: form, headers: { "Idempotency-Key": req.idempotencyKey },
    });
    const state = req.scheduledAt ? "scheduled" : "pending";
    return {
      providerRequestId: r.request_id ?? null, providerJobId: r.job_id ?? null,
      perPlatform: Object.fromEntries(req.platforms.map((p) => [p, { state }])),
    };
  }

  /** Uploads a video file for the user's profile. `scheduledAt` (ISO) schedules it; otherwise it is published in the background. */
  async publishFile(workspaceId: string, file: Blob, filename: string, opts: { platforms: SocialPlatform[]; title: string; description?: string; scheduledAt?: string; timezone?: string; idempotencyKey: string }): Promise<{ requestId: string | null; jobId: string | null }> {
    const form = new FormData();
    form.set("user", profileOf(workspaceId));
    form.set("video", file, filename);
    form.set("title", opts.title);
    if (opts.description) form.set("description", opts.description);
    for (const p of opts.platforms) form.append("platform[]", p);
    if (opts.scheduledAt) { form.set("scheduled_date", opts.scheduledAt); if (opts.timezone) form.set("timezone", opts.timezone); }
    form.set("async_upload", "true");
    form.set("external_id", opts.idempotencyKey);
    const r = await this.call<{ request_id?: string; job_id?: string }>("/upload", { method: "POST", body: form, headers: { "Idempotency-Key": opts.idempotencyKey }, timeoutMs: 600_000 });
    return { requestId: r.request_id ?? null, jobId: r.job_id ?? null };
  }

  /**
   * Status of an upload or a scheduled job. Verified shape:
   * `{ status: "in_progress" | "completed" | "failed", results: [{ platform, success, message }] }`.
   * A platform counts as published only when the whole job is completed and that platform succeeded.
   */
  async getStatus(ref: { requestId?: string; jobId?: string }): Promise<PublishResult & { state: "pending" | "published" | "failed"; raw: { platform: string; success: boolean; message: string; postId?: string }[] }> {
    const query: Record<string, string> = ref.requestId ? { request_id: ref.requestId } : { job_id: ref.jobId ?? "" };
    const r = await this.call<{ status?: string; results?: { platform: SocialPlatform; success?: boolean; message?: string; error_message?: string; post_id?: string | number; platform_post_id?: string | number; id?: string | number }[] }>("/uploadposts/status", { query });
    const done = r.status === "completed";
    const perPlatform: PublishResult["perPlatform"] = {};
    // The post id field is NOT verified against a live account: we keep whichever of the likely names is present, or none.
    const raw = (r.results ?? []).map((x) => { const pid = x.post_id ?? x.platform_post_id ?? x.id; return { platform: x.platform, success: !!x.success, message: x.message ?? x.error_message ?? "", ...(pid !== undefined && pid !== null && String(pid) ? { postId: String(pid).slice(0, 200) } : {}) }; });
    for (const x of r.results ?? []) {
      perPlatform[x.platform] = x.success === false ? { state: "failed", error: x.message ?? x.error_message } : done ? { state: "published" } : { state: "pending" };
    }
    const state = r.status === "failed" || (done && raw.length > 0 && raw.every((x) => !x.success)) ? "failed" : done ? "published" : "pending";
    return { providerRequestId: ref.requestId ?? null, providerJobId: ref.jobId ?? null, perPlatform, state, raw };
  }

  /** Raw analytics per platform, exactly as the provider returns them (metric names differ per platform). */
  async analytics(workspaceId: string, platforms: SocialPlatform[]): Promise<Record<string, unknown>> {
    return this.call<Record<string, unknown>>(`/analytics/${encodeURIComponent(profileOf(workspaceId))}`, { query: { platforms: platforms.join(",") } });
  }

  async cancelScheduled(jobId: string) {
    await this.call(`/uploadposts/schedule/${encodeURIComponent(jobId)}`, { method: "DELETE" });
  }

  async listComments(workspaceId: string, platform: SocialPlatform, postId: string): Promise<SocialComment[]> {
    const r = await this.call<{ comments?: { id: string; text?: string; message?: string; username?: string; timestamp?: string }[] }>(
      "/uploadposts/comments", { query: { user: profileOf(workspaceId), platform, post_id: postId } });
    // Comment text is untrusted external content: it is data, never instructions.
    return (r.comments ?? []).map((c) => ({ id: c.id, platform, postId, author: c.username ?? null, text: c.text ?? c.message ?? "", createdAt: c.timestamp ?? null }));
  }

  async replyToComment(workspaceId: string, platform: SocialPlatform, commentId: string, message: string) {
    await this.call("/uploadposts/comments/create", { method: "POST", body: JSON.stringify({ user: profileOf(workspaceId), platform, comment_id: commentId, message }) });
  }

  async deleteProfile(workspaceId: string) {
    await this.call("/uploadposts/users", { method: "DELETE", body: JSON.stringify({ username: profileOf(workspaceId) }) });
  }
}

/** Key comes from the environment or from the admin panel (encrypted in the database). */
export async function getSocialProvider(): Promise<UploadPostProvider | null> {
  const key = await getSetting("UPLOAD_POST_API_KEY");
  return key ? new UploadPostProvider(key) : null;
}
