import { it, expect } from "vitest";
import { routeAgent, providerOrder } from "./routing";
it("usa somente provedores configurados na ordem estável", () =>
  expect(providerOrder(["openrouter", "groq", "invalid"])).toEqual([
    "groq",
    "openrouter",
  ]));
it("troca automaticamente após falha sem repetir resposta bem sucedida", async () => {
  const calls: string[] = [];
  const result = await routeAgent(
    ["gemini", "groq", "openrouter"],
    async (p) => {
      calls.push(p);
      if (p === "groq") throw Error("429");
      return p;
    },
  );
  expect(result).toBe("gemini");
  expect(calls).toEqual(["groq", "gemini"]);
});
it("oferece fallback quando todos falham", async () =>
  expect(
    await routeAgent(["gemini", "groq"], async () => {
      throw Error("503");
    }),
  ).toBeUndefined());
it("não inicia chamadas após esgotar orçamento", async () => {
  let called = false;
  expect(
    await routeAgent(
      ["gemini"],
      async () => {
        called = true;
        return "x";
      },
      0,
    ),
  ).toBeUndefined();
  expect(called).toBe(false);
});
