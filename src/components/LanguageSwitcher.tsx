"use client";
import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { localeNames, locales, type Locale } from "@/i18n/routing";

/** Minimal language switcher. Keeps the current page and its query string (UTM parameters included). */
export function LanguageSwitcher({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("common");
  return (
    <label className={`relative inline-flex min-h-11 items-center shrink-0 gap-1 rounded-control px-1.5 text-[15px] font-medium text-muted hover:text-ink ${className}`}>
      <Globe size={18} aria-hidden="true" />
      <span className={`uppercase ${compact ? "max-[399px]:sr-only" : ""}`}>{locale}</span>
      <select
        aria-label={t("language")}
        value={locale}
        onChange={(e) => {
          const search = typeof window !== "undefined" ? window.location.search : "";
          router.replace(`${pathname}${search}`, { locale: e.target.value as Locale, scroll: false });
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {locales.map((l) => (
          <option key={l} value={l}>{localeNames[l]}</option>
        ))}
      </select>
    </label>
  );
}
