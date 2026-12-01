import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { getSessionUser } from "@/lib/server/auth";
import { getResolvedBlueprint } from "@/lib/blueprint/server";
import { Link } from "@/i18n/navigation";
import { Badge, Card, Notice } from "@/components/ui/primitives";
import { ShortsDemo } from "@/components/shorts/ShortsDemo";

export const metadata = { robots: { index: false, follow: false }, title: "Shorts Studio — One-Person AI" };
export const dynamic = "force-dynamic";

/** Sample b-roll clips shipped with the demo. Tags follow the BrollClip model in docs/shorts-studio/PLAN.md. */
const CLIPS = [
  { id: "desk-gesture", action: "react_to_camera", framing: "medium", gaze: "camera", energy: 2 },
  { id: "desk-headhands", action: "thinking", framing: "over_shoulder", gaze: "screen", energy: 2 },
  { id: "desk-typing", action: "typing_keyboard", framing: "medium", gaze: "screen", energy: 2 },
  { id: "desk-point", action: "point_at_screen", framing: "over_shoulder", gaze: "screen", energy: 2 },
  { id: "desk-laptop", action: "custom", framing: "medium", gaze: "screen", energy: 1 },
  { id: "thumbs", action: "thumbs_up", framing: "medium", gaze: "camera", energy: 3 },
  { id: "approve", action: "approve_on_phone", framing: "medium", gaze: "phone", energy: 2 },
  { id: "coffee", action: "coffee_relax_notifications", framing: "medium", gaze: "side", energy: 1 },
] as const;

/**
 * Shorts Studio (admin only): a playable demo of the "system explainer" film
 * drawn from the real product blueprint, plus a sample b-roll library.
 * The film is English by design; it is the content, not the interface.
 */
export default async function ShortsStudioPage({ params, searchParams }: PageProps<"/[locale]/admin/shorts">) {
  const { locale } = await params;
  // The film has its own language, independent of the interface: ?film=pl plays the Polish version.
  const asked = (await searchParams).film;
  const film = asked === "pl" || asked === "pl-therapist" ? asked : "en";
  const me = await getSessionUser().catch(() => null);
  if (!me || me.role !== "admin") redirect(`/${locale}/login`);
  const t = await getTranslations({ locale, namespace: "admin.shorts" });
  const blueprint = await getResolvedBlueprint(film === "en" ? "en" : "pl");
  const clips = CLIPS.map((c) => ({ ...c, src: `/media/shorts/${c.id}.mp4`, poster: `/media/shorts/${c.id}.jpg` }));
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-muted hover:text-ink"><ArrowLeft size={18} aria-hidden="true" />{t("back")}</Link>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Shorts Studio</h1>
      <p className="mt-2 max-w-2xl text-lg text-muted">{t("intro")}</p>
      <div className="mt-4"><Notice>{t("status")}</Notice></div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[400px_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">{t("demoH")}</h2><p className="flex gap-1 text-sm font-semibold">{(["en", "pl", "pl-therapist"] as const).map((l) => <Link key={l} href={{ pathname: "/admin/shorts", query: { film: l } }} aria-current={film === l ? "true" : undefined} className={`rounded-full px-3 py-1 uppercase ${film === l ? "bg-ink text-bg" : "bg-subtle text-muted hover:text-ink"}`}>{l === "pl-therapist" ? "PL · psychoterapeuta" : l}</Link>)}</p></div>
          <ShortsDemo
            nodes={blueprint.nodes.map((n) => ({ id: n.id, icon: n.icon, name: n.name, summary: n.summary, output: n.output }))}
            key={film} lang={film} clips={clips.slice(0, 5)} labels={{ play: t("play"), pause: t("pause") }}
          />
          <p className="mt-3 text-sm leading-relaxed text-muted">{t("demoNote")}</p>
        </section>

        <section>
          <h2 className="mb-1 text-xl font-semibold">{t("brollH")}</h2>
          <p className="mb-4 text-[15px] text-muted">{t("brollNote")}</p>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {clips.map((c) => (
              <li key={c.id}>
                <Card className="overflow-hidden !p-0">
                  <video src={c.src} poster={c.poster} muted loop playsInline controls preload="metadata" className="aspect-[9/16] w-full bg-black object-cover" />
                  <div className="space-y-2 p-3">
                    <p className="font-mono text-sm font-semibold">{c.action}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge>{t("framing")}: {c.framing}</Badge><Badge>{t("gaze")}: {c.gaze}</Badge><Badge>{t("energy")}: {c.energy}/3</Badge>
                      <Badge tone="ok">{t("noSpeech")}</Badge><Badge tone="warn">{t("aiSample")}</Badge>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
