/**
 * SocialProvider abstraction. The app talks only to this interface;
 * UploadPostProvider is the first implementation. Capabilities differ per
 * platform and per connected account, so every feature is gated by flags
 * instead of assumptions.
 */
export type SocialPlatform = "youtube" | "instagram" | "tiktok" | "facebook" | "linkedin";

export interface SocialCapabilities {
  canPublishVideo: boolean;
  canSchedule: boolean;
  canReadComments: boolean;
  canReplyToComments: boolean;
  canReadAnalytics: boolean;
  canSetThumbnail: boolean;
}

export interface ConnectedAccount {
  platform: SocialPlatform;
  displayName: string | null;
  connected: boolean;
  needsReconnect: boolean;
  capabilities: SocialCapabilities;
}

export interface ConnectLink { url: string; expiresAt: string | null }

export interface PublishRequest {
  /** Our workspace id; mapped to a provider-side profile. */
  workspaceId: string;
  videoUrl: string;
  platforms: SocialPlatform[];
  /** Per-platform copy; falls back to `default`. */
  text: { default: { title: string; description?: string } } & Partial<Record<SocialPlatform, { title: string; description?: string }>>;
  scheduledAt?: string;
  timezone?: string;
  /** Generated once per publication; reused on every retry. */
  idempotencyKey: string;
}

export type PublicationState = "pending" | "scheduled" | "published" | "failed";

export interface PublishResult {
  providerRequestId: string | null;
  providerJobId: string | null;
  /** Never "published" unless the provider confirmed it for that platform. */
  perPlatform: Partial<Record<SocialPlatform, { state: PublicationState; url?: string; error?: string }>>;
}

export interface SocialComment {
  id: string;
  platform: SocialPlatform;
  postId: string;
  author: string | null;
  text: string;
  createdAt: string | null;
}

export interface SocialProvider {
  readonly name: string;
  ensureProfile(workspaceId: string, displayName?: string): Promise<void>;
  createConnectLink(workspaceId: string, opts: { redirectUrl: string; platforms: SocialPlatform[]; language: string; displayName?: string; logoUrl?: string; title?: string; buttonText?: string }): Promise<ConnectLink>;
  listAccounts(workspaceId: string): Promise<ConnectedAccount[]>;
  publishVideo(req: PublishRequest): Promise<PublishResult>;
  getStatus(ref: { requestId?: string; jobId?: string }): Promise<PublishResult>;
  cancelScheduled(jobId: string): Promise<void>;
  listComments(workspaceId: string, platform: SocialPlatform, postId: string): Promise<SocialComment[]>;
  replyToComment(workspaceId: string, platform: SocialPlatform, commentId: string, message: string): Promise<void>;
  deleteProfile(workspaceId: string): Promise<void>;
}

export const NO_CAPABILITIES: SocialCapabilities = {
  canPublishVideo: false, canSchedule: false, canReadComments: false,
  canReplyToComments: false, canReadAnalytics: false, canSetThumbnail: false,
};
