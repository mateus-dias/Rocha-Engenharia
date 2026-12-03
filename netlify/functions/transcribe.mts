import { env } from "../../src/cloud/env";
import { authenticate } from "../../src/cloud/server";
export default async (req: Request) => {
  try {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const { db, auth } = await authenticate(req);
    if (
      !String(env("AI_FREE_PROVIDERS") || "")
        .split(",")
        .includes("groq") ||
      !env("GROQ_API_KEY")
    )
      throw Error("Transcrição externa não habilitada.");
    if (Number(req.headers.get("content-length") || 0) > 3_200_000)
      throw Error("Áudio muito grande.");
    const input = await req.formData(),
      audio = input.get("audio");
    if (!(audio instanceof File) || audio.size > 3_000_000 || audio.size < 100)
      throw Error("Áudio inválido ou acima de 3 MB.");
    const { data, error } = await db.rpc("rocha_ai_quota", {
      actor_id: auth.id,
    });
    if (error || !data)
      throw Error("Limite de transcrição atingido. Tente depois ou digite.");
    const form = new FormData();
    form.append("file", audio);
    form.append(
      "model",
      env("GROQ_TRANSCRIBE_MODEL") || "whisper-large-v3-turbo",
    );
    form.append("language", "pt");
    form.append("response_format", "json");
    const res = await fetch(
      "https://api.groq.com/openai/v1/audio/transcriptions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${env("GROQ_API_KEY")}` },
        body: form,
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!res.ok) throw Error("Transcrição indisponível ou cota atingida.");
    const result = await res.json();
    if (typeof result.text !== "string" || result.text.length > 6000)
      throw Error("Transcrição inválida.");
    return Response.json(
      { text: result.text },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
};
