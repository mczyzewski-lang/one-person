"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { ScriptWord } from "@/lib/teleprompter/align";
import type { PrompterMode } from "@/lib/store/workspace";

export interface PrompterHandle {
  /** Index of the word currently at the reading line (used when leaving Manual mode). */
  wordAtReadingLine(): number;
  scrollToWord(index: number, instant?: boolean): void;
}

interface Props {
  words: ScriptWord[];
  wordIndex: number;
  mode: PrompterMode;
  /** True while recording and not paused. */
  running: boolean;
  fontSize: number;
  /** Constant-speed setting (roughly words per minute). */
  speed: number;
  hidden?: boolean;
  /** Voice Follow only: the reader taps the word they are on to re-anchor the prompter. */
  onWordTap?: (index: number) => void;
}

/**
 * The teleprompter text layer. It is a DOM overlay above the camera preview,
 * so it can never appear in the recording (MediaRecorder records the camera
 * stream, not the page).
 *
 * The line being read is kept on the FIRST visible line, i.e. as close to the
 * camera as the overlay allows. Scrolling is eased every frame, so position
 * updates from speech recognition never make the text jump.
 */
export const PrompterView = forwardRef<PrompterHandle, Props>(function PrompterView(
  { words, wordIndex, mode, running, fontSize, speed, hidden, onWordTap },
  ref,
) {
  const box = useRef<HTMLDivElement>(null);
  const spans = useRef<(HTMLSpanElement | null)[]>([]);
  const target = useRef(0);
  const state = useRef({ mode, running, speed, fontSize });
  useEffect(() => { state.current = { mode, running, speed, fontSize }; }, [mode, running, speed, fontSize]);

  const topOf = (i: number) => {
    const el = spans.current[Math.max(0, Math.min(i, words.length - 1))];
    return el ? el.offsetTop : 0;
  };

  useImperativeHandle(ref, () => ({
    wordAtReadingLine() {
      const b = box.current;
      if (!b) return 0;
      const y = b.scrollTop + 4;
      for (let i = 0; i < spans.current.length; i++) {
        const el = spans.current[i];
        if (el && el.offsetTop + el.offsetHeight > y) return i;
      }
      return Math.max(0, words.length - 1);
    },
    scrollToWord(i, instant) {
      target.current = topOf(i);
      if (instant && box.current) box.current.scrollTop = target.current;
    },
  }));

  // Voice Follow: the target is the line of the word being spoken.
  useEffect(() => {
    // The line being read sits on the second row: one line of context stays above it.
    if (mode === "voice") target.current = Math.max(0, topOf(wordIndex) - fontSize * 1.4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordIndex, mode, fontSize]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const b = box.current;
      const s = state.current;
      if (b) {
        if (s.mode === "constant") {
          if (s.running) {
            // ~4 words per line: lines/second = wpm / 60 / 4.
            target.current = Math.min(b.scrollHeight - b.clientHeight, target.current + (s.speed / 240) * s.fontSize * 1.4 * dt);
            b.scrollTop = target.current;
          } else target.current = b.scrollTop;
        } else if (s.mode === "voice") {
          const diff = target.current - b.scrollTop;
          // Critically damped ease; small moves are not animated away into jitter.
          b.scrollTop = Math.abs(diff) < 0.5 ? target.current : b.scrollTop + diff * Math.min(1, dt * 7);
        } else target.current = b.scrollTop;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const currentSentence = words[wordIndex]?.sentence ?? 0;
  return (
    <div
      ref={box}
      className={`h-full overscroll-contain ${mode === "manual" ? "touch-pan-y overflow-y-auto" : "overflow-hidden"} ${hidden ? "invisible" : ""}`}
      style={{ fontSize, lineHeight: 1.4, scrollbarWidth: "none" }}
      aria-hidden={hidden}
    >
      <p className="relative font-semibold text-white" style={{ paddingBottom: "100%" }}>
        {words.map((w, i) => {
          const tone = mode !== "voice" ? "text-white" : i < wordIndex ? "text-white/35" : w.sentence === currentSentence ? "text-white" : "text-white/75";
          const here = mode === "voice" && i === wordIndex ? "underline decoration-[#a990ff] decoration-[3px] underline-offset-[6px]" : "";
          return (
            <span key={i} ref={(el) => { spans.current[i] = el; }} onClick={mode === "voice" && onWordTap ? () => onWordTap(i) : undefined} className={`transition-colors duration-150 ${tone} ${here}`}>
              {w.text}{" "}
            </span>
          );
        })}
      </p>
    </div>
  );
});
