import { queryRecords } from "../../src/assistant/query";
import { env } from "../../src/cloud/env";
import { authenticate } from "../../src/cloud/server";
import {
  modelContext,
  prepareAction,
  localAnswer,
} from "../../src/assistant/engine";
import { callProvider, inspectProvider } from "../../src/assistant/providers";
export default async (req: Request) => {
  try {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const { db, state, user, auth } = await authenticate(req),
      raw = await req.text();
    if (raw.length > 48000) throw Error("Pedido muito longo.");
    const body = JSON.parse(raw);
    if (typeof body.message !== "string" || body.message.length > 6000)
      throw Error("Pedido inválido.");
    const previous = body.previous
      ? prepareAction(body.previous, state, user).action
      : undefined;
    const enabled = String(env("AI_FREE_PROVIDERS") || "")
      .split(",")
      .filter((p) => ["gemini", "groq", "openrouter"].includes(p));
    if (body.operation === "providers")
      return Response.json(
        { providers: enabled },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (body.operation === "diagnostics") {
      if (user.role !== "Administrador" || !enabled.includes(body.provider))
        throw Error(
          "Diagnóstico exclusivo do administrador para provedores habilitados.",
        );
      const quota = await db.rpc("rocha_ai_quota", { actor_id: auth.id });
      if (quota.error || !quota.data)
        throw Error("Aguarde um minuto para repetir o diagnóstico.");
      return Response.json(await inspectProvider(body.provider), {
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (!enabled.includes(body.provider) || body.consent !== true)
      throw Error(
        "Escolha um provedor habilitado e autorize o envio dos dados reduzidos.",
      );
    const { data, error } = await db.rpc("rocha_ai_quota", {
      actor_id: auth.id,
    });
    if (error || !data)
      throw Error("Limite de uso por minuto atingido. Use o motor próprio.");
    try {
      let r = await callProvider(
        body.provider,
        body.message,
        modelContext(state, user),
        previous,
        Array.isArray(body.history)
          ? body.history
              .slice(-12)
              .filter(
                (m: { role?: string; text?: string }) =>
                  ["user", "assistant"].includes(m.role || "") &&
                  typeof m.text === "string",
              )
              .map((m: { role: string; text: string }) => ({
                role: m.role,
                text: m.text.slice(0, 2000),
              }))
          : [],
      );
      const toolResults = [];
      for (let step = 0; r.read && step < 2; step++) {
        toolResults.push(queryRecords(state, user, r.read));
        const quota = await db.rpc("rocha_ai_quota", { actor_id: auth.id });
        if (quota.error || !quota.data)
          throw Error("Limite de consultas atingido. Aguarde um minuto.");
        r = await callProvider(
          body.provider,
          body.message,
          { ...modelContext(state, user), toolResults },
          previous,
        );
      }
      if (r.read)
        throw Error(
          "A consulta requer mais detalhes. Informe a obra e o registro procurado.",
        );
      const proposal = r.action ? prepareAction(r.action, state, user) : {};
      return Response.json(
        { ...r, ...proposal },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (providerError) {
      const answer = localAnswer(
        body.message,
        state,
        user,
        previous,
        body.workId,
      );
      return Response.json(
        {
          ...answer,
          text:
            `Não foi possível usar a IA: ${(providerError as Error).message} Continuei com o motor próprio.\n\n` +
            answer.text,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
  } catch (e) {
    return Response.json(
      { error: (e as Error).message },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
};
