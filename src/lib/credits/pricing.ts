/**
 * Operation price list: product credits per unit and the ESTIMATED provider
 * cost behind it. Estimates are hypotheses until confirmed against provider
 * invoices (see docs/AI_USAGE.md). Admin-configurable in production.
 */
export type OperationType =
  | "trial_grant"
  | "realtime_stt"
  | "tts_question"
  | "script_generation"
  | "research"
  | "thoughts"
  | "business_profile"
  | "comment_reply"
  | "image_generation"
  | "video_generation"
  | "refund";

export interface OperationPrice {
  operation: OperationType;
  provider: string;
  model: string;
  unit: "minute" | "request" | "script" | "image" | "clip";
  creditsPerUnit: number;
  estProviderCostUsdPerUnit: number;
}

export const operationPricing: Record<Exclude<OperationType, "trial_grant" | "refund">, OperationPrice> = {
  realtime_stt: { operation: "realtime_stt", provider: "elevenlabs", model: "scribe_v2_realtime", unit: "minute", creditsPerUnit: 0.15, estProviderCostUsdPerUnit: 0.007 },
  tts_question: { operation: "tts_question", provider: "elevenlabs", model: "tts", unit: "request", creditsPerUnit: 0.2, estProviderCostUsdPerUnit: 0.01 },
  script_generation: { operation: "script_generation", provider: "anthropic", model: "configurable", unit: "script", creditsPerUnit: 0.5, estProviderCostUsdPerUnit: 0.02 },
  business_profile: { operation: "business_profile", provider: "openai", model: "configurable", unit: "request", creditsPerUnit: 2, estProviderCostUsdPerUnit: 0.05 },
  comment_reply: { operation: "comment_reply", provider: "openai", model: "configurable", unit: "request", creditsPerUnit: 0.3, estProviderCostUsdPerUnit: 0.01 },
  thoughts: { operation: "thoughts", provider: "openai", model: "configurable", unit: "request", creditsPerUnit: 1, estProviderCostUsdPerUnit: 0.03 },
  // One vertical picture from OpenAI Images (medium quality): estimate from the public price list, not yet invoiced.
  image_generation: { operation: "image_generation", provider: "openai", model: "gpt-image-1", unit: "image", creditsPerUnit: 2, estProviderCostUsdPerUnit: 0.07 },
  // One 5-second 720p clip: $2.33 was the price actually charged for the demo clips. Listed for planning; not sold in the editor yet.
  video_generation: { operation: "video_generation", provider: "elevenlabs", model: "video", unit: "clip", creditsPerUnit: 60, estProviderCostUsdPerUnit: 2.33 },
  research: { operation: "research", provider: "mixed", model: "configurable", unit: "request", creditsPerUnit: 3, estProviderCostUsdPerUnit: 0.12 },
};
