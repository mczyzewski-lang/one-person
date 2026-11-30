"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Field, Notice, inputClass } from "@/components/ui/primitives";
import { createWorkspace, getWorkspace } from "@/lib/store/workspace";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";
import { track } from "@/lib/analytics/events";

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

/**
 * Signup / login. DEMO MODE: no server auth is connected yet, so there is no
 * password and no verification email — the form says so. See docs/IMPLEMENTATION_STATUS.md.
 */
export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const v = { credits: formatCreditsValue(locale), days: trialOffer.durationDays };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (mode === "signup" && !name.trim()) next.name = t("auth.errName");
    if (!emailOk(email)) next.email = t("auth.errInvalidEmail");
    setErrors(next);
    if (Object.keys(next).length) return;
    const existing = getWorkspace();
    if (mode === "login") {
      if (!existing || existing.user.email.toLowerCase() !== email.trim().toLowerCase()) return setErrors({ form: t("auth.errNoAccount") });
      return router.push(existing.onboarded ? "/app" : "/onboarding");
    }
    if (existing && existing.user.email.toLowerCase() === email.trim().toLowerCase()) return router.push(existing.onboarded ? "/app" : "/onboarding");
    createWorkspace({ name: name.trim(), email: email.trim() });
    track("Trial Started", { mode: "demo" });
    router.push("/onboarding");
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="text-4xl font-semibold leading-tight">{t(mode === "signup" ? "auth.signupH1" : "auth.loginH1")}</h1>
      <p className="mt-3 text-lg text-muted">{mode === "signup" ? t("auth.signupSub", v) : t("auth.loginSub")}</p>
      <div className="mt-6"><Notice tone="warn"><strong>{t("common.demoBadge")}.</strong> {t("auth.demoNotice")}</Notice></div>
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        {mode === "signup" && (
          <Field label={t("auth.name")} htmlFor="name" error={errors.name}>
            <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} aria-invalid={!!errors.name} />
          </Field>
        )}
        <Field label={t("auth.email")} htmlFor="email" error={errors.email}>
          <input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} aria-invalid={!!errors.email} />
        </Field>
        {errors.form && <Notice tone="danger">{errors.form}</Notice>}
        <Button type="submit" size="lg" className="w-full">{t(mode === "signup" ? "auth.signupSubmit" : "auth.loginSubmit")}</Button>
        {mode === "signup" && <p className="text-sm text-muted">{t("auth.agree")}</p>}
      </form>
      <p className="mt-8 text-[15px] text-muted">
        {mode === "signup" ? t("auth.haveAccount") : t("auth.noAccount")}{" "}
        <Link href={mode === "signup" ? "/login" : "/signup"} className="font-semibold text-brand-ink hover:underline">
          {mode === "signup" ? t("nav.login") : t("common.startTrial")}
        </Link>
      </p>
    </div>
  );
}
