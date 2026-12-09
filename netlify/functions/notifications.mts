import { authenticate } from "../../src/cloud/server";
import { env } from "../../src/cloud/env";
import {
  subscriptions,
  validSubscription,
  sendPush,
} from "../../src/cloud/push";
export default async (req: Request) => {
  try {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const text = await req.text();
    if (text.length > 5000) throw Error("Pedido inválido.");
    const body = JSON.parse(text),
      { db, state, user, auth, revision } = await authenticate(req);
    const publicKey = env("VAPID_PUBLIC_KEY");
    if (body.operation === "config")
      return Response.json(
        { publicKey },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (body.operation === "test") {
      const result = await sendPush(
        user,
        "Rocha Engenharia",
        "Notificações ativadas. Os alertas preventivos aparecerão aqui.",
        "test",
      );
      return Response.json(result);
    }
    if (body.operation !== "subscribe" && body.operation !== "unsubscribe")
      throw Error("Operação inválida.");
    const sub = validSubscription(body.subscription),
      saved = subscriptions(user).filter((s) => s.endpoint !== sub.endpoint);
    if (body.operation === "subscribe") {
      if (saved.length >= 5) saved.shift();
      saved.push(sub);
    }
    const next = structuredClone(state);
    if (body.operation === "subscribe")
      for (const other of next.users)
        if (other.id !== user.id)
          other.pushSubscriptions = JSON.stringify(
            subscriptions(other).filter((s) => s.endpoint !== sub.endpoint),
          );
    next.users.find((u) => u.id === user.id)!.pushSubscriptions =
      JSON.stringify(saved);
    const { error } = await db.rpc("rocha_commit", {
      expected_revision: revision,
      next_data: next,
      actor_id: auth.id,
      action_name: "notifications:" + body.operation,
    });
    if (error)
      return Response.json(
        { error: "Os dados mudaram. Tente ativar novamente." },
        { status: 409 },
      );
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return Response.json(
      { error: (e as Error).message },
      { status: (e as Error).message.startsWith("AUTH:") ? 401 : 400 },
    );
  }
};
