import { it, expect, vi, beforeEach } from "vitest";
vi.hoisted(() => {
  vi.stubGlobal("location", { search: "" });
  vi.stubGlobal("sessionStorage", { getItem: () => null });
});
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "test" } } }),
    },
  }),
}));
import { setCloudUser, configureCloud, api } from "./client";
import { seed } from "../domain/seed";
beforeEach(() => {
  setCloudUser("");
  vi.restoreAllMocks();
});
it("renovar autenticação do mesmo usuário não zera revisão e serializa gravações", async () => {
  const s = seed();
  const revisions: number[] = [];
  let rev = 7;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opt?: RequestInit) => {
      if (url.includes("/config"))
        return Response.json({
          url: "https://example.supabase.co",
          key: "test",
        });
      const b = JSON.parse(String(opt?.body));
      revisions.push(b.revision);
      if (b.operation !== "load") rev++;
      return Response.json({ state: s, revision: rev });
    }),
  );
  await configureCloud();
  setCloudUser("user");
  await api({ operation: "load" });
  setCloudUser("user");
  await Promise.all([
    api({ operation: "save", kind: "works", row: { id: "a", name: "A" } }),
    api({ operation: "save", kind: "works", row: { id: "b", name: "B" } }),
  ]);
  expect(revisions).toEqual([0, 7, 8]);
});
it("não sobrescreve registro editado por outro dispositivo", async () => {
  const s = seed(),
    r = { ...s.works[0] };
  let count = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opt?: RequestInit) => {
      if (url.includes("/config"))
        return Response.json({
          url: "https://example.supabase.co",
          key: "test",
        });
      const b = JSON.parse(String(opt?.body));
      if (b.operation === "load") {
        count++;
        return Response.json({
          state:
            count === 1
              ? s
              : { ...s, works: [{ ...r, name: "Alterado em outro celular" }] },
          revision: count,
        });
      }
      return Response.json({ error: "Os dados mudaram" }, { status: 409 });
    }),
  );
  await configureCloud();
  setCloudUser("user");
  await api({ operation: "load" });
  await expect(
    api({
      operation: "save",
      kind: "works",
      row: { ...r, name: "Minha edição" },
    }),
  ).rejects.toThrow("Os dados mudaram");
});
