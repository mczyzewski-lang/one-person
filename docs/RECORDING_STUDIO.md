# Recording Studio

One responsive implementation: `src/components/studio/Recorder.tsx` + `PrompterView.tsx`, route
`/[locale]/app/record?ids=<id>[,<id>…]`. On phones it fills the screen; on desktop it is a centered
9:16 stage. Projects, scripts and takes are shared between devices once the workspace is server-side
(today the demo workspace is per browser).

## Flow
permission → ready → countdown (3-2-1) → recording → review (Accept / Retake / Download) → next script or
session summary. Several ids = **Batch Recording** with "Script n of N".

## Layout
- Full-screen front camera preview (mirrored for the selfie camera; the recording itself is not mirrored).
- Teleprompter overlay at the **top**, directly under the camera lens; the line being read is the first
  visible line. Adjustable: text size, width, background opacity, vertical position, constant speed.
- Bottom: status chip, microphone level, script progress, mode switch (Voice Follow / Constant speed /
  Manual), large record button, pause, switch camera.
- Desktop: camera and microphone selection in the settings sheet when several devices exist.

The prompter is a DOM overlay. `MediaRecorder` records the camera `MediaStream`, so the prompter can
never appear in the video. (Verified in the browser test: the recorded file plays back as plain camera
video.)

## Recording
- `getUserMedia` (1920×1080 ideal, `facingMode`), audio with echo cancellation and noise suppression.
- `MediaRecorder` with the first supported type of: mp4 (H.264/AAC), mp4, webm VP9, webm VP8, webm.
  Chunks every second; 5 Mbit/s target.
- Pause/resume supported; the clock excludes paused time.
- Screen wake lock while the studio is open.
- Takes are stored in IndexedDB (demo). If storing fails, the user is told to download immediately.

## Question + Answer
The question is shown as a card above the prompter. With TTS configured, "Play question" plays the AI
voice **before** recording starts; speech recognition is not running then, and the question audio is
never played during recording — so it cannot move the prompter or be captured twice. The user can
answer from the prompter or "in my own words" (prompter hidden). Merging the question audio into the
final video belongs to the editing pipeline (not built).

## Reliability and fallbacks
| Situation | Behaviour |
|---|---|
| No `MediaRecorder` / `getUserMedia` | "Upload a video instead" (`<input capture>`), film with the camera app |
| In-app browser (Instagram, TikTok, Facebook, LinkedIn) | Instruction to open in the system browser + copy link |
| Permission denied / no device | Specific message and how to fix it |
| Voice follow not configured | Browser speech recognition (labelled) or Constant speed |
| Voice follow connection lost | Auto-reconnect ×3, then Constant speed; **recording continues** |
| Not enough credits / trial expired | Constant speed with a notice; recording continues |
| Storage failure | Download prompt |

## Tested in this iteration (headless Chromium with a fake camera/microphone)
Signup → onboarding → studio → countdown → 5.7 s recording → switch Voice → Constant → Manual during
recording (recorder kept running) → review (video metadata loaded) → accept → stored in IndexedDB →
item status "Recorded" → download available.

## Not tested yet — required before the studio is called done
- iOS Safari and Android Chrome on real devices (orientation, memory limits on long takes, mp4 output,
  wake lock, interruption by calls/notifications, backgrounding).
- Real microphone with ElevenLabs Scribe v2 Realtime.
- In-app browsers.

## Known gaps
- Desktop webcams record 16:9; the 9:16 crop is a preview. Cropping/reframing belongs to editing.
- No resumable upload yet (no server storage). No segment-level retake; a retake repeats the script.
- A reload during recording loses the current take (chunks are in memory); periodic chunk persistence is planned.
- Orientation lock is not enforced; landscape works but is not designed.
