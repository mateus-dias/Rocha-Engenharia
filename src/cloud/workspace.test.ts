import { describe, it, expect, vi, beforeEach } from "vitest";
import { seed } from "../domain/seed";
import { accessibleState } from "../domain/access";
const auth = vi.hoisted(() => ({ authenticate: vi.fn() }));
vi.mock("./server", () => auth);
import handler from "../../netlify/functions/workspace.mts";
let state: ReturnType<typeof seed>, db: { rpc: ReturnType<typeof vi.fn> };
beforeEach(() => {
  state = seed();
  db = { rpc: vi.fn().mockResolvedValue({ data: 2, error: null }) };
  auth.authenticate.mockResolvedValue({
    state,
    user: state.users.find((u) => u.role === "Administrador"),
    auth: { id: "auth-admin" },
    revision: 1,
    db,
  });
});
const request = (body: unknown) =>
  new Request("https://example.test/.netlify/functions/workspace", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer test",
    },
    body: JSON.stringify(body),
  });
describe("API de operações", () => {
  it("recusa autenticação inválida antes de ler ou gravar", async () => {
    auth.authenticate.mockRejectedValue(Error("AUTH: sessão inválida."));
    const r = await handler(request({ operation: "load" }));
    expect(r.status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("recusa gravação baseada em versão antiga", async () => {
    const r = await handler(
      request({
        operation: "save",
        revision: 0,
        kind: "works",
        row: { id: "", name: "Stale" },
      }),
    );
    expect(r.status).toBe(409);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("não confia em permissões enviadas pelo navegador", async () => {
    auth.authenticate.mockResolvedValue({
      state,
      user: { id: "v", name: "v", role: "Visualizador" },
      auth: { id: "v" },
      revision: 1,
      db,
    });
    const r = await handler(
      request({
        operation: "delete",
        revision: 1,
        kind: "works",
        row: state.works[0],
        user: { role: "Administrador" },
      }),
    );
    expect(r.status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("cliente recebe somente os registros de obras autorizadas e não recebe senhas", async () => {
    const user = {
      id: "v",
      name: "v",
      role: "Cliente",
      status: "Ativo",
      workIds: state.works[0].id,
    };
    state.users.push(user);
    auth.authenticate.mockResolvedValue({
      state,
      user,
      auth: { id: "v" },
      revision: 1,
      db,
    });
    const r = await handler(request({ operation: "load" }));
    const b = await r.json();
    expect(b.state.works).toHaveLength(1);
    expect(b.state.contacts).toHaveLength(0);
    expect(JSON.stringify(b)).not.toContain("Rocha@2026");
  });
  it("edição não pode mover registro estrangeiro para uma obra autorizada", async () => {
    const user = {
      id: "v",
      name: "v",
      role: "Engenheiro",
      workIds: state.works[0].id,
      permissions: "services.edit",
    };
    auth.authenticate.mockResolvedValue({
      state,
      user,
      auth: { id: "v" },
      revision: 1,
      db,
    });
    const foreign = state.services.find((s) => s.workId !== state.works[0].id)!;
    const r = await handler(
      request({
        operation: "save",
        revision: 1,
        kind: "services",
        row: { ...foreign, workId: state.works[0].id },
      }),
    );
    expect(r.status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("grava transação validada com ator derivado da autenticação e revisão", async () => {
    const r = await handler(
      request({
        operation: "save",
        revision: 1,
        kind: "works",
        row: { ...state.works[0], name: "Atualizada" },
        actor_id: "falso",
      }),
    );
    expect(r.status).toBe(200);
    expect(db.rpc.mock.calls[0][1].actor_id).toBe("auth-admin");
    expect(db.rpc.mock.calls[0][1].expected_revision).toBe(1);
  });
  it("backup completo é exclusivo do administrador", async () => {
    const user = {
      id: "v",
      name: "v",
      role: "Gestor",
      permissions: "settings",
    };
    auth.authenticate.mockResolvedValue({
      state,
      user,
      auth: { id: "v" },
      revision: 1,
      db,
    });
    const r = await handler(
      request({ operation: "replace", revision: 1, state }),
    );
    expect(r.status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("não aceita senha de autenticação no cadastro de usuário", async () => {
    const r = await handler(
      request({
        operation: "save",
        revision: 1,
        kind: "users",
        row: { ...state.users[0], password: "NovaSenha" },
      }),
    );
    expect(r.status).toBe(400);
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("responde falha quando o banco rejeita conflito, sem sucesso otimista", async () => {
    db.rpc.mockResolvedValue({
      data: null,
      error: { message: "revision_conflict" },
    });
    const r = await handler(
      request({
        operation: "save",
        revision: 1,
        kind: "works",
        row: state.works[0],
      }),
    );
    expect(r.status).toBe(400);
    expect((await r.json()).error).toContain("Atualize");
  });
});
