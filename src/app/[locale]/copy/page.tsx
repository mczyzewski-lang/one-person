import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ButtonLink } from "@/components/ui/Button";
import { BlueprintMini } from "@/components/blueprint/BlueprintMini";
import { HeroStart } from "@/components/marketing/HeroStart";
import { PrompterDemo } from "@/components/marketing/PrompterDemo";
import { RolesStrike } from "@/components/marketing/RolesStrike";
import { getResolvedBlueprint } from "@/lib/blueprint/server";
import { industries } from "@/lib/config/site";
import { trialOffer } from "@/lib/config/offer";
import "./hallmark.css";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI — copy" };

const PLATFORMS = ["YouTube", "Instagram", "TikTok", "Facebook", "LinkedIn"];

/**
 * A full Hallmark redesign of the product landing, kept as a copy beside the live page so both can be compared.
 * Same content and wiring (the start form, the links, the prompter demo); new shape, hero, sections, nav and footer.
 * Shape: Narrative Workflow. Hero: Stage, with the prompter at work as the signature. No sample metrics.
 */
export default async function CopyPage({ params }: PageProps<"/[locale]/copy">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const blueprint = await getResolvedBlueprint(locale);
  const n = blueprint.nodes;
  const start = { label: t("smt.heroInputLabel"), placeholder: t("onboarding.websitePlaceholder"), cta: t("smt.heroInputCta"), noSite: t("smt.heroNoSite") };
  const stages = [
    { name: t("smt.stage1"), effect: t("smt.stage1Effect"), body: t("smt.stage1Body") },
    { name: t("smt.stage2"), effect: t("smt.stage2Effect"), body: t("smt.stage2Body") },
    { name: t("smt.stage3"), effect: t("smt.stage3Effect"), body: t("smt.stage3Body") },
  ];
  const offer = t.raw("smt.offer") as string[];
  const faq = Array.from({ length: 6 }, (_, i) => ({ q: t(`faq.q${i + 1}`), a: t(`faq.a${i + 1}`) }));
  return (
    <div className="hm">
      <header className="hm-nav">
        <div className="hm-container">
          <Link href="/copy" className="hm-spacer" aria-label="One-Person AI"><Logo size={26} /></Link>
          <LanguageSwitcher compact />
          <Link href="/login" className="hm-navlink max-sm:hidden">{t("nav.login")}</Link>
          <ButtonLink href="/signup" className="!min-h-10 !px-4 text-sm">{t("common.startTrial")}</ButtonLink>
        </div>
      </header>

      <main id="main">
        <section className="hm-hero">
          <div className="hm-container hm-grid">
            <div className="hm-hero-text">
              {/* A hyphenated name never breaks at its hyphen. */}
              <h1>{`${t("smt.h1a")} ${t("smt.h1b")}`.split(" ").flatMap((w, i) => [i ? " " : "", <span key={i} style={{ whiteSpace: "nowrap" }}>{w}</span>])}</h1>
              <p className="hm-lead">{t("copy.heroLine")}</p>
              <HeroStart {...start} />
              <p className="hm-terms">{t("smt.heroBullet3", { days: trialOffer.durationDays })}</p>
            </div>
            <div className="hm-hero-visual">
              <PrompterDemo script={t("smt.prompterDemoScript")} listening={t("smt.prompterListening")} frontCaption={t("smt.prompterFrontCaption")} sideCaption={t("smt.prompterSideCaption")} />
            </div>
          </div>
        </section>

        <section className="hm-statement">
          <div className="hm-container">
            <h2>{t("smt.rolesH2")}</h2>
            <p className="hm-lead">{t("smt.rolesSub")}</p>
            <RolesStrike roles={t.raw("smt.roles") as string[]} you={t("smt.rolesYou")} counter={t("smt.rolesCounter")} />
          </div>
        </section>

        <section className="hm-stages" id="how">
          <div className="hm-container">
            <div className="hm-grid"><h2 className="hm-stages-head">{t("copy.stagesH2")}</h2></div>
            <ol>
              <li className="hm-stage hm-grid">
                <div className="hm-stage-text"><h3>{stages[0].name}</h3><p className="hm-lead">{stages[0].effect}</p><p>{stages[0].body}</p></div>
                <ul className="hm-stage-object hm-rows">{[n[0], n[1]].map((x) => <li key={x.id}><strong>{x.name}</strong><span>{x.output}</span></li>)}</ul>
              </li>
              <li className="hm-stage hm-grid">
                <div className="hm-stage-text"><h3>{stages[1].name}</h3><p className="hm-lead">{stages[1].effect}</p><p>{stages[1].body}</p></div>
                {/* eslint-disable-next-line @next/next/no-img-element -- decorative, fixed-size, already compressed */}
                <div className="hm-stage-object"><img className="hm-photo" src="/media/hero/generic.jpg" alt="" width={960} height={720} loading="lazy" /></div>
              </li>
              <li className="hm-stage hm-grid">
                <div className="hm-stage-text"><h3>{stages[2].name}</h3><p className="hm-lead">{stages[2].effect}</p><p>{stages[2].body}</p></div>
                <ul className="hm-stage-object hm-platforms">{PLATFORMS.map((x) => <li key={x}>{x}</li>)}</ul>
              </li>
            </ol>
            <p className="hm-small hm-status">{t("smt.stagesStatus")}</p>
          </div>
        </section>

        <section className="hm-band">
          <div className="hm-container">
            <h2>{t("smt.stage4Effect")}</h2>
            <p>{t("smt.stage4Body")}</p>
          </div>
        </section>

        <section className="hm-map">
          <div className="hm-container">
            <div className="hm-grid">
              <div className="hm-map-head">
                <h2>{t("smt.blueprintH2")}</h2>
                <div><ButtonLink href="/social-media-team/blueprint" variant="secondary">{t("common.exploreBlueprint")}</ButtonLink></div>
              </div>
            </div>
            <BlueprintMini blueprint={blueprint} label={t("home.previewLabel")} />
          </div>
        </section>

        <section className="hm-index" id="who">
          <div className="hm-container hm-grid">
            <h2 className="hm-index-head">{t("nav.who")}</h2>
            <ul className="hm-index-list">
              {industries.map((i) => (
                <li key={i.slug}><Link href={`/social-media-team/${i.slug}`}><strong>{t(`industries.${i.key}.name`)}</strong><span>{t(`industries.${i.key}.you`)}</span></Link></li>
              ))}
            </ul>
          </div>
        </section>

        <section className="hm-offer">
          <div className="hm-container hm-grid">
            <h2 className="hm-offer-head">{t("smt.offerH2")}</h2>
            <ul className="hm-offer-list hm-rows">{offer.map((x) => <li key={x}><span>{x}</span></li>)}</ul>
          </div>
        </section>

        <section className="hm-faq" id="faq">
          <div className="hm-container hm-grid">
            <h2 className="hm-faq-head">{t("smt.faqH2")}</h2>
            <div className="hm-faq-list">{faq.map((x) => <details key={x.q}><summary>{x.q}</summary><p>{x.a}</p></details>)}</div>
          </div>
        </section>

        <section className="hm-close">
          <div className="hm-container hm-grid">
            <h2>{t("smt.trialH2")}</h2>
            <div className="hm-close-action"><HeroStart id="close" {...start} /></div>
          </div>
        </section>
      </main>

      <footer className="hm-footer">
        <div className="hm-container">
          <p className="hm-mast">One-Person AI</p>
          <nav aria-label={t("nav.menu")}>
            <Link href="/social-media-team">{t("home.smtName")}</Link>
            <Link href="/pricing">{t("nav.pricing")}</Link>
            <Link href="/privacy">{t("footer.privacy")}</Link>
            <Link href="/terms">{t("footer.terms")}</Link>
            <Link href="/login">{t("nav.login")}</Link>
          </nav>
          <small>{t("footer.rights", { year: new Date().getFullYear() })}</small>
        </div>
      </footer>
    </div>
  );
}
