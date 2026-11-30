import { json } from "@/lib/server/guard";
import { getSetting } from "@/lib/server/settings";

/** Which integrations are configured on this server. Booleans only — never secrets. */
export async function GET() {
  const [eleven, voice, openai, uploadPost] = await Promise.all([getSetting("ELEVENLABS_API_KEY"), getSetting("ELEVENLABS_TTS_VOICE_ID"), getSetting("OPENAI_API_KEY"), getSetting("UPLOAD_POST_API_KEY")]);
  return json({ stt: !!eleven, tts: !!eleven && !!voice, social: !!uploadPost, ai: !!openai, database: !!process.env.DATABASE_URL });
}
