import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

// Package the synthetic form for direct opening in a browser, without a server.
const source = new URL("../examples/conta-azul-vinculos/index.html", import.meta.url);
const dist = new URL("../dist/conta-azul-vinculos/", import.meta.url);
const [html, script, css] = await Promise.all([
  readFile(source, "utf8"), readFile(new URL("app.js", dist), "utf8"), readFile(new URL("app.css", dist), "utf8"),
]);
if (/<\/script/i.test(script) || /<\/style/i.test(css)) throw new Error("Bundle contém marcação incompatível com o HTML portátil.");
const hashOf = (text) => createHash("sha256").update(text).digest("base64");
// Normalize line endings as HTML does before its CSP hashes are evaluated.
const js = script.replace(/\r\n?/g, "\n");
const style = css.replace(/\r\n?/g, "\n");
const portable = html.replace(/\r\n?/g, "\n")
  .replace("script-src 'self'; style-src 'self'", `script-src 'sha256-${hashOf(js)}'; style-src 'sha256-${hashOf(style)}'`)
  .replace('<link rel="stylesheet" href="./app.css">', () => `<style>${style}</style>`)
  .replace('    <script src="./app.js" defer></script>\n', "")
  .replace("</body>", () => `<script>${js}</script></body>`);
await writeFile(new URL("INEPAD-Vinculos-Conta-Azul-TESTE.html", dist), portable, "utf8");
