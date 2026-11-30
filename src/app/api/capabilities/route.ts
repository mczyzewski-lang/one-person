import { json } from "@/lib/server/guard";

/** Which integrations are configured on this server. Booleans only — never secrets. */
export async function GET() {
  return json({
    stt: !!process.env.ELEVENLABS_API_KEY,
    tts: !!process.env.ELEVENLABS_API_KEY && !!process.env.ELEVENLABS_TTS_VOICE_ID,
    social: !!process.env.UPLOAD_POST_API_KEY,
    ai: !!process.env.ANTHROPIC_API_KEY || !!process.env.OPENAI_API_KEY,
    database: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
}
