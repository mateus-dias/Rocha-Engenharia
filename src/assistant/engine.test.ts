import { describe, it, expect } from "vitest";
import { seed } from "../domain/seed";
import { accessibleState } from "../domain/access";
import { localAnswer, prepareAction, brNumber, modelContext } from "./engine";
const setup = () => {
  const state = seed();
  return { state, admin: state.users.find((u) => u.role === "Administrador")! };
};
describe("Assistente Rocha", () => {
  it("calcula dados reais sem consultar IA", () => {
    const { state, admin } = setup();
    const a = localAnswer("Resumo financeiro", state, admin);
    expect(a.text).toContain("Contratado:");
    expect(a.chart?.length).toBe(state.works.length);
    expect(a.action).toBeUndefined();
  });
  it("prepara despesa sem alterar o estado e converte reais em centavos", () => {
    const { state, admin } = setup(),
      before = JSON.stringify(state);
    const w = state.works[0];
    const a = localAnswer(
      `Cadastre uma despesa; nome=Cimento; obra=${w.name}; valor=1.234,56; vencimento=20/12/2026`,
      state,
      admin,
    );
    expect(a.action?.row.amount).toBe(123456);
    expect(a.action?.row.workId).toBe(w.id);
    expect(a.action?.row.due).toBe("2026-12-20");
    expect(a.missing).toEqual([]);
    expect(JSON.stringify(state)).toBe(before);
  });
  it("não escolhe a primeira obra sem instrução", () => {
    const { state, admin } = setup();
    const a = localAnswer(
      "Cadastre despesa; nome=Cimento; valor=250",
      state,
      admin,
    );
    expect(a.missing).toContain("workId");
  });
  it("solicita campos de obra em vez de inventar cliente ou datas", () => {
    const { state, admin } = setup();
    const a = localAnswer(
      "Cadastre obra; nome=Nova obra; valor=5000",
      state,
      admin,
    );
    expect(a.missing).toEqual(
      expect.arrayContaining(["client", "start", "end"]),
    );
  });
  it("completa proposta anterior sem gravar", () => {
    const { state, admin } = setup();
    const a = localAnswer("Cadastre obra; nome=Nova; valor=500", state, admin);
    const b = localAnswer(
      "cliente=João; inicio=01/12/2026; fim=31/12/2026",
      state,
      admin,
      a.action,
    );
    expect(b.missing).toEqual([]);
    expect(b.action?.kind).toBe("works");
    expect(b.action?.row.name).toBe("Nova");
    expect(b.action?.row.budgetDefined).toBe(false);
  });
  it("recusa escrita para visualizador mesmo com ação de modelo", () => {
    const { state } = setup();
    const viewer = {
      id: "v",
      name: "v",
      role: "Visualizador",
      status: "Ativo",
    };
    expect(() =>
      prepareAction(
        { operation: "save", kind: "works", row: { id: "", name: "Ataque" } },
        state,
        viewer,
      ),
    ).toThrow(/perfil/);
  });
  it("recusa acesso a obra de outro usuário em consulta e mutação", () => {
    const { state } = setup();
    const viewer = {
      id: "v",
      name: "v",
      role: "Cliente",
      status: "Ativo",
      workIds: state.works[0].id,
      permissions: "services.edit",
    };
    expect(accessibleState(state, viewer).works).toHaveLength(1);
    const foreign = state.services.find((s) => s.workId !== state.works[0].id)!;
    expect(() =>
      prepareAction(
        { operation: "save", kind: "services", row: { ...foreign } },
        state,
        viewer,
      ),
    ).toThrow(/acesso/);
  });
  it("não permite agentes alterar usuários ou executar ferramentas desconhecidas", () => {
    const { state, admin } = setup();
    expect(() =>
      prepareAction(
        { operation: "save", kind: "users", row: { id: "", name: "Admin" } },
        state,
        admin,
      ),
    ).toThrow();
    expect(() =>
      prepareAction(
        { operation: "sql", kind: "works", row: { id: "", name: "drop" } },
        state,
        admin,
      ),
    ).toThrow();
  });
  it("rejeita exclusão em massa ou alvo ausente", () => {
    const { state, admin } = setup();
    expect(() =>
      prepareAction(
        { operation: "delete", kind: "works", row: { id: "", name: "Todas" } },
        state,
        admin,
      ),
    ).toThrow();
  });
  it("filtra senhas, fotos, planilha original e dados de contato do contexto externo", () => {
    const { state, admin } = setup();
    state.works[0].originalBase64 = "segredo-original";
    state.works[0].email = "sigiloso@email";
    state.services[0].photos = "segredo-foto";
    const context = JSON.stringify(modelContext(state, admin));
    expect(context).not.toContain("segredo-original");
    expect(context).not.toContain("segredo-foto");
    expect(context).not.toContain("sigiloso@email");
    expect(context).not.toContain("Rocha@2026");
  });
  it("faz análise de atraso e oferece cronograma", () => {
    const { state, admin } = setup();
    state.works[0].end = "2000-01-01";
    expect(
      localAnswer("Quais obras estão atrasadas?", state, admin).links?.[0].to,
    ).toBe("/cronograma");
  });
  it("valida limites monetários e rejeita comandos numéricos executáveis", () => {
    expect(brNumber("R$ 1.234,56")).toBe(1234.56);
    expect(() => brNumber("eval(1+2)")).toThrow();
    const { state, admin } = setup();
    expect(() =>
      prepareAction(
        {
          operation: "save",
          kind: "entries",
          row: { id: "", name: "x", workId: state.works[0].id, amount: -10 },
        },
        state,
        admin,
      ),
    ).toThrow();
  });
});
