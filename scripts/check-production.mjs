import { chromium as playwright } from "@playwright/test";
import chromium from "@sparticuz/chromium";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const origin = process.env.TEST_URL || "http://127.0.0.1:4195";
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
if (server) await new Promise((r) => server.listen(4195, "127.0.0.1", r));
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
    .getByRole("heading", { name: "Ambiente aguardando configuração" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Preencher acesso demonstrativo" })
      .count(),
    0,
  );
  assert.equal(await page.getByLabel("Testar perfil demonstrativo").count(), 0);
  assert.deepEqual(errors, []);
  ok("Produção sem credenciais bloqueia acesso e não carrega demonstração");
} finally {
  await browser.close();
  if (server) server.close();
}
