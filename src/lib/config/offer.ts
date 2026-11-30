/**
 * Trial offer. In production these values come from the admin-managed
 * `trial_configs` table (see supabase/migrations); this file is the default
 * used by the marketing site and the demo workspace.
 */
export const trialOffer = {
  durationDays: Number(process.env.NEXT_PUBLIC_TRIAL_DAYS ?? 14),
  /** Product credits granted. 1 credit is marketed as $1 of AI credits. */
  creditsGranted: Number(process.env.NEXT_PUBLIC_TRIAL_CREDITS ?? 100),
  /** Hard ceiling of real provider cost per trial user (hypothesis: $3–5). */
  maxActualCostUsd: 5,
  creditCardRequired: false,
  emailVerificationRequired: true,
} as const;

export function formatCreditsValue(locale: string, amount = trialOffer.creditsGranted): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}
