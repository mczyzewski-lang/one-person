import type { Locale } from "@/i18n/routing";
import type { BusinessProfile, ContentItem } from "./workspace";
import { uid } from "./workspace";

interface SampleScript { format: "hook" | "qa"; title: string; text: string; question?: string }
interface SampleSet { profile: BusinessProfile; scripts: SampleScript[] }

/**
 * Sample profile + scripts per industry, in the CONTENT language (independent
 * of the interface language). Used only in demo mode and always labelled as
 * sample content in the UI.
 */
export async function loadSamples(language: Locale, industry: string): Promise<SampleSet> {
  const all = (await import(`@/content/samples/${language}.json`)).default as Record<string, SampleSet>;
  return all[industry] ?? all.other;
}

export function samplesToItems(set: SampleSet, language: Locale): ContentItem[] {
  const now = new Date().toISOString();
  return set.scripts.map((s) => ({
    id: uid(), title: s.title, format: s.format, question: s.question, script: s.text, language,
    status: "readyToRecord" as const, source: "sample" as const, createdAt: now, takes: [],
  }));
}
