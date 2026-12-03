import { extractTags, extractWikilinks, normalizeText, noteTitle } from "./markdown.js";

export function buildGraph(notes) {
  const active = notes.slice(0, 60);
  const byTitle = new Map(active.map(note => [normalizeText(noteTitle(note.name)), note]));
  const nodes = active.map(note => ({ id: note.id, label: noteTitle(note.name), note, tags: extractTags(note.content) }));
  const edgeKeys = new Set();
  const edges = [];
  const addEdge = (source, target, type, label = "") => {
    if (!source || !target || source === target) return;
    const pair = [source, target].sort().join("|");
    const key = `${pair}|${type}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ id: key, source, target, type, label });
  };
  for (const node of nodes) {
    for (const link of extractWikilinks(node.note.content)) addEdge(node.id, byTitle.get(normalizeText(link))?.id, "wikilink");
  }
  for (let first = 0; first < nodes.length; first += 1) {
    for (let second = first + 1; second < nodes.length; second += 1) {
      const shared = nodes[first].tags.filter(tag => nodes[second].tags.includes(tag));
      if (shared.length) addEdge(nodes[first].id, nodes[second].id, "tag", `#${shared[0]}`);
    }
  }
  return { nodes, edges };
}

export function layoutGraph(graph, selectedId, width = 900, height = 580) {
  const centerX = width / 2;
  const centerY = height / 2;
  const center = graph.nodes.find(node => node.id === selectedId) ?? graph.nodes[0];
  const others = graph.nodes.filter(node => node.id !== center?.id);
  const radiusX = Math.min(330, Math.max(170, width * .37));
  const radiusY = Math.min(215, Math.max(125, height * .36));
  const positions = new Map();
  if (center) positions.set(center.id, { x: centerX, y: centerY });
  others.forEach((node, index) => {
    const angle = (Math.PI * 2 * index / Math.max(others.length, 1)) - Math.PI / 2;
    const ring = index % 2 ? 1 : .78;
    positions.set(node.id, { x: centerX + Math.cos(angle) * radiusX * ring, y: centerY + Math.sin(angle) * radiusY * ring });
  });
  return positions;
}

const svgElement = name => document.createElementNS("http://www.w3.org/2000/svg", name);

export function renderGraph(svg, graph, { selectedId, onSelect } = {}) {
  const width = 900;
  const height = 580;
  const positions = layoutGraph(graph, selectedId, width, height);
  const fragment = document.createDocumentFragment();
  const edgeLayer = svgElement("g");
  edgeLayer.setAttribute("aria-hidden", "true");
  for (const edge of graph.edges) {
    const source = positions.get(edge.source);
    const target = positions.get(edge.target);
    if (!source || !target) continue;
    const path = svgElement("path");
    const bend = (source.x + target.x) / 2;
    path.setAttribute("d", `M ${source.x} ${source.y} C ${bend} ${source.y}, ${bend} ${target.y}, ${target.x} ${target.y}`);
    path.setAttribute("class", `graph-edge${edge.type === "tag" ? " tag-edge" : ""}`);
    edgeLayer.append(path);
  }
  fragment.append(edgeLayer);
  const nodeLayer = svgElement("g");
  for (const node of graph.nodes) {
    const position = positions.get(node.id);
    const group = svgElement("g");
    group.setAttribute("class", `graph-node${node.id === selectedId ? " selected" : ""}`);
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", "0");
    group.setAttribute("aria-label", `Abrir nota ${node.label}`);
    group.setAttribute("transform", `translate(${position.x - 76} ${position.y - 23})`);
    const rectangle = svgElement("rect");
    rectangle.setAttribute("width", "152"); rectangle.setAttribute("height", "46"); rectangle.setAttribute("rx", "12");
    const title = svgElement("title"); title.textContent = node.label;
    const text = svgElement("text"); text.setAttribute("x", "76"); text.setAttribute("y", "28"); text.setAttribute("text-anchor", "middle");
    text.textContent = node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label;
    group.append(title, rectangle, text);
    group.addEventListener("click", () => onSelect?.(node.id));
    group.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect?.(node.id); } });
    nodeLayer.append(group);
  }
  fragment.append(nodeLayer);
  svg.replaceChildren(fragment);
}

export function connectionsFor(graph, nodeId) {
  return graph.edges.filter(edge => edge.source === nodeId || edge.target === nodeId).map(edge => ({ ...edge, otherId: edge.source === nodeId ? edge.target : edge.source }));
}
