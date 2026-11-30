import type { Locale } from "@/i18n/routing";

/**
 * Video explainer per language. `null` means "not recorded yet": the page
 * shows an honest pending state instead of a fake demo. In production these
 * entries are managed from the admin panel (marketing_assets table).
 */
export interface ExplainerVideo { src: string; poster: string; captions?: string; durationSec?: number }

export const explainerVideos: Record<Locale, ExplainerVideo | null> = {
  en: null, es: null, de: null, pl: null, fr: null,
};
