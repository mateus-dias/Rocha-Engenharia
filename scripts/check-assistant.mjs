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
  await page
    .getByRole("heading", { name: "Como posso ajudar sua obra hoje?" })
    .waitFor();
  ok("Chat é a primeira tela após login");
  assert.equal(await page.locator('.assistant-compose [aria-label="Ações guiadas"]').count(),0);
  assert.equal(await page.locator('.assistant-thread [aria-label="Ações guiadas"]').count(),1);
  ok("Ações guiadas pertencem à conversa e não ao compositor fixo");
  await page.getByRole("button", { name: "Importar planilha", exact: true }).click();
  await page.getByLabel("Arquivo de orçamento", { exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/");
  await page.getByRole("button", { name: "Fechar importação", exact: true }).click();
  ok("Anexo abre importação dentro do chat sem navegar");
  const input = page.getByLabel("Mensagem ao assistente");
  async function send(text) {
    await input.fill(text);
    await page
      .getByRole("button", { name: "Enviar mensagem", exact: true })
      .click();
  }
  await send("Resumo financeiro");
  await page
    .getByText(/Contratado:/)
    .last()
    .waitFor();
  await page.locator(".assistant-chart .recharts-wrapper").waitFor();
  ok("Resumo financeiro e gráfico calculados no chat");
  await send(
    "Cadastre obra; nome=Obra assistente; cliente=Cliente assistente; valor=5000; inicio=01/12/2026; fim=31/12/2026",
  );
  await page.getByRole("heading", { name: /Revisar alteração/ }).waitFor();
  await page
    .getByRole("button", { name: "Confirmar e gravar", exact: true })
    .click();
  await page.getByText("Alteração gravada.", { exact: true }).waitFor();
  ok("Cadastro de obra somente após revisão e confirmação");
  await send(
    "Cadastre despesa; nome=Cimento assistente; obra=Obra assistente; valor=250; vencimento=20/12/2026",
  );
  await page
    .getByRole("button", { name: "Confirmar e gravar", exact: true })
    .click();
  await page.getByText("Alteração gravada.", { exact: true }).nth(1).waitFor();
  await send("Edite despesa; nome=Cimento assistente; valor=350");
  await page
    .getByRole("button", { name: "Confirmar e gravar", exact: true })
    .click();
  await page.getByText("Alteração gravada.", { exact: true }).nth(2).waitFor();
  ok("Cadastro e edição de despesa pelo assistente");
  await send("Exclua despesa; nome=Cimento assistente");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.getByText("Operação cancelada.", { exact: true }).waitFor();
  await send("Exclua despesa; nome=Cimento assistente");
  await page
    .getByRole("button", { name: "Confirmar exclusão", exact: true })
    .click();
  await page.getByText("Alteração gravada.", { exact: true }).nth(3).waitFor();
  ok("Exclusão com cancelamento ou confirmação explícita");
  await send("Gerar relatório");
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Baixar resumo CSV", exact: true })
    .click();
  const file = await download;
  assert(file.suggestedFilename().endsWith(".csv"));
  ok("Exportação do resumo diretamente pelo chat");
  await page.reload();
  await page
    .getByRole("heading", { name: "Como posso ajudar sua obra hoje?" })
    .waitFor();
  await page.goto(origin + "/obras");
  await page
    .getByRole("link", { name: "Obra assistente", exact: true })
    .waitFor();
  ok("Dados criados pelo chat persistem na demonstração");
  await page.goto(origin);
  await page
    .getByRole("heading", { name: "Como posso ajudar sua obra hoje?" })
    .waitFor();
  for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page
        .getByRole("button", { name: "Nova conversa", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page.getByLabel("Selecionar obra", { exact: true }).count(),
      0,
    );
    assert(
      await page.evaluate(() => {
        const composer = document
          .querySelector(".assistant-compose")
          .getBoundingClientRect();
        const thread = document.querySelector(".assistant-thread");
        return (
          composer.bottom <= innerHeight + 1 &&
          composer.top >= 0 &&
          document.documentElement.scrollHeight <= innerHeight + 1 &&
          getComputedStyle(thread).overflowY === "auto"
        );
      }),
      "Compositor fixo e rolagem interna em " + width,
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Overflow em " + width,
    );
  }
  ok("Chat sem overflow em sete resoluções");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/assistant-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "test-results/assistant-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Usar microfone", exact: true })
    .waitFor();
  ok("Controle de voz disponível com revisão antes de enviar");
  assert.deepEqual(errors, []);
  ok("Sem erros JavaScript não tratados");
} catch (e) {
  console.log(await page.locator("body").innerText());
  await page.screenshot({
    path: "test-results/assistant-failure.png",
    fullPage: true,
  });
  throw e;
} finally {
  await browser.close();
  if (server) server.close();
}
console.log(checks.length + " verificações do assistente concluídas");
