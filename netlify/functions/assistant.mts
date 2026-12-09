import { procurementIntent } from "../../src/assistant/procurement";
import { routeAgent } from "../../src/assistant/routing";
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
    if (!previous && procurementIntent(body.message))
      return Response.json(
        localAnswer(body.message, state, user, undefined, body.workId),
        { headers: { "Cache-Control": "no-store" } },
      );
    const history = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .filter(
            (m: { role?: string; text?: string }) =>
              ["user", "assistant"].includes(m.role || "") &&
              typeof m.text === "string",
          )
          .map((m: { role: string; text: string }) => ({
            role: m.role,
            text: m.text.slice(0, 800),
          }))
      : [];
    const context = modelContext(state, user);
    const routed = await routeAgent(enabled, async (provider, remaining) => {
      const deadline =
        Date.now() +
        Math.min(
          remaining,
          provider === "groq" ? 8000 : provider === "gemini" ? 7000 : 5000,
        );
      const invoke = async (extra: unknown) => {
        const quota = await db.rpc("rocha_ai_quota", { actor_id: auth.id });
        if (quota.error || !quota.data)
          throw Error("Cota temporariamente indisponível");
        return callProvider(
          provider,
          body.message,
          extra,
          previous,
          history,
          deadline - Date.now(),
        );
      };
      let r = await invoke(context);
      const toolResults = [];
      for (let step = 0; r.read && step < 2; step++) {
        toolResults.push(queryRecords(state, user, r.read));
        r = await invoke({ ...context, toolResults });
      }
      if (r.read) throw Error("Consulta incompleta");
      const proposal = r.action ? prepareAction(r.action, state, user) : {};
      const calculated = localAnswer(
        body.message,
        state,
        user,
        undefined,
        body.workId,
      );
      return {
        ...r,
        ...proposal,
        chart: !r.action ? calculated.chart : undefined,
        links: !r.action ? calculated.links : undefined,
        fallback: false,
      };
    });
    const answer = routed || {
      ...localAnswer(body.message, state, user, previous, body.workId),
      fallback: true,
    };
    return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json(
      { error: (e as Error).message },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
};
