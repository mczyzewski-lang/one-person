import { describe, expect, it } from "vitest";
import { ScriptAligner } from "./align";
import { similarity, toUnits } from "./normalize";

/**
 * These tests simulate a realtime transcript stream (growing partials, then a
 * commit at each sentence end). They validate the alignment logic only; they
 * are NOT a substitute for tests with a real microphone and ElevenLabs.
 */
function speak(a: ScriptAligner, spoken: string, opts: { commit?: boolean } = {}) {
  const sentences = spoken.match(/[^.!?]+[.!?]*/g) ?? [spoken];
  let t = 0;
  for (const s of sentences) {
    const words = s.trim().split(/\s+/);
    for (let i = 1; i <= words.length; i++) a.onPartial(words.slice(0, i).join(" "), (t += 300));
    if (opts.commit !== false) a.onCommitted(s.trim(), (t += 50));
  }
  return a.state;
}

const EN =
  "Never buy an apartment before checking these three things. First, look at the local development plan. " +
  "A quiet view today can be a construction site next year. Second, ask about the building's renovation fund. " +
  "An empty fund means big bills are coming your way. Third, visit at night, not only at noon. " +
  "Noise, parking and lighting look very different after dark.";

const lastWord = (a: ScriptAligner) => a.words[a.state.wordIndex].text;

describe("normalize", () => {
  it("strips diacritics and punctuation consistently", () => {
    expect(toUnits("Żółć, l'appartement — Straße! first-time")).toEqual(["zolc", "l", "appartement", "strasse", "first", "time"]);
  });
  it("treats inflected forms as similar and unrelated words as different", () => {
    expect(similarity("mieszkania", "mieszkanie")).toBeGreaterThan(0.7);
    expect(similarity("wohnungen", "wohnung")).toBeGreaterThan(0.7);
    expect(similarity("night", "noon")).toBe(0);
    expect(similarity("to", "do")).toBe(0);
  });
});

describe("ScriptAligner", () => {
  it("follows an exact reading to the end", () => {
    const a = new ScriptAligner(EN);
    const s = speak(a, EN);
    expect(s.finished).toBe(true);
    expect(s.wordIndex).toBe(a.words.length - 1);
    expect(s.confirmedWordIndex).toBe(a.words.length - 1);
  });

  it("advances monotonically word by word on partials", () => {
    const a = new ScriptAligner(EN);
    const words = "Never buy an apartment before checking these three things".split(" ");
    let prev = -1;
    for (let i = 1; i <= words.length; i++) {
      const s = a.onPartial(words.slice(0, i).join(" "));
      expect(s.wordIndex).toBeGreaterThanOrEqual(prev);
      prev = s.wordIndex;
    }
    expect(lastWord(a)).toBe("things.");
  });

  it("does not move while the speaker is silent or says nothing new", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an apartment before checking", { commit: false });
    const before = a.state.wordIndex;
    a.onPartial("Never buy an apartment before checking");
    a.onPartial("");
    expect(a.state.wordIndex).toBe(before);
  });

  it("ignores fillers and asides", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an, um, you know, an apartment before, like, checking these three things.");
    expect(lastWord(a)).toBe("things.");
  });

  it("tolerates skipped words", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy apartment before checking three things. First, look at the development plan.");
    expect(lastWord(a)).toBe("plan.");
  });

  it("tolerates a repeated sentence without jumping ahead", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an apartment before checking these three things.");
    speak(a, "Never buy an apartment before checking these three things.");
    expect(lastWord(a)).toBe("things.");
    speak(a, "First, look at the local development plan.");
    expect(lastWord(a)).toBe("plan.");
  });

  it("follows a skipped sentence", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an apartment before checking these three things.");
    speak(a, "A quiet view today can be a construction site next year.");
    expect(lastWord(a)).toBe("year.");
  });

  it("recovers after a paraphrased sentence", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an apartment before checking these three things.");
    speak(a, "So to begin with you should really study what the city is planning nearby.");
    speak(a, "A quiet view today can be a construction site next year.");
    expect(lastWord(a)).toBe("year.");
  });

  it("recovers after a long off-script detour", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an apartment before checking these three things.");
    speak(a, "Let me tell you a story about my cousin who bought a house last spring and regretted everything.");
    expect(a.state.lost).toBe(true);
    speak(a, "An empty fund means big bills are coming your way.");
    expect(lastWord(a)).toBe("way.");
    expect(a.state.lost).toBe(false);
  });

  it("does not jump to a distant sentence on a single shared word", () => {
    const script =
      "Check the plan before you sign anything today. " +
      "Lorem one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen. " +
      "Finally the plan is ready.";
    const a = new ScriptAligner(script);
    speak(a, "Check the", { commit: false });
    const s = a.onPartial("Check the plan");
    expect(a.words[s.wordIndex].text).toBe("plan");
    expect(s.wordIndex).toBeLessThan(5);
  });

  it("self-corrects when a partial transcript is revised", () => {
    const a = new ScriptAligner(EN);
    a.onPartial("Never by");
    a.onPartial("Never buy an");
    a.onPartial("Never buy an apart");
    a.onPartial("Never buy an apartment before");
    expect(lastWord(a)).toBe("before");
    a.onPartial("Never buy an apartment before checking these tree");
    a.onCommitted("Never buy an apartment before checking these three things.");
    expect(lastWord(a)).toBe("things.");
  });

  it("handles numbers written as digits and spoken as words", () => {
    const a = new ScriptAligner("Keep a reserve of 10 percent on top of the price. Nothing will surprise you.");
    speak(a, "Keep a reserve of ten percent on top of the price. Nothing will surprise you.");
    expect(a.state.finished).toBe(true);
  });

  it("supports manual seek and continues from there", () => {
    const a = new ScriptAligner(EN);
    const target = a.words.findIndex((w) => w.text === "Second,");
    a.seek(target);
    expect(a.state.wordIndex).toBeLessThanOrEqual(target);
    speak(a, "Second, ask about the building's renovation fund.");
    expect(lastWord(a)).toBe("fund.");
  });

  it("records alignment events with timestamps for editing metadata", () => {
    const a = new ScriptAligner(EN);
    speak(a, "Never buy an apartment before checking these three things.");
    expect(a.events.length).toBeGreaterThan(3);
    expect(a.events.some((e) => e.kind === "committed")).toBe(true);
    expect(a.events.every((e, i, all) => i === 0 || e.tMs >= all[i - 1].tMs)).toBe(true);
  });
});

describe("ScriptAligner in five languages (simulated transcripts)", () => {
  const cases: Record<string, { script: string; spoken: string; end: string }> = {
    es: {
      script: "Nunca compres un piso sin revisar estas tres cosas. Primero, mira el plan urbanístico de la zona. Segundo, pregunta por el fondo de reformas del edificio.",
      spoken: "Nunca compres un piso sin revisar estas tres cosas. Primero mira el plan urbanistico de la zona. Segundo, pregunta por el fondo de reformas del edificio.",
      end: "edificio.",
    },
    de: {
      script: "Kaufe nie eine Wohnung, bevor du diese drei Dinge geprüft hast. Erstens: Schau dir den Bebauungsplan an. Zweitens: Frag nach der Instandhaltungsrücklage des Hauses.",
      // inflection + ß/ss + a dropped word
      spoken: "Kaufe nie eine Wohnung bevor du diese drei Dinge geprueft hast. Erstens schau dir den Bebauungsplan an. Zweitens frag nach der Instandhaltungsrücklagen des Hauses.",
      end: "Hauses.",
    },
    pl: {
      script: "Nigdy nie kupuj mieszkania, zanim nie sprawdzisz tych trzech rzeczy. Po pierwsze, zajrzyj do miejscowego planu zagospodarowania. Po drugie, zapytaj o fundusz remontowy budynku.",
      // different case endings, as a speaker or the recognizer may produce
      spoken: "Nigdy nie kupuj mieszkanie zanim nie sprawdzisz tych trzech rzeczy. Po pierwsze zajrzyj do miejscowego plan zagospodarowania. Po drugie zapytaj o fundusz remontowy budynków.",
      end: "budynku.",
    },
    fr: {
      script: "N’achetez jamais un appartement sans vérifier ces trois points. D’abord, regardez le plan d’urbanisme du quartier. Ensuite, demandez l’état du fonds de travaux de l’immeuble.",
      spoken: "N'achetez jamais un appartement sans verifier ces trois points. D'abord regardez le plan d'urbanisme du quartier. Ensuite, demandez l'état du fonds de travaux de l'immeuble.",
      end: "l’immeuble.",
    },
  };
  for (const [lang, c] of Object.entries(cases)) {
    it(`follows ${lang} to the end`, () => {
      const a = new ScriptAligner(c.script);
      const s = speak(a, c.spoken);
      expect(a.words[s.wordIndex].text).toBe(c.end);
      expect(s.finished).toBe(true);
    });
  }
});
