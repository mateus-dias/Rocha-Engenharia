import * as webpush from "web-push";
import { env } from "./env";
import type { Row } from "../domain/models";
export function validSubscription(input: unknown): webpush.PushSubscription {
  const s = input as webpush.PushSubscription;
  if (
    !s ||
    typeof s.endpoint !== "string" ||
    s.endpoint.length > 1500 ||
    !s.keys ||
    typeof s.keys.auth !== "string" ||
    typeof s.keys.p256dh !== "string" ||
    s.keys.auth.length > 200 ||
    s.keys.p256dh.length > 300
  )
    throw Error("Assinatura de notificação inválida.");
  const u = new URL(s.endpoint);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|web\.push\.apple\.com)$/.test(
      u.hostname,
    )
  )
    throw Error("Serviço de notificações não permitido.");
  return {
    endpoint: s.endpoint,
    keys: { auth: s.keys.auth, p256dh: s.keys.p256dh },
  };
}
export function subscriptions(user: Row): webpush.PushSubscription[] {
  try {
    return JSON.parse(String(user.pushSubscriptions || "[]")).map(
      validSubscription,
    );
  } catch {
    return [];
  }
}
export async function sendPush(
  user: Row,
  title: string,
  body: string,
  tag: string,
) {
  const publicKey = env("VAPID_PUBLIC_KEY"),
    privateKey = env("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey)
    throw Error("Notificações ainda não configuradas.");
  let sent = 0,
    failed = 0;
  for (const sub of subscriptions(user))
    try {
      await webpush.sendNotification(
        sub,
        JSON.stringify({ title, body, tag, url: "/cronograma" }),
        {
          TTL: 86400,
          timeout: 5000,
          vapidDetails: {
            subject: "https://rochaengenharia.netlify.app/",
            publicKey,
            privateKey,
          },
        },
      );
      sent++;
    } catch {
      failed++;
    }
  return { sent, failed };
}
