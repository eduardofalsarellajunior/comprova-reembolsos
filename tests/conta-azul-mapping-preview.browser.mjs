import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile, mkdtemp } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as pause } from "node:timers/promises";

const files = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/app.css": ["app.css", "text/css; charset=utf-8"] };

test("the isolated preview saves and reloads four bindings without network access to other origins", { timeout: 30_000 }, async () => {
  const assets = new Map(await Promise.all(Object.entries(files).map(async ([path, [file, type]]) =>
    [path, { type, data: await readFile(new URL(`../dist/conta-azul-vinculos/${file}`, import.meta.url)) }])));
  const server = createServer((request, response) => {
    const asset = assets.get(new URL(request.url, "http://127.0.0.1").pathname);
    if (!asset) return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": asset.type, "X-Content-Type-Options": "nosniff" }).end(asset.data);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = await mkdtemp(join(tmpdir(), "inepad-ca-browser-"));
  const chromium = spawn(process.env.QA_CHROME_PATH ??
    "C:/Users/55169/AppData/Local/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-win64/chrome-headless-shell.exe",
  ["--headless", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--disable-gpu",
    "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let output = "";
  let spawnError;
  chromium.on("error", (error) => { spawnError = error; });
  chromium.stderr.on("data", (chunk) => { output += chunk; });
  let ws;
  async function waitFor(check, label) {
    const until = Date.now() + 9_000;
    while (Date.now() < until) {
      if (spawnError) throw spawnError;
      const value = await check();
      if (value) return value;
      await pause(80);
    }
    throw new Error(`Tempo esgotado: ${label}`);
  }
  try {
    const port = await waitFor(() => output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/)?.[1], "Chromium");
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
    await once(ws, "open");
    let sequence = 0;
    const pending = new Map();
    const requests = [];
    const errors = [];
    ws.addEventListener("message", ({ data }) => {
      const m = JSON.parse(data);
      if (m.method === "Network.requestWillBeSent") requests.push(m.params);
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.text);
      const callback = pending.get(m.id);
      if (!callback) return;
      pending.delete(m.id);
      if (m.error) callback.reject(new Error(m.error.message));
      else callback.resolve(m.result);
    });
    const command = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
    async function evaluate(expression) {
      const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    }
    await command("Network.enable");
    await command("Runtime.enable");
    await command("Page.navigate", { url: origin });
    await waitFor(() => evaluate("document.querySelectorAll('select').length === 4"), "quatro campos");
    assert.equal(await evaluate("document.querySelector('button[type=submit]').disabled"), true);
    assert.equal(await evaluate("document.body.textContent.includes('Envio ao Conta Azul desativado')"), true);
    const chosen = ["fixture-caixa", "fixture-reembolso", "fixture-cc", "fixture-fornecedor-2"];
    await evaluate(`(${((ids) => {
      Array.from(document.querySelectorAll("select")).forEach((select, index) => {
        select.value = ids[index];
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }).toString()})(${JSON.stringify(chosen)})`);
    assert.equal(await evaluate("document.querySelector('button[type=submit]').disabled"), false);
    await evaluate("document.querySelector('button[type=submit]').click()");
    await waitFor(() => evaluate("document.body.textContent.includes('Vínculos salvos.')"), "confirmação da gravação");
    await command("Page.navigate", { url: origin + "/?reloaded=1" });
    await waitFor(() => evaluate("location.search === '?reloaded=1' && document.querySelectorAll('select').length === 4"), "recarregar");
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('select'), (field) => field.value)"), chosen);
    await command("Emulation.setDeviceMetricsOverride", { width: 375, height: 820, deviceScaleFactor: 1, mobile: true });
    assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true, "sem transbordamento no celular");
    assert.deepEqual(errors, []);
    assert.ok(requests.length >= 4, "o navegador deve carregar somente os recursos estáticos");
    assert.ok(requests.every(({ request }) => request.method === "GET" && new URL(request.url).origin === origin),
      "nenhum POST nem pedido a outro domínio");

    const portable = new URL("../dist/conta-azul-vinculos/INEPAD-Vinculos-Conta-Azul-TESTE.html", import.meta.url);
    const requestsBeforePortable = requests.length;
    await command("Page.navigate", { url: portable.href });
    await waitFor(() => evaluate("location.protocol === 'file:' && document.querySelectorAll('select').length === 4"), "HTML portátil");
    await evaluate("document.querySelector('select').value = 'fixture-caixa'; document.querySelector('select').dispatchEvent(new Event('change', { bubbles: true }));");
    await evaluate("document.querySelector('button[type=submit]').click()");
    await waitFor(() => evaluate("document.body.textContent.includes('Vínculos salvos.')"), "gravação no HTML portátil");
    assert.ok(requests.slice(requestsBeforePortable).every(({ request }) => new URL(request.url).protocol === "file:"),
      "o arquivo portátil não deve acessar a rede");
    assert.deepEqual(errors, []);
  } finally {
    ws?.close();
    chromium.kill();
    server.close();
  }
});
