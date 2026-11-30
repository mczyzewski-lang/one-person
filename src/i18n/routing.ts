import { defineRouting } from "next-intl/routing";

export const locales = ["en", "es", "de", "pl", "fr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Native names shown in the language switcher. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  es: "Español",
  de: "Deutsch",
  pl: "Polski",
  fr: "Français",
};

export const routing = defineRouting({
  locales,
  defaultLocale,
  // Every language has its own URL (/en, /es, ...). A visitor who lands on an
  // explicit locale URL is never redirected; only the bare domain "/" suggests
  // a language from the browser settings.
  localePrefix: "always",
  localeDetection: true,
});
