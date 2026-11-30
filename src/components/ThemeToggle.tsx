"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "system" | "light" | "dark";
const order: Theme[] = ["system", "light", "dark"];

export function ThemeToggle() {
  const t = useTranslations("common");
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    try {
      const stored = localStorage.getItem("op.theme");
      // The stored choice is only readable after hydration (it lives in localStorage).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored === "light" || stored === "dark") setTheme(stored);
    } catch {}
  }, []);
  const apply = (next: Theme) => {
    setTheme(next);
    try {
      if (next === "system") {
        localStorage.removeItem("op.theme");
        delete document.documentElement.dataset.theme;
      } else {
        localStorage.setItem("op.theme", next);
        document.documentElement.dataset.theme = next;
      }
    } catch {}
  };
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const label = theme === "light" ? t("themeLight") : theme === "dark" ? t("themeDark") : t("themeSystem");
  return (
    <button
      type="button"
      onClick={() => apply(order[(order.indexOf(theme) + 1) % order.length])}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-[15px] font-medium text-muted hover:text-ink"
      aria-label={`${t("theme")}: ${label}`}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
