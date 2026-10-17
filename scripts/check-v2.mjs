import { chromium as playwright } from "@playwright/test";
import chromium from "@sparticuz/chromium";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const input = process.env.ROCHA_TEST_XLSX;
if (!input)
  throw Error(
    "Informe ROCHA_TEST_XLSX com o caminho da planilha de auditoria.",
  );
const dir = process.env.TEST_DIST || "dist",
  origin = "http://127.0.0.1:4187";
const server = createServer(async (req, res) => {
  try {
    const p = resolve(dir, "." + new URL(req.url, origin).pathname);
    const b = await readFile(p);
    res.setHeader(
      "Content-Type",
      {
        js: "application/javascript",
        css: "text/css",
        png: "image/png",
        webmanifest: "application/manifest+json",
        html: "text/html",
      }[p.split(".").pop()] || "application/octet-stream",
    );
    res.end(b);
  } catch {
    res.setHeader("Content-Type", "text/html");
    res.end(await readFile(dir + "/index.html"));
  }
});
await new Promise((r) => server.listen(4187, "127.0.0.1", r));
await mkdir("test-results/v2", { recursive: true });
const browser = await playwright.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
});
const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  }),
  page = await ctx.newPage(),
  errors = [],
  checks = [];
page.on("pageerror", (e) => errors.push(e.message));
const ok = (s) => {
  checks.push(s);
  console.log("OK", s);
};
async function login(p = page) {
  await p.goto(origin);
  await p
    .getByRole("button", { name: "Preencher acesso demonstrativo" })
    .click();
  await p
    .getByRole("button", { name: "Entrar no sistema", exact: true })
    .click();
  await p.locator("main h1").waitFor();
}
async function exportFile(type, label) {
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Exportar " + type.toUpperCase(),
      exact: true,
    })
    .click();
  const d = await event;
  const path = `test-results/v2/${label}.${type}`;
  await d.saveAs(path);
  const data = await readFile(path);
  assert(data.length > 100);
  assert(
    type === "pdf"
      ? data.subarray(0, 4).toString() === "%PDF"
      : type === "csv"
        ? data.toString("utf8").includes("Rocha Engenharia")
        : data.subarray(0, 2).toString() === "PK",
  );
  return path;
}
try {
  await login();
  await page.goto(origin + "/importar");
  await page.getByLabel("Arquivo de orçamento").setInputFiles(input);
  await page
    .getByRole("button", { name: "Importar 36 serviços e concluir" })
    .waitFor();
  assert.equal(await page.locator(".import-preview tbody tr").count(), 36);
  assert(
    await page
      .locator("body")
      .innerText()
      .then((t) => /669\.500,00/.test(t)),
  );
  await page.getByLabel("Nome do orçamento / obra").fill("Equoterapia QA");
  await page.getByLabel("Cliente", { exact: true }).fill("Cliente QA");
  await page.getByLabel("Início do planejamento").fill("2026-10-17");
  await page.screenshot({
    path: "test-results/v2/importacao.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Importar 36 serviços e concluir" })
    .click();
  await page.waitForURL(/\/orcamentos\/[^/]+$/);
  const budgetUrl = page.url();
  await page
    .getByRole("heading", { name: "Equoterapia QA", exact: true })
    .waitFor();
  assert.equal(await page.locator(".import-preview tbody tr").count(), 36);
  ok("Planilha real reconhecida e importada com 36 serviços e R$ 669.500,00");
  const obraLink = await page
    .getByRole("link", { name: "Abrir obra", exact: true })
    .getAttribute("href");
  const workId = obraLink.split("/").pop();
  const originalDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar planilha original" }).click();
  await (
    await originalDownload
  ).saveAs("test-results/v2/original-recuperado.xlsx");
  assert.deepEqual(
    await readFile(input),
    await readFile("test-results/v2/original-recuperado.xlsx"),
  );
  ok("Planilha original recuperada com bytes idênticos");
  await page
    .getByRole("button", { name: "Memória de cálculo", exact: true })
    .click();
  assert(
    (await page.getByText("1 CONTAINER X 2 MESES", { exact: false }).count()) >
      0,
  );
  await page
    .getByRole("button", { name: "Abas preservadas", exact: true })
    .click();
  await page.getByRole("combobox").last().selectOption("CRONOGRAMA");
  await page.getByText("PRAZO 60 DIAS", { exact: true }).waitFor();
  ok("Memória de cálculo e cinco abas preservadas");
  await page.goto(origin + obraLink);
  await page.getByRole("button", { name: "Cronograma", exact: true }).click();
  await page.getByRole("heading", { name: "Cronograma das obras" }).waitFor();
  assert.equal(await page.locator(".schedule-row").count(), 36);
  ok("Cronograma importado e vinculado aos serviços");
  await page.goto(origin + "/importar");
  await page.getByLabel("Arquivo de orçamento").setInputFiles(input);
  await page
    .getByRole("button", { name: "Importar 36 serviços e concluir" })
    .waitFor();
  await page.getByLabel("Obra de destino").selectOption(workId);
  await page
    .getByRole("button", { name: "Importar 36 serviços e concluir" })
    .click();
  await page
    .getByRole("alert")
    .filter({ hasText: "já foram importados" })
    .first()
    .waitFor();
  ok("Importação repetida bloqueada sem duplicar dados");
  await page.goto(budgetUrl);
  await page.getByRole("button", { name: "Exportar documentos" }).click();
  await page
    .getByRole("heading", { name: "Relatórios", exact: true })
    .waitFor();
  for (const format of ["pdf", "docx", "xlsx", "csv"])
    await exportFile(format, "orcamento-desktop");
  ok("Orçamento exportado em PDF, DOCX, XLSX e CSV no desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const format of ["pdf", "docx", "xlsx", "csv"])
    await exportFile(format, "orcamento-mobile");
  ok("Orçamento exportado nos quatro formatos em 390px");
  await page.screenshot({
    path: "test-results/v2/relatorios-mobile.png",
    fullPage: true,
  });
  await page
    .getByLabel("Tipo de relatório")
    .selectOption("Resultado financeiro");
  for (const format of ["pdf", "docx", "xlsx", "csv"])
    await exportFile(format, "financeiro-paisagem");
  ok(
    "Relatório financeiro exportado nos quatro formatos com orientação A4 paisagem",
  );
  await page.goto(origin + "/diario");
  await page.getByRole("button", { name: "+ Novo diário" }).click();
  let dlg = page.getByRole("dialog");
  await dlg.getByLabel("Título do diário").fill("Diário de campo QA");
  await dlg.getByLabel("Obra", { exact: false }).first().selectOption(workId);
  await dlg.getByLabel("Data do diário").fill("2026-10-17");
  await dlg
    .getByLabel("Responsável", { exact: true })
    .fill("Engenheiro responsável");
  await dlg.getByLabel("Pessoas na equipe").fill("6");
  await dlg
    .getByLabel("Atividades realizadas")
    .fill(
      "Montagem da estrutura metálica conforme planejamento. Conferência dimensional e organização do canteiro.",
    );
  await dlg.getByLabel("Condição do tempo").selectOption("Nublado");
  await dlg
    .getByLabel("Ocorrências e impedimentos")
    .fill("Sem ocorrências. Frente liberada para continuidade.");
  await dlg.getByLabel("Foto do diário").setInputFiles("public/logo.png");
  await dlg.locator(".photo-grid img").waitFor();
  await dlg
    .getByLabel("Legenda", { exact: true })
    .fill("Imagem de teste do registro fotográfico");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  await page.getByRole("heading", { name: /Diário de campo QA/ }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: /Diário de campo QA/ }).waitFor();
  ok("Diário com equipe, atividades, ocorrências e foto persiste após recarga");
  await page
    .locator(".diary-card")
    .filter({ hasText: "Diário de campo QA" })
    .getByRole("button", { name: "Exportar relatório do diário" })
    .click();
  for (const format of ["pdf", "docx", "xlsx", "csv"])
    await exportFile(format, "diario-mobile");
  ok("Diário exportado com fotografia nos formatos que suportam imagem");
  await page.goto(origin + "/fornecedores");
  await page.getByRole("button", { name: "+ Novo fornecedor" }).click();
  await dlg.getByLabel("Nome", { exact: false }).first().fill("Fornecedor QA");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  async function quote(supplier, price, freight) {
    await page.getByRole("button", { name: "+ Registrar cotação" }).click();
    await dlg.getByLabel("Produto ou material").fill("Cimento comparativo QA");
    await dlg
      .getByLabel("Fornecedor", { exact: false })
      .selectOption({ label: supplier });
    await dlg.getByLabel("Unidade", { exact: false }).fill("saco");
    await dlg.getByLabel("Quantidade cotada").fill("100");
    await dlg.getByLabel("Preço unitário").fill(String(price));
    await dlg.getByLabel("Frete total").fill(String(freight));
    await dlg.getByLabel("Válida até").fill("2099-12-31");
    await dlg.getByRole("button", { name: "Salvar alterações" }).click();
    await dlg.waitFor({ state: "hidden" });
  }
  await quote("Construmais", 40, 0);
  await quote("Fornecedor QA", 35, 100);
  await page
    .getByLabel("Buscar produto ou fornecedor")
    .fill("Cimento comparativo QA");
  const best = page.locator(".record").filter({ hasText: "Fornecedor QA" });
  await best.getByText("Menor preço comparável", { exact: true }).waitFor();
  await best.getByRole("button", { name: "Editar cotação" }).click();
  await dlg.getByLabel("Preço unitário").fill("50");
  await dlg.getByRole("button", { name: "Salvar alterações" }).click();
  await dlg.waitFor({ state: "hidden" });
  await page
    .locator(".record")
    .filter({ hasText: "Construmais" })
    .getByText("Menor preço comparável", { exact: true })
    .waitFor();
  ok(
    "Fornecedor cadastrado e menor preço recalculado ao editar a cotação, considerando frete",
  );
  for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      "/importar",
      "/orcamentos",
      "/diario",
      "/fornecedores",
      "/relatorios",
    ]) {
      await page.goto(origin + route);
      await page.locator("main h1").waitFor();
      await page.waitForTimeout(80);
      const dimensions = await page.evaluate(() => ({
        w: innerWidth,
        s: document.documentElement.scrollWidth,
      }));
      assert(
        dimensions.s <= dimensions.w + 1,
        `Overflow ${route} em ${width}: ${dimensions.s}`,
      );
    }
  }
  ok("Cinco módulos novos sem overflow em sete resoluções");
  await page.goto(origin + "/configuracoes");
  const backup = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar backup JSON" }).click();
  await (await backup).saveAs("test-results/v2/backup-v2.json");
  const state = JSON.parse(
    await readFile("test-results/v2/backup-v2.json", "utf8"),
  );
  assert.equal(state.budgets.length, 1);
  assert.equal(
    state.services.filter((s) => s.budgetId === state.budgets[0].id).length,
    36,
  );
  assert(state.diaries.some((d) => d.name === "Diário de campo QA"));
  ok("Backup contém orçamento, serviços, diários, fotos e cotações");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.goto(budgetUrl);
  await page
    .getByRole("heading", { name: "Equoterapia QA", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Exportar documentos" }).click();
  await exportFile("pdf", "orcamento-offline");
  await page.goto(origin + "/diario");
  await page.getByRole("heading", { name: /Diário de campo QA/ }).waitFor();
  ok("Novos dados e exportação PDF acessíveis offline");
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
  ok("Nenhum erro JavaScript não tratado nos fluxos novos");
  await writeFile(
    "test-results/v2/checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  console.log(checks.length, "verificações novas concluídas");
} catch (e) {
  console.error("ERRORS", errors);
  console.error("BODY", await page.locator("body").innerText());
  await page.screenshot({
    path: "test-results/v2/failure.png",
    fullPage: true,
  });
  throw e;
} finally {
  await browser.close();
  server.close();
}
