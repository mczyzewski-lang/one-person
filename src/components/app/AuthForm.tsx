"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Field, Notice, inputClass } from "@/components/ui/primitives";
import { setSession, type SessionUser, type Workspace } from "@/lib/store/workspace";
import { formatCreditsValue, trialOffer } from "@/lib/config/offer";
import { getAttribution, track } from "@/lib/analytics/events";

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

/** Signup / login against the server: password accounts with an httpOnly session cookie. */
export function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; form?: string }>({});
  const v = { credits: formatCreditsValue(locale), days: trialOffer.durationDays };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (mode === "signup" && !name.trim()) next.name = t("auth.errName");
    if (!emailOk(email)) next.email = t("auth.errInvalidEmail");
    if (mode === "signup" ? password.length < 8 : !password) next.password = t("auth.errPassword");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "signup" ? { name, email, password, attribution: getAttribution() } : { email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: SessionUser; workspace?: Workspace | null; error?: string };
      if (!res.ok || !data.user) {
        const form = data.error === "email_taken" ? t("auth.errEmailTaken") : data.error === "invalid_credentials" ? t("auth.errWrongCredentials")
          : data.error === "database_not_configured" ? t("auth.errDatabase") : t("auth.errGeneric");
        return setErrors({ form });
      }
      setSession(data.user, data.workspace ?? null);
      if (mode === "signup") track("Trial Started");
      router.push(data.user.role === "admin" ? "/admin" : data.workspace?.onboarded ? "/app" : "/onboarding");
    } catch { setErrors({ form: t("auth.errGeneric") }); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="text-4xl font-semibold leading-tight">{t(mode === "signup" ? "auth.signupH1" : "auth.loginH1")}</h1>
      <p className="mt-3 text-lg text-muted">{mode === "signup" ? t("auth.signupSub", v) : t("auth.loginSub")}</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        {mode === "signup" && (
          <Field label={t("auth.name")} htmlFor="name" error={errors.name}>
            <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} aria-invalid={!!errors.name} />
          </Field>
        )}
        <Field label={t("auth.email")} htmlFor="email" error={errors.email}>
          <input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} aria-invalid={!!errors.email} />
        </Field>
        <Field label={t("auth.password")} htmlFor="password" error={errors.password} hint={mode === "signup" ? t("auth.passwordHint") : undefined}>
          <input id="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} aria-invalid={!!errors.password} />
        </Field>
        {errors.form && <Notice tone="danger">{errors.form}</Notice>}
        <Button type="submit" size="lg" className="w-full" disabled={busy} aria-busy={busy}>{t(mode === "signup" ? "auth.signupSubmit" : "auth.loginSubmit")}</Button>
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
