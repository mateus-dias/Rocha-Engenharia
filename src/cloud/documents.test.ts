import { it, expect, vi } from "vitest";
import { seed } from "../domain/seed";
import { expiry, reminder, similar, docAnswer } from "../domain/documents";
import { accessibleState } from "../domain/access";
import { changeDocs, decode, storage } from "./documents";
function setup() {
  const state = seed(),
    user = state.users[0],
    upload = vi.fn(async () => ({ error: null }));
  const ctx = {
    state,
    user,
    db: {
      storage: {
        getBucket: async () => ({ data: { public: false } }),
        from: () => ({ upload }),
      },
    },
  } as unknown as Parameters<typeof changeDocs>[0];
  const body = {
    workId: state.works[0].id,
    task: "save",
    raw: Buffer.from("%PDF-1.7 sample").toString("base64"),
    data: {
      name: "Aço",
      cnpj: "",
      date: "2026-12-01",
      number: "1842",
      kind: "",
      ref: "",
      products: "aço",
      amount: 350000,
    },
  };
  return { ctx, body, upload };
}
it("arquiva apenas metadados, detecta repetição e consulta a nota", async () => {
  const { ctx, body, upload } = setup();
  const { next } = await changeDocs(ctx, body);
  expect(JSON.stringify(next)).not.toContain(body.raw);
  ctx.state = next;
  expect(docAnswer("notas fiscais 1842", next)?.text).toContain("3.500,00");
  expect(
    similar(next.documents![0], { ...next.documents![0], hash: "b" }),
  ).toBe(true);
  await expect(changeDocs(ctx, body)).rejects.toThrow(/já foi/);
  expect(upload).toHaveBeenCalledTimes(1);
  ctx.user = {
    ...ctx.user,
    role: "Cliente",
    workIds: "outra",
    permissions: "",
  };
  expect(accessibleState(next, ctx.user).documents).toEqual([]);
  await expect(changeDocs(ctx, body)).rejects.toThrow(/acesso/);
});
it("recusa vínculo indevido, formato desconhecido e bucket público", async () => {
  const { ctx, body, upload } = setup();
  body.data.kind = "purchases";
  body.data.ref = "inexistente";
  await expect(changeDocs(ctx, body)).rejects.toThrow(/mesma obra/);
  expect(upload).not.toHaveBeenCalled();
  expect(() => decode("aGVsbG8=")).toThrow();
  vi.spyOn(ctx.db.storage, "getBucket").mockResolvedValue({
    data: { public: true },
    error: null,
  } as never);
  await expect(storage(ctx)).rejects.toThrow(/privado/);
});
it("calcula fim de mês e avisos sem remover automaticamente", async () => {
  const { ctx, body } = setup();
  const { next } = await changeDocs(ctx, body);
  const w = next.works[0];
  w.realEnd = "2024-08-31";
  w.status = "Concluída";
  w.docMonths = 6;
  expect(expiry(w)).toBe("2025-02-28");
  expect(reminder(w, next.documents!, "2025-02-21")?.days).toBe(7);
  ctx.state = next;
  const req = {
    task: "remove",
    workId: w.id,
    id: next.documents![0].id,
    confirm: true,
  };
  w.docMonths = -1;
  await expect(changeDocs(ctx, req)).rejects.toThrow(/prazo/);
  w.docMonths = 0;
  const result = await changeDocs(ctx, req);
  expect(result.remove).toBe(next.documents![0].path);
  expect(result.next.entries).toEqual(next.entries);
});
