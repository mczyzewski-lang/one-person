"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge, inputClass } from "@/components/ui/primitives";

export interface KeyRow { name: string; title: string; use: string; where: string; source: "env" | "panel" | "none"; hint: string | null; secret: boolean; optional: boolean }
interface Labels { save: string; remove: string; saved: string; placeholder: string; inEnv: string; inPanel: string; notSet: string; optional: string; error: string }

/** Lets an administrator paste integration keys. Values go to the server once and are never shown again. */
export function AdminKeys({ initial, labels }: { initial: KeyRow[]; labels: Labels }) {
  const [rows, setRows] = useState(initial);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (name: string, value: string) => {
    setBusy(name); setError(null); setDone(null);
    try {
      const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, value }) });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { settings: { name: string; source: KeyRow["source"]; hint: string | null }[] };
      setRows((r) => r.map((x) => ({ ...x, ...(data.settings.find((s) => s.name === x.name) ?? {}) })));
      setValues((v) => ({ ...v, [name]: "" }));
      setDone(name);
    } catch { setError(name); }
    finally { setBusy(null); }
  };

  return (
    <ul className="mt-4 divide-y divide-line">
      {rows.map((k) => (
        <li key={k.name} className="py-4">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              <p className="font-semibold">{k.title} <code className="ml-1 rounded bg-subtle px-1.5 py-0.5 font-mono text-[13px] font-normal">{k.name}</code></p>
              <p className="text-sm text-muted">{k.use}{k.where ? ` · ${k.where}` : ""}</p>
            </div>
            <Badge tone={k.source !== "none" ? "ok" : k.optional ? "neutral" : "warn"}>
              {k.source === "env" ? labels.inEnv : k.source === "panel" ? labels.inPanel : k.optional ? labels.optional : labels.notSet}{k.hint ? ` · ${k.hint}` : ""}
            </Badge>
          </div>
          {k.source !== "env" && (
            <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (values[k.name]?.trim()) void send(k.name, values[k.name]); }}>
              <label htmlFor={`key-${k.name}`} className="sr-only">{k.title}</label>
              <input id={`key-${k.name}`} type={k.secret ? "password" : "text"} autoComplete="off" spellCheck={false} value={values[k.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [k.name]: e.target.value }))} placeholder={labels.placeholder} className={`${inputClass} !min-h-11 min-w-0 flex-1 basis-56 font-mono text-[15px]`} />
              <Button type="submit" disabled={busy === k.name || !values[k.name]?.trim()}>{labels.save}</Button>
              {k.source === "panel" && <Button type="button" variant="ghost" disabled={busy === k.name} onClick={() => void send(k.name, "")}>{labels.remove}</Button>}
            </form>
          )}
          {done === k.name && <p role="status" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-ok"><Check size={16} aria-hidden="true" />{labels.saved}</p>}
          {error === k.name && <p role="alert" className="mt-2 text-sm text-danger">{labels.error}</p>}
        </li>
      ))}
    </ul>
  );
}
