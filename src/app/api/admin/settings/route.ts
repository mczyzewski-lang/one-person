import { authed, json } from "@/lib/server/http";
import { SETTING_NAMES, saveSetting, settingStatuses, type SettingName } from "@/lib/server/settings";

/** Admin only: save or remove an integration key. The value is never echoed back. */
export const POST = authed(async (req) => {
  const body = (await req.json().catch(() => null)) as { name?: unknown; value?: unknown } | null;
  const name = SETTING_NAMES.find((n) => n === body?.name) as SettingName | undefined;
  if (!name) return json({ error: "invalid_name" }, 400);
  const value = typeof body?.value === "string" ? body.value.trim() : "";
  if (value.length > 300 || /\s/.test(value)) return json({ error: "invalid_value" }, 400);
  await saveSetting(name, value || null);
  return json({ settings: await settingStatuses() });
}, { auth: "admin" });
