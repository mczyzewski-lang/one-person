# Voice-Adaptive Smart Teleprompter

> The script follows your voice, not the other way around.

**Status in one line:** the alignment engine, the three modes, the audio pipeline and the ElevenLabs
session are implemented; the engine is unit-tested with simulated transcripts in five languages;
**the ElevenLabs connection has not yet been run with a live key and a real microphone.** By the
acceptance criteria in the brief, the feature is therefore *not yet done*.

## Architecture
```
getUserMedia ──► MediaStream ──┬─► MediaRecorder ─► video file            (recording path)
                               │
                               └─► AudioContext ─► AudioWorklet (pcm-capture)
                                      ─► resample to 16 kHz PCM16 ─► 100 ms base64 chunks
                                      ─► WebSocket (Scribe v2 Realtime)   (tracking path)
                                             │ partial / committed transcripts
                                             ▼
                                   ScriptAligner (browser, no network)
                                             │ word index, confidence
                                             ▼
                                   PrompterView (eased scrolling)
```
The two paths share only the microphone stream. If the tracking path fails, the recording path is untouched.

## Tokens (`src/app/api/stt/token/route.ts`)
The browser never sees the API key. For each connection the client calls `POST /api/stt/token`; the
server calls `POST https://api.elevenlabs.io/v1/single-use-token/realtime_scribe` (`xi-api-key`) and
returns `{ token }` (single use, 15 minutes). Without `ELEVENLABS_API_KEY` the route answers 503
`not_configured` and the UI falls back. Interim protection: same-origin, per-IP and daily limits.
Target: session required + server-side credit reservation.

## Connection (`src/lib/stt/scribe.ts`)
`Scribe.connect({ token, modelId: "scribe_v2_realtime", audioFormat: PCM_16000, sampleRate: 16000,
commitStrategy: VAD, vadSilenceThresholdSecs: 0.5, languageCode: <script language>, includeTimestamps: true })`.
Manual audio mode is used (not the SDK's own microphone capture) so that transcription taps the same
stream that is being recorded instead of opening a second one.

## Streaming (`src/lib/stt/pcm.ts`, `public/worklets/pcm-capture.js`)
AudioWorklet forwards Float32 frames; the main thread resamples linearly from the context rate to
16 kHz, packs 1600-sample PCM16 chunks and sends them as `input_audio_chunk`. ScriptProcessor fallback
for browsers without AudioWorklet. Audio is sent only after `session_started`, and not while paused.

## Partial vs committed transcripts
- **Partial** = current text of the uncommitted segment; it can change. Each partial is aligned from
  scratch (together with the last committed words), so a revised partial corrects itself. Partials move
  only the *predicted* position.
- **Committed** (VAD silence) moves the *confirmed* position and may correct small drifts backwards.
- A plain and a timestamped commit for the same segment are de-duplicated.

## Script Alignment Engine (`src/lib/teleprompter/align.ts`)
1. **Tokenize** the script into display words; each owns one or more normalized match units
   (lowercase, diacritics stripped, ł→l, ß→ss, punctuation removed; hyphens and apostrophes split).
   The live transcript goes through the same normalization.
2. **Similarity** of two units: exact; inflection (shared prefix ≥ 4 chars covering ≥ 60 %);
   Levenshtein similarity ≥ 0.74. Words of ≤ 2 letters must match exactly. Numbers written as digits
   are wildcards (spoken "ten" matches "10").
3. **Local sequence alignment** (Smith–Waterman style) of the last ≤ 10 spoken units against a bounded
   window of the script (12 units back, 30 ahead). Gaps model fillers (spoken, not in script) and
   skipped words (in script, not spoken).
4. **Acceptance grows with distance:** next words need little evidence; a jump of 4–12 units needs ≥ 2
   matched words; 13–30 units (a skipped sentence) needs ≥ 3; beyond that only in recovery mode with ≥ 4.
   Backward moves need ≥ 3 matches. This prevents jumps to distant sentences that share common words.
5. **Recovery:** after 8 spoken units without a match the engine marks itself "lost" and widens the
   window (40 back, 110 ahead) until the speaker is found again.
6. **Hysteresis:** a partial never pulls the position back by a word or two.
7. **Seek:** manual positioning resets context to the chosen word.
8. **Events:** every accepted move is logged as `{ tMs, kind, wordIndex, confidence, delta }` on the
   recording clock.

## Moving the text (`PrompterView.tsx`)
Target scroll = top of the line containing the current word (reading line = first visible line, next to
the camera). Each animation frame eases towards the target (`diff × min(1, dt × 7)`), so position updates
never jump. Read words dim; the current sentence is brightest. When the speaker stops, no transcript
arrives and the text stands still — there is no timer in Voice Follow.

## Modes
Voice Follow (default) · Constant speed · Manual (drag the text). Switching during recording keeps the
recorder running and carries the position over. Switching away from Voice Follow closes the STT session.

## Errors and fallbacks
Not configured → browser speech recognition (labelled) → Constant speed. Connection lost → reconnect with
a fresh token, up to 3 times with backoff → Constant speed. No credits / trial expired → Constant speed.
In all cases the recording continues and the user sees a short notice.

## Timestamp synchronization
Alignment events use the recording clock (starts with `MediaRecorder.start`, excludes pauses). Scribe
word timestamps are relative to the STT session; the session starts slightly after the recorder and
restarts on reconnect or mode change, so an offset per session must be stored to map them onto the
recording timeline. **Not implemented yet:** word timestamps are received (`onWords`) but not persisted.
Until this is validated, the editing pipeline should re-transcribe the final take.

## Metadata for editing (planned use)
Stored per take today: mode, STT provider, number of alignment events, word reached, total words,
reconnects. Planned: full event list, transcript with timestamps, hook/CTA boundaries, repeats, skipped
passages, long pauses. Low alignment confidence is never by itself a reason to cut speech.

## Cost
Reserve credits at session start (estimate from script length), settle by actual minutes at stop
(`realtime_stt`, 0.15 credits/min, placeholder provider cost $0.007/min — unverified). See AI_USAGE.md.

## Test results
**Automated (simulated transcript streams, `align.test.ts`, 21 tests — all pass):** exact reading;
word-by-word monotonic advance; silence; fillers; skipped words; repeated sentence; skipped sentence;
paraphrase and recovery; long off-script detour and recovery; no jump on a single shared word; revised
partials; digits vs spoken numbers; manual seek; event log. Language cases: EN, ES, DE (ß/ue, inflection),
PL (case endings), FR (apostrophes, accents).

**Browser (headless Chromium, fake devices):** recording with mode switches works; Constant speed scrolls;
without a key the UI falls back as designed.

**Not measured:** real latency between speech and text movement, wrong-jump rate, recognition quality per
language, behaviour on iOS Safari / Android Chrome. These need a deployment with a key and real devices.

## How to test on your phone
1. Deploy (HTTPS is required for camera access) with `ELEVENLABS_API_KEY` set.
2. Open `/<locale>/signup` in Safari (iOS) or Chrome (Android), finish onboarding, record the first script.
3. Check: read at your own pace, pause for a few seconds, repeat a sentence, skip a word, skip a sentence,
   rephrase slightly. Note any jump or lag, with language and device.

## Open tuning questions for the first live test
VAD silence threshold (0.5 s); whether `keyterms` from the script improve names; whether
`filter_background_audio` helps in noisy rooms; chunk size vs latency; iOS AudioContext sample rate.
