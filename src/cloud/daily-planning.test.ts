import { vi, it, expect } from "vitest";
import { seed } from "../domain/seed";
const mocks = vi.hoisted(() => ({
  serviceClient: vi.fn(),
  sendPush: vi.fn().mockResolvedValue({ sent: 1, failed: 0 }),
}));
vi.mock("./server", () => ({ serviceClient: mocks.serviceClient }));
vi.mock("./push", () => ({
  sendPush: mocks.sendPush,
  subscriptions: () => [],
}));
import run from "../../netlify/functions/daily-planning.mts";
it("analisa no servidor, registra histórico por obra e não duplica o mesmo dia", async () => {
  let state = seed();
  let revision = 1;
  const db = {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { data: state, revision },
            error: null,
          }),
        }),
      }),
    }),
    rpc: vi.fn(async (_name: string, args: { next_data: typeof state }) => {
      state = args.next_data;
      revision++;
      return { error: null };
    }),
  };
  mocks.serviceClient.mockReturnValue(db);
  await run();
  expect(state.history.some((h) => h.agentReport)).toBe(true);
  expect(db.rpc).toHaveBeenCalledTimes(1);
  await run();
  expect(db.rpc).toHaveBeenCalledTimes(1);
});
it("refaz a análise com o estado atual quando outra gravação vence o CAS", async () => {
  let state = seed(),
    revision = 1,
    attempts = 0;
  const db = {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { data: state, revision },
            error: null,
          }),
        }),
      }),
    }),
    rpc: vi.fn(async (_name: string, args: { next_data: typeof state }) => {
      attempts++;
      if (attempts === 1) {
        state.works[0].name = "Alteração concorrente preservada";
        revision++;
        return { error: { message: "revision_conflict" } };
      }
      state = args.next_data;
      return { error: null };
    }),
  };
  mocks.serviceClient.mockReturnValue(db);
  await run();
  expect(db.rpc).toHaveBeenCalledTimes(2);
  expect(state.works[0].name).toBe("Alteração concorrente preservada");
});
