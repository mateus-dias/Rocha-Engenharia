import { it, expect } from "vitest";
import { validSubscription } from "./push";
import { accessibleState } from "../domain/access";
import { seed } from "../domain/seed";
it("aceita apenas serviços de push oficiais, impedindo SSRF", () => {
  const s = {
    endpoint: "https://fcm.googleapis.com/test",
    keys: { auth: "auth", p256dh: "pub" },
  };
  expect(validSubscription(s).endpoint).toBe(s.endpoint);
  for (const endpoint of [
    "http://fcm.googleapis.com/x",
    "https://127.0.0.1/x",
    "https://fcm.googleapis.com.evil.test/x",
    "https://example.com/x",
  ])
    expect(() => validSubscription({ ...s, endpoint })).toThrow();
});
it("não entrega assinaturas e chaves de push no estado público", () => {
  const s = seed(),
    u = s.users[0];
  u.pushSubscriptions = "segredo";
  expect(accessibleState(s, u).users.every((u) => !u.pushSubscriptions)).toBe(
    true,
  );
});
