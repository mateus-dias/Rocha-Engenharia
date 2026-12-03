import { describe, it, expect, vi, beforeEach } from "vitest";
import { seed } from "../domain/seed";
const client = vi.hoisted(() => ({
  getUser: vi.fn(),
  single: vi.fn(),
  from: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser: client.getUser },
    from: () => ({ select: () => ({ eq: () => ({ single: client.single }) }) }),
  }),
}));
import { authenticate } from "./server";
beforeEach(() => {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "test-only";
  client.getUser.mockReset();
  client.single.mockReset();
});
describe("Autenticação servidor", () => {
  it("exige bearer token", async () => {
    await expect(authenticate(new Request("https://test"))).rejects.toThrow(
      "AUTH",
    );
    expect(client.getUser).not.toHaveBeenCalled();
  });
  it("verifica token no Supabase, não apenas decodifica JWT", async () => {
    client.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "bad" },
    });
    await expect(
      authenticate(
        new Request("https://test", {
          headers: { Authorization: "Bearer forged" },
        }),
      ),
    ).rejects.toThrow("AUTH");
    expect(client.getUser).toHaveBeenCalledWith("forged");
    expect(client.single).not.toHaveBeenCalled();
  });
  it("não concede administrador por e-mail ou metadata", async () => {
    client.getUser.mockResolvedValue({
      data: {
        user: {
          id: "stranger",
          email: "mateus.dias@mateusdiastech.com.br",
          user_metadata: { role: "Administrador" },
        },
      },
      error: null,
    });
    client.single.mockResolvedValue({
      data: { data: seed(), revision: 0 },
      error: null,
    });
    await expect(
      authenticate(
        new Request("https://test", {
          headers: { Authorization: "Bearer stranger" },
        }),
      ),
    ).rejects.toThrow("não foi autorizado");
  });
  it("bloqueia perfil desativado ainda que token seja válido", async () => {
    const state = seed();
    state.users[0].status = "Inativo";
    client.getUser.mockResolvedValue({
      data: { user: { id: state.users[0].id } },
      error: null,
    });
    client.single.mockResolvedValue({
      data: { data: state, revision: 0 },
      error: null,
    });
    await expect(
      authenticate(
        new Request("https://test", {
          headers: { Authorization: "Bearer valid" },
        }),
      ),
    ).rejects.toThrow("não foi autorizado");
  });
});
