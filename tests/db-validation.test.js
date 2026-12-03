import test from "node:test";
import assert from "node:assert/strict";
import { cleanName } from "../src/db.js";

test("normaliza nome de nota e evita extensão duplicada", () => {
  assert.equal(cleanName("Minha nota.md", { note: true }), "Minha nota.md");
  assert.equal(cleanName("  Minha nota  ", { note: true }), "Minha nota.md");
});

test("rejeita travessia de diretório e caracteres de caminho", () => {
  assert.throws(() => cleanName("../segredo", { note: true }), /não permitidos/);
  assert.throws(() => cleanName("pasta/arquivo", { note: true }), /não permitidos/);
  assert.throws(() => cleanName("..", { note: true }), /válido/);
});
