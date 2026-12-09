import { chromium as playwright } from "@playwright/test";
import chromium from "@sparticuz/chromium";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const origin = process.env.TEST_URL || "http://127.0.0.1:4193";
const server = process.env.TEST_URL
  ? null
  : (await import("node:http")).createServer(async (req, res) => {
      const path = (await import("node:path")).resolve(
        process.env.TEST_DIST || "dist-demo",
        "." + new URL(req.url, origin).pathname,
      );
      try {
        const data = await (await import("node:fs/promises")).readFile(path);
        const ext = path.split(".").pop();
        res.setHeader(
          "Content-Type",
          {
            js: "application/javascript",
            css: "text/css",
            png: "image/png",
            webmanifest: "application/manifest+json",
            html: "text/html",
          }[ext] || "application/octet-stream",
        );
        res.end(data);
      } catch {
        res.setHeader("Content-Type", "text/html");
        res.end(
          await (
            await import("node:fs/promises")
          ).readFile((process.env.TEST_DIST || "dist-demo") + "/index.html"),
        );
      }
    });
if (server) await new Promise((r) => server.listen(4193, "127.0.0.1", r));
await mkdir("test-results", { recursive: true });
const browser = await playwright.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const checks = [];
const ok = (s) => {
  checks.push(s);
  console.log("OK", s);
};
try {
  await page.goto(origin);
  await page
    .getByRole("button", { name: "Preencher acesso demonstrativo" })
    .click();
  await page.getByRole("button", { name: "Entrar no sistema" }).click();
  await page.getByRole("link", { name: "Obras", exact: true }).click();
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await page.getByLabel(/^Nome da obra/).fill("Obra de validação integrada");
  await page.getByLabel(/^Cliente/).fill("Cliente teste");
  await page.getByLabel(/^Início previsto/).fill("2026-12-01");
  await page.getByLabel(/^Conclusão prevista/).fill("2027-12-01");
  await page.getByLabel(/^Valor \(R/).fill("2485000.00");
  await page
    .getByRole("button", { name: "Salvar alterações", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  ok("Obra cadastrada pelo formulário com valor e datas do cenário reportado");
  await page.getByRole("link", { name: "Almoxarifado", exact: true }).click();
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await page
    .getByLabel(/^Obra/)
    .selectOption({ label: "Obra de validação integrada" });
  await page.getByLabel(/^Material/).fill("Aço CA-50");
  await page.getByLabel(/^Saldo físico/).fill("200");
  await page.getByLabel(/^Unidade/).fill("kg");
  await page.getByLabel(/^Prazo de entrega/).fill("6");
  await page
    .getByRole("button", { name: "Salvar alterações", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  ok("Saldo do almoxarifado gravado");
  await page
    .getByRole("link", { name: "Serviços e etapas", exact: true })
    .click();
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await page
    .getByLabel(/^Obra/)
    .selectOption({ label: "Obra de validação integrada" });
  await page.getByLabel(/^Nome do serviço/).fill("Laje de validação");
  await page.getByLabel(/^Início previsto/).fill("2026-12-20");
  await page.getByLabel(/^Conclusão prevista/).fill("2026-12-21");
  await page
    .getByLabel(/^Composição de materiais/)
    .fill("Aço CA-50 | 4200 | kg");
  await page
    .getByRole("button", { name: "Salvar alterações", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByRole("link", { name: "Cronograma", exact: true }).click();
  await page.getByLabel(/Antecedência/).selectOption("30");
  assert.match(
    await page.locator("body").innerText(),
    /necessidade estimada de compra 4000/,
  );
  ok("Cronograma cruza composição, saldo 200kg e demanda 4200kg");
  await page.getByRole("link", { name: "Assistente", exact: true }).click();
  await page
    .getByLabel("Mensagem ao assistente")
    .fill("Quais materiais comprar nos próximos 30 dias?");
  await page
    .getByRole("button", { name: "Enviar mensagem", exact: true })
    .click();
  await page.getByText(/necessidade estimada de compra 4000/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.screenshot({ path: "test-results/planejamento-mobile.png" });
  assert.deepEqual(errors, []);
  ok("Mesmo planejamento no chat e sem overflow no celular");
} finally {
  await browser.close();
  if (server) server.close();
}
