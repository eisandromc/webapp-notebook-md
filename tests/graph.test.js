import test from "node:test";
import assert from "node:assert/strict";
import { buildGraph, connectionsFor, layoutGraph } from "../src/graph.js";

const notes = [
  { id: "a", name: "Alpha.md", content: "# Alpha\n[[Beta]] #tema" },
  { id: "b", name: "Beta.md", content: "# Beta\n#tema" },
  { id: "c", name: "Gamma.md", content: "# Gamma\n#outro" }
];

test("cria aresta de wikilink e de tag compartilhada", () => {
  const graph = buildGraph(notes);
  assert.equal(graph.nodes.length, 3);
  assert.ok(graph.edges.some(edge => edge.type === "wikilink" && edge.source === "a" && edge.target === "b"));
  assert.ok(graph.edges.some(edge => edge.type === "tag" && [edge.source, edge.target].includes("a") && [edge.source, edge.target].includes("b")));
});

test("lista conexões do nó selecionado", () => {
  const graph = buildGraph(notes);
  const connections = connectionsFor(graph, "a");
  assert.equal(connections.length, 2);
  assert.ok(connections.every(edge => edge.otherId === "b"));
});

test("layout mantém o nó selecionado no centro", () => {
  const graph = buildGraph(notes);
  const positions = layoutGraph(graph, "b", 900, 580);
  assert.deepEqual(positions.get("b"), { x: 450, y: 290 });
});
