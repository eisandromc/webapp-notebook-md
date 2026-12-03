import test from "node:test";
import assert from "node:assert/strict";
import { extractTags, extractWikilinks, normalizeText, renderMarkdown, stripMarkdown } from "../src/markdown.js";

test("renderiza Markdown básico sem permitir HTML bruto", () => {
  const html = renderMarkdown("# Olá\n\n<script>alert(1)</script> **mundo**");
  assert.match(html, /<h1>Olá<\/h1>/);
  assert.match(html, /<strong>mundo<\/strong>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test("bloqueia protocolos inseguros e preserva links HTTPS", () => {
  const unsafe = renderMarkdown("[clique](javascript:alert(1))");
  const safe = renderMarkdown("[site](https://example.com)");
  assert.doesNotMatch(unsafe, /href="javascript:/);
  assert.match(unsafe, /link bloqueado/);
  assert.match(safe, /href="https:\/\/example.com"/);
  assert.match(safe, /rel="noopener noreferrer"/);
});

test("reconhece wikilinks e tags únicas", () => {
  const source = "Veja [[Nota A]] e [[Nota A|apelido]]. #MData #local #mdata";
  assert.deepEqual(extractWikilinks(source), ["Nota A"]);
  assert.deepEqual(extractTags(source), ["mdata", "local"]);
});

test("normaliza pesquisa e converte conteúdo em texto para voz", () => {
  assert.equal(normalizeText("Visualização"), "visualizacao");
  assert.equal(stripMarkdown("# Título\n\n**texto** em [[Nota]]"), "Título texto em Nota");
});

test("imagem local só é renderizada quando o anexo foi resolvido", () => {
  const missing = renderMarkdown("![descrição](attachment://abc)");
  const found = renderMarkdown("![descrição](attachment://abc)", { attachmentUrls: new Map([["abc", "blob:local"]]) });
  assert.match(missing, /Imagem local indisponível/);
  assert.match(found, /src="blob:local"/);
});
