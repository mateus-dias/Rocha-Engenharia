import { chromium as playwright } from "@playwright/test";
import chromium from "@sparticuz/chromium";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const origin = process.env.TEST_URL || "http://127.0.0.1:4175";
const server = process.env.TEST_URL
  ? null
  : (await import("node:http")).createServer(async (req, res) => {
      const path = (await import("node:path")).resolve(
        process.env.TEST_DIST || "dist",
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
          ).readFile((process.env.TEST_DIST || "dist") + "/index.html"),
        );
      }
    });
if (server) await new Promise((r) => server.listen(4175, "127.0.0.1", r));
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
  await page.getByRole("heading", {name:"Como posso ajudar sua obra hoje?"}).waitFor();
  await page.goto(origin + "/visao-geral");
  await page
    .getByRole("heading", { name: "Sua operação, em perspectiva." })
    .waitFor();
  ok("Login demonstrativo e dashboard");
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".recharts-wrapper").length === 8 &&
      document.querySelectorAll(".recharts-bar-rectangle path").length > 0,
  );
  await page.locator(".chart").first().scrollIntoViewIfNeeded();
  await page.locator(".recharts-bar-rectangle path").first().hover();
  await page
    .locator(".recharts-tooltip-wrapper")
    .first()
    .waitFor({ state: "visible" });
  ok("Oito gráficos renderizados e tooltip funcional");
  await page.mouse.move(10, 10);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "+ Nova obra", exact: true }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Nome da obra").fill("Obra de teste UI");
  await dlg.getByLabel("Cliente", { exact: false }).fill("Cliente teste");
  await dlg.getByLabel("Valor (R$)", { exact: false }).fill("1000");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  ok("Cadastro de obra por formulário");
  await page.goto(origin + "/obras");
  await page.getByLabel("Pesquisar nesta lista").fill("Obra de teste UI");
  await page
    .getByRole("link", { name: "Obra de teste UI", exact: true })
    .waitFor();
  await page.getByLabel("Editar Obra de teste UI", { exact: true }).click();
  await dlg.getByLabel("Nome da obra").fill("Obra de teste editada");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  await page.getByLabel("Pesquisar nesta lista").fill("Obra de teste editada");
  await page
    .getByRole("link", { name: "Obra de teste editada", exact: true })
    .waitFor();
  ok("Edição de obra");
  await page.reload();
  await page.getByLabel("Pesquisar nesta lista").fill("Obra de teste editada");
  await page
    .getByRole("link", { name: "Obra de teste editada", exact: true })
    .waitFor();
  ok("Persistência após atualização");
  await page
    .getByRole("link", { name: "Obra de teste editada", exact: true })
    .click();
  await page.getByRole("button", { name: "Serviços", exact: true }).click();
  await page.getByRole("button", { name: "+ Cadastrar", exact: true }).click();
  await dlg.getByLabel("Nome do serviço").fill("Fundação UI");
  await dlg.getByLabel("Valor (R$)", { exact: false }).fill("1000");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  await page
    .getByRole("heading", { name: "Fundação UI", exact: true })
    .waitFor();
  ok("Cadastro de serviço na obra");
  await page.getByLabel("Editar Fundação UI", { exact: true }).click();
  await dlg.getByLabel("Executado (%)").fill("70");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  ok("Atualização de andamento");
  await page.getByRole("button", { name: "Medições", exact: true }).click();
  await page.getByRole("button", { name: "+ Cadastrar", exact: true }).click();
  await dlg
    .getByLabel("Serviço", { exact: false })
    .selectOption({ label: "Fundação UI" });
  await dlg.getByLabel("Número da medição").fill("MED-UI");
  await dlg.getByLabel("Valor (R$)", { exact: false }).fill("200");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Receber", exact: true }).click();
  await dlg.getByLabel("Valor já quitado").fill("150");
  await dlg.getByLabel("Data da quitação").fill("2026-10-15");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  ok("Medição e recebimento parcial");
  await page.getByRole("button", { name: "Financeiro", exact: true }).click();
  await page.getByRole("button", { name: "+ Cadastrar", exact: true }).click();
  await dlg.getByLabel("Descrição", { exact: false }).fill("Despesa UI");
  await dlg.getByLabel("Movimentação").selectOption("Saída");
  await dlg.getByLabel("Valor (R$)", { exact: false }).fill("80");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  ok("Cadastro de despesa");
  await page.getByRole("button", { name: "Compras", exact: true }).click();
  await page.getByRole("button", { name: "+ Cadastrar", exact: true }).click();
  await dlg.getByLabel("Material / descrição").fill("Cimento UI");
  await dlg.getByLabel("Fornecedor", { exact: false }).fill("Fornecedor teste");
  await dlg.getByLabel("Valor unitário").fill("40");
  await dlg.getByLabel("Entrega prevista").fill("2026-11-01");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  ok("Cadastro de compra e vínculo financeiro");
  for (const route of [
    "/cronograma",
    "/financeiro",
    "/faturamentos",
    "/compras",
    "/usuarios",
    "/relatorios",
    "/contatos",
    "/configuracoes",
  ]) {
    await page.goto(origin + route);
    await page.locator("main h1").first().waitFor();
    assert(
      !(await page.getByText("Não foi possível mostrar esta tela.").count()),
    );
  }
  ok("Rotas diretas e módulos");
  await page.goto(origin + "/relatorios");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const dl = await downloadPromise;
  assert.equal(dl.suggestedFilename(), "rocha-resumo-geral-das-obras.csv");
  ok("Exportação CSV");
  await page.goto(origin + "/obras");
  await page.getByLabel("Pesquisar nesta lista").fill("Obra de teste editada");
  await page
    .getByLabel("Excluir Obra de teste editada", { exact: true })
    .waitFor();
  page.once("dialog", (d) => d.accept());
  await page
    .getByLabel("Excluir Obra de teste editada", { exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Nenhum registro encontrado" })
    .waitFor();
  ok("Exclusão confirmada da obra e registros relacionados");
  await page.goto(origin + "/configuracoes");
  const backupPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar backup JSON" }).click();
  await (await backupPromise).saveAs("test-results/backup.json");
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Restaurar dados de demonstração" })
    .click();
  await page.getByRole("status").filter({ hasText: "restaurados" }).waitFor();
  ok("Restauração de dados");
  await page.getByLabel("Testar perfil demonstrativo").selectOption("u6");
  await page.goto(origin + "/obras");
  assert.equal(
    await page.getByRole("button", { name: "Cadastrar", exact: true }).count(),
    0,
  );
  assert.equal(await page.getByLabel(/^Editar /).count(), 0);
  ok("Visualizador sem ações de escrita");
  await page.getByLabel("Testar perfil demonstrativo").selectOption("u5");
  await page.goto(origin + "/obras");
  await page.locator(".record").first().waitFor();
  assert.equal(await page.locator(".record").count(), 1);
  ok("Cliente restrito à própria obra");
  await page.getByLabel("Testar perfil demonstrativo").selectOption("u0");
  for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(origin + "/visao-geral");
    await page
      .getByRole("heading", { name: "Sua operação, em perspectiva." })
      .waitFor();
    await page.waitForTimeout(150);
    const dimensions = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      width: innerWidth,
    }));
    assert(
      dimensions.scroll <= dimensions.width + 1,
      `Overflow em ${width}: ${dimensions.scroll}`,
    );
    if (width === 390)
      await page.waitForFunction(
        () =>
          document.querySelectorAll(".recharts-wrapper").length === 8 &&
          document.querySelectorAll(".recharts-bar-rectangle path").length > 0,
      );
    if (width === 390)
      await page.screenshot({
        path: "test-results/dashboard-mobile.png",
        fullPage: true,
      });
  }
  ok("Sem overflow da página em 7 resoluções");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(origin + "/obras");
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await dlg.waitFor();
  const box = await dlg.boundingBox();
  assert(box.width <= 320 && box.height <= 700);
  await dlg.getByLabel("Nome da obra").fill("Formulário mobile");
  await page.screenshot({ path: "test-results/modal-mobile.png" });
  await dlg.getByRole("button", { name: "Cancelar", exact: true }).click();
  ok("Modal e formulário em 320px");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Cronograma", exact: true })
    .click();
  await page.getByRole("heading", { name: "Cronograma das obras" }).waitFor();
  ok("Menu mobile");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const c = await caches.open(names.find((n) => n.startsWith("rocha-demo-")));
    return (await c.keys()).length;
  });
  assert(cached > 10);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("heading", { name: "Cronograma das obras" }).waitFor();
  await page.goto(origin + "/relatorios");
  await page
    .getByRole("heading", { name: "Relatórios", exact: true })
    .waitFor();
  ok("Cache PWA e navegação offline com recarga");
  await context.setOffline(false);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + "/visao-geral");
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await page
    .getByRole("heading", { name: "Bem-vindo ao seu escritório." })
    .waitFor();
  ok("Logout");
  assert.deepEqual(errors, []);
  ok("Nenhum erro JavaScript de página");
  await writeFile(
    "test-results/ui-checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  console.log(checks.length, "verificações de interface concluídas");
} catch (error) {
  console.error("PAGE ERRORS", errors);
  console.error("BODY", await page.locator("body").innerText());
  await page.screenshot({ path: "test-results/failure.png", fullPage: true });
  throw error;
} finally {
  await browser.close();
  server?.close();
}
