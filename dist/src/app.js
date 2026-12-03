import {
  createFolder, createNote, duplicateNote, exportVaultData, getSetting, importVaultData, initVault,
  listAttachments, listFolders, listNotes, moveNote, renameItem, restoreItems, saveAttachment, saveNote,
  setSetting, trashItem
} from "./db.js";
import { extractTags, normalizeText, noteTitle, renderMarkdown, stripMarkdown } from "./markdown.js";
import { buildGraph, connectionsFor, renderGraph } from "./graph.js";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const formatDate = value => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const fileBase = name => noteTitle(name);

const state = {
  folders: [], notes: [], deletedFolders: [], deletedNotes: [], attachments: [], attachmentUrls: new Map(),
  currentNoteId: null, activeFolderId: "all", route: "workspace", mobilePane: "editor", createType: "note",
  searchFilter: "all", graph: { nodes: [], edges: [] }, graphSelectedId: null, saveTimer: null,
  speech: { utterance: null, paused: false, speaking: false }, undo: null
};

function currentNote() { return state.notes.find(note => note.id === state.currentNoteId) ?? null; }
function folderName(folderId) { return state.folders.find(folder => folder.id === folderId)?.name ?? "Raiz"; }

async function refreshData({ preserveSelection = true } = {}) {
  [state.folders, state.notes, state.deletedFolders, state.deletedNotes, state.attachments] = await Promise.all([
    listFolders(), listNotes(), listFolders({ deleted: true }), listNotes({ deleted: true }), listAttachments()
  ]);
  for (const url of state.attachmentUrls.values()) URL.revokeObjectURL(url);
  state.attachmentUrls.clear();
  state.attachments.forEach(item => state.attachmentUrls.set(item.id, URL.createObjectURL(item.blob)));
  if (!preserveSelection || !currentNote()) state.currentNoteId = state.notes[0]?.id ?? null;
  renderAll();
}

function renderAll() {
  renderCurrentNote();
  renderExplorer();
  renderFiles();
  renderSearch();
  renderKnowledgeGraph();
  renderTrash();
  renderCounts();
}

function setRoute(route) {
  state.route = route;
  $$("[data-view]").forEach(view => view.classList.toggle("active", view.dataset.view === route));
  $$("[data-route]").forEach(button => button.classList.toggle("active", button.dataset.route === route));
  if (route === "graph") renderKnowledgeGraph();
  if (route === "search") setTimeout(() => $("#searchPageInput")?.focus(), 0);
  history.replaceState(null, "", `#${route}`);
  $("#mainContent").focus({ preventScroll: true });
}

function setMobilePane(pane) {
  state.mobilePane = pane;
  $$("[data-mobile-pane]").forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.mobilePane === pane)));
  $$("[data-pane]").forEach(panel => panel.classList.toggle("active-mobile", panel.dataset.pane === pane));
}

function renderCurrentNote() {
  const note = currentNote();
  const editor = $("#markdownEditor");
  const preview = $("#markdownPreview");
  if (!note) {
    $("#currentNoteName").textContent = "Crie uma nota para começar";
    editor.value = ""; editor.disabled = true;
    preview.replaceChildren(emptyState("Seu cofre ainda não possui notas."));
    return;
  }
  editor.disabled = false;
  if (document.activeElement !== editor && editor.value !== note.content) editor.value = note.content;
  $("#currentNoteName").textContent = `${note.name} · ${folderName(note.folderId)}`;
  preview.innerHTML = renderMarkdown(note.content, { attachmentUrls: state.attachmentUrls });
  preview.querySelectorAll("[data-note-title]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    const target = state.notes.find(item => normalizeText(fileBase(item.name)) === normalizeText(link.dataset.noteTitle));
    if (target) openNote(target.id); else toast(`A nota “${link.dataset.noteTitle}” não foi encontrada.`);
  }));
}

function emptyState(message) {
  const node = element("div", "empty-state");
  node.textContent = message;
  return node;
}

function renderCounts() {
  $("#vaultCount").textContent = `${state.notes.length} ${state.notes.length === 1 ? "nota" : "notas"}`;
  $("#searchResultCount").textContent = `${$("#searchResults").childElementCount} resultados`;
}

function renderExplorer() {
  const root = $("#explorerTree");
  root.replaceChildren();
  const filter = normalizeText($("#explorerFilter").value);
  const appendFolder = (folder, notes) => {
    const heading = element("button", "tree-folder");
    heading.type = "button";
    const label = element("span", "tree-label", `▾ ${folder?.name ?? "Sem pasta"}`);
    const count = element("span", "tree-count", String(notes.length));
    heading.append(label, count);
    heading.addEventListener("click", () => { state.activeFolderId = folder?.id ?? "root"; setRoute("files"); renderFiles(); });
    root.append(heading);
    notes.forEach(note => {
      const button = element("button", `tree-note${note.id === state.currentNoteId ? " active" : ""}`, `◇ ${note.name}`);
      button.type = "button"; button.setAttribute("role", "treeitem"); button.addEventListener("click", () => openNote(note.id));
      root.append(button);
    });
  };
  for (const folder of state.folders) {
    const notes = state.notes.filter(note => note.folderId === folder.id && (!filter || normalizeText(`${note.name} ${folder.name}`).includes(filter)));
    if (notes.length || !filter) appendFolder(folder, notes);
  }
  const rootNotes = state.notes.filter(note => !state.folders.some(folder => folder.id === note.folderId) && (!filter || normalizeText(note.name).includes(filter)));
  if (rootNotes.length) appendFolder(null, rootNotes);
  if (!root.childElementCount) root.append(emptyState("Nenhum arquivo encontrado."));
}

function renderFoldersIntoSelect() {
  const select = $("#createFolder");
  select.replaceChildren(new Option("Raiz do cofre", ""));
  state.folders.forEach(folder => select.append(new Option(folder.name, folder.id)));
}

function renderFiles() {
  const folders = $("#folderList");
  folders.replaceChildren();
  const all = folderButton("Todos os arquivos", "all", state.notes.length);
  folders.append(all);
  state.folders.forEach(folder => folders.append(folderButton(folder.name, folder.id, state.notes.filter(note => note.folderId === folder.id).length)));
  const list = $("#fileList");
  list.replaceChildren();
  const query = normalizeText($("#fileSearch").value);
  const notes = state.notes.filter(note => (state.activeFolderId === "all" || (state.activeFolderId === "root" ? !note.folderId : note.folderId === state.activeFolderId)) && (!query || normalizeText(`${note.name} ${note.content}`).includes(query)));
  notes.forEach(note => {
    const row = element("div", "file-row");
    const main = element("div", "file-main");
    const icon = element("span", "", "◇");
    const open = element("button");
    const title = element("strong", "", note.name);
    const meta = element("small", "", `${folderName(note.folderId)} · ${formatDate(note.updatedAt)}`);
    open.append(title, meta); open.addEventListener("click", () => openNote(note.id));
    main.append(icon, open);
    const actions = element("div", "file-actions");
    const download = element("button", "", "⇩"); download.title = "Baixar"; download.addEventListener("click", () => downloadNote(note));
    const menu = element("button", "", "•••"); menu.title = "Ações"; menu.addEventListener("click", () => openItemMenu("note", note.id));
    actions.append(download, menu); row.append(main, actions); list.append(row);
  });
  if (!notes.length) list.append(emptyState("Nenhuma nota neste local."));
}

function folderButton(name, folderId, count) {
  const button = element("button", `folder-button${state.activeFolderId === folderId ? " active" : ""}`, `${folderId === "all" ? "▤" : "▾"} ${name} (${count})`);
  button.type = "button"; button.addEventListener("click", () => { state.activeFolderId = folderId; renderFiles(); });
  return button;
}

function searchMatches(note, query, filter) {
  if (!query) return true;
  const fields = {
    title: normalizeText(note.name),
    content: normalizeText(stripMarkdown(note.content)),
    tags: normalizeText(extractTags(note.content).join(" "))
  };
  return filter === "all" ? Object.values(fields).some(value => value.includes(query)) : fields[filter].includes(query);
}

function renderSearch() {
  const resultRoot = $("#searchResults");
  resultRoot.replaceChildren();
  const query = normalizeText($("#searchPageInput").value);
  const matches = state.notes.filter(note => searchMatches(note, query, state.searchFilter));
  matches.forEach(note => {
    const card = element("button", "result-card"); card.type = "button";
    const header = element("header"); const title = element("h2", "", note.name); const date = element("small", "", formatDate(note.updatedAt)); header.append(title, date);
    const content = stripMarkdown(note.content); const paragraph = element("p", "", content.length > 180 ? `${content.slice(0, 180)}…` : content);
    const tags = element("div", "tag-row"); extractTags(note.content).forEach(tag => tags.append(element("span", "tag", `#${tag}`)));
    card.append(header, paragraph, tags); card.addEventListener("click", () => openNote(note.id)); resultRoot.append(card);
  });
  if (!matches.length) resultRoot.append(emptyState("Nenhuma nota corresponde a esta busca."));
  $("#searchResultCount").textContent = `${matches.length} ${matches.length === 1 ? "resultado" : "resultados"}`;
}

function renderKnowledgeGraph() {
  state.graph = buildGraph(state.notes);
  if (!state.graphSelectedId || !state.graph.nodes.some(node => node.id === state.graphSelectedId)) state.graphSelectedId = state.currentNoteId ?? state.graph.nodes[0]?.id;
  renderGraph($("#graphCanvas"), state.graph, { selectedId: state.graphSelectedId, onSelect: id => { state.graphSelectedId = id; renderKnowledgeGraph(); } });
  const details = $("#graphDetails"); details.replaceChildren();
  const node = state.graph.nodes.find(item => item.id === state.graphSelectedId);
  if (!node) { details.append(emptyState("Crie notas para visualizar o grafo.")); return; }
  details.append(element("h2", "", node.label), element("p", "", `${node.tags.length} tags · ${connectionsFor(state.graph, node.id).length} conexões`));
  const list = element("ul");
  for (const connection of connectionsFor(state.graph, node.id)) {
    const other = state.graph.nodes.find(item => item.id === connection.otherId);
    const item = element("li"); const button = element("button", "button subtle", `${other?.label ?? "Nota"} · ${connection.type === "tag" ? connection.label : "wikilink"}`);
    button.addEventListener("click", () => { state.graphSelectedId = other.id; renderKnowledgeGraph(); }); item.append(button); list.append(item);
  }
  if (!list.childElementCount) list.append(element("li", "", "Nenhuma conexão explícita."));
  const open = element("button", "button primary", "Abrir nota"); open.addEventListener("click", () => openNote(node.id)); details.append(list, open);
  const graphList = $("#graphList"); graphList.replaceChildren();
  state.graph.edges.forEach(edge => {
    const source = state.graph.nodes.find(item => item.id === edge.source)?.label;
    const target = state.graph.nodes.find(item => item.id === edge.target)?.label;
    const row = element("div", "graph-list-row"); row.append(element("span", "", `${source} → ${target}`), element("span", "tag", edge.type === "tag" ? edge.label : "wikilink")); graphList.append(row);
  });
}

function renderTrash() {
  const root = $("#trashList"); root.replaceChildren();
  const items = [...state.deletedFolders.map(item => ({ ...item, type: "folder" })), ...state.deletedNotes.map(item => ({ ...item, type: "note" }))];
  $("#trashSummary").textContent = items.length ? `${items.length} ${items.length === 1 ? "item" : "itens"} podem ser restaurados.` : "Nenhum item na lixeira.";
  items.forEach(item => {
    const row = element("div", "trash-item"); row.append(element("span", "", `${item.type === "folder" ? "▾" : "◇"} ${item.name}`));
    const restore = element("button", "button subtle", "Restaurar"); restore.addEventListener("click", async () => { await restoreItems([{ type: item.type, id: item.id }]); await refreshData(); toast("Item restaurado."); });
    row.append(restore); root.append(row);
  });
}

async function openNote(noteId) {
  await flushSave();
  state.currentNoteId = noteId;
  state.graphSelectedId = noteId;
  setRoute("workspace"); setMobilePane("editor"); renderAll();
  $("#markdownEditor").focus();
}

function scheduleSave() {
  const note = currentNote(); if (!note) return;
  note.content = $("#markdownEditor").value; note.updatedAt = new Date().toISOString();
  renderCurrentNote();
  $("#saveState").textContent = "Alterações locais";
  clearTimeout(state.saveTimer);
  if ($("#autosaveToggle").checked) state.saveTimer = setTimeout(() => flushSave(), 500);
}

async function flushSave() {
  clearTimeout(state.saveTimer); state.saveTimer = null;
  const note = currentNote(); if (!note || $("#markdownEditor").disabled || $("#markdownEditor").value === undefined) return;
  note.content = $("#markdownEditor").value;
  $("#saveState").textContent = "Salvando…";
  try { await saveNote(note); $("#saveState").textContent = "Salvo localmente"; }
  catch (error) { $("#saveState").textContent = "Falha ao salvar"; toast(error.message); }
}

function openCreateDialog(type = "note") {
  state.createType = type; renderFoldersIntoSelect();
  $("#createName").value = ""; $("#createFolder").value = state.activeFolderId !== "all" && state.activeFolderId !== "root" ? state.activeFolderId : "";
  updateCreateDialog(); $("#createDialog").showModal(); setTimeout(() => $("#createName").focus(), 0);
}

function updateCreateDialog() {
  $$("[data-create-type]").forEach(button => button.classList.toggle("active", button.dataset.createType === state.createType));
  $("#createSubmit").textContent = state.createType === "note" ? "Criar arquivo" : "Criar pasta";
  $("#createHint").textContent = state.createType === "note" ? "A extensão .md será adicionada automaticamente." : "Use um nome curto e descritivo.";
}

async function handleCreate(event) {
  event.preventDefault();
  try {
    const options = { name: $("#createName").value, folderId: $("#createFolder").value || null };
    const created = state.createType === "note" ? await createNote(options) : await createFolder(options);
    $("#createDialog").close(); await refreshData();
    if (state.createType === "note") await openNote(created.id); else { state.activeFolderId = created.id; setRoute("files"); renderFiles(); }
    toast(`${state.createType === "note" ? "Arquivo" : "Pasta"} criado.`);
  } catch (error) { toast(error.message); }
}

function openItemMenu(type, itemId) {
  const item = type === "folder" ? state.folders.find(value => value.id === itemId) : state.notes.find(value => value.id === itemId);
  if (!item) return;
  $("#itemDialogTitle").textContent = item.name;
  const root = $("#itemActions"); root.replaceChildren();
  const action = (label, handler, className = "") => { const button = element("button", className, label); button.type = "button"; button.addEventListener("click", async () => { $("#itemDialog").close(); await handler(); }); root.append(button); };
  if (type === "note") {
    action("Abrir", () => openNote(item.id));
    action("Baixar .md", () => downloadNote(item));
    action("Duplicar", async () => { const copy = await duplicateNote(item.id); await refreshData(); toast(`Criada “${copy.name}”.`); });
    action("Mover para pasta…", async () => {
      const choices = ["0 — Raiz", ...state.folders.map((folder, index) => `${index + 1} — ${folder.name}`)].join("\n");
      const answer = window.prompt(`Escolha o número do destino:\n${choices}`, "0");
      if (answer === null) return; const index = Number(answer); if (!Number.isInteger(index) || index < 0 || index > state.folders.length) return toast("Destino inválido.");
      await moveNote(item.id, index === 0 ? null : state.folders[index - 1].id); await refreshData(); toast("Nota movida.");
    });
  }
  action("Renomear…", async () => { const name = window.prompt("Novo nome:", fileBase(item.name)); if (name === null) return; await renameItem(type, item.id, name); await refreshData(); toast("Item renomeado."); });
  action("Mover para a lixeira", async () => {
    if (!window.confirm(`Mover “${item.name}” para a lixeira?`)) return;
    const affected = await trashItem(type, item.id); state.undo = () => restoreItems(affected); await refreshData({ preserveSelection: false }); toast("Item movido para a lixeira.", true);
  }, "danger");
  $("#itemDialog").showModal();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadNote(note = currentNote()) { if (note) downloadBlob(new Blob([note.content], { type: "text/markdown;charset=utf-8" }), note.name); }

async function exportVault() {
  await flushSave(); const data = await exportVaultData();
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `mdata-backup-${new Date().toISOString().slice(0, 10)}.json`); toast("Backup criado.");
}

async function uniqueImportName(name, folderId) {
  const base = fileBase(name).slice(0, 70) || "Nota importada"; let candidate = `${base}.md`; let count = 2;
  while (state.notes.some(note => note.folderId === folderId && note.name.toLowerCase() === candidate.toLowerCase())) candidate = `${base} (${count++}).md`;
  return candidate;
}

async function importFiles(files, folderMode = false) {
  if (files.length > 50) return toast("Importe no máximo 50 arquivos por vez.");
  let imported = 0;
  for (const file of files) {
    try {
      if (/\.json$/i.test(file.name)) { const payload = JSON.parse(await file.text()); await importVaultData(payload); imported += 1; continue; }
      if (/\.(md|markdown)$/i.test(file.name)) {
        if (file.size > 2 * 1024 * 1024) throw new Error(`${file.name}: arquivo maior que 2 MB.`);
        let folderId = state.activeFolderId !== "all" && state.activeFolderId !== "root" ? state.activeFolderId : null;
        if (folderMode && file.webkitRelativePath?.includes("/")) {
          const folderLabel = file.webkitRelativePath.split("/")[0].slice(0, 80);
          let folder = state.folders.find(item => item.name.toLowerCase() === folderLabel.toLowerCase());
          if (!folder) { folder = await createFolder({ name: folderLabel }); state.folders.push(folder); }
          folderId = folder.id;
        }
        const importedNote = await createNote({ name: await uniqueImportName(file.name, folderId), folderId, content: await file.text() });
        state.notes.push(importedNote); imported += 1; continue;
      }
      if (file.type.startsWith("image/")) { await insertImageFile(file); imported += 1; }
    } catch (error) { toast(error.message); }
  }
  await refreshData(); toast(`${imported} ${imported === 1 ? "item importado" : "itens importados"}.`);
}

async function insertImageFile(file) {
  const note = currentNote(); if (!note) throw new Error("Abra uma nota antes de inserir uma imagem.");
  const attachment = await saveAttachment(file); const editor = $("#markdownEditor"); const alt = fileBase(file.name).replace(/[-_]/g, " ");
  insertAtSelection(editor, `![${alt}](attachment://${attachment.id})`); scheduleSave(); await flushSave();
}

function insertAtSelection(editor, text, selectStartOffset = text.length, selectEndOffset = text.length) {
  const start = editor.selectionStart; const end = editor.selectionEnd;
  editor.setRangeText(text, start, end, "end"); editor.setSelectionRange(start + selectStartOffset, start + selectEndOffset); editor.focus();
}

function formatSelection(type) {
  if (type === "image") { $("#imageInput").click(); return; }
  const editor = $("#markdownEditor"); const selected = editor.value.slice(editor.selectionStart, editor.selectionEnd);
  const formats = {
    h1: [`# ${selected || "Título"}`, 2, (selected || "Título").length + 2], h2: [`## ${selected || "Subtítulo"}`, 3, (selected || "Subtítulo").length + 3],
    bold: [`**${selected || "texto"}**`, 2, (selected || "texto").length + 2], italic: [`*${selected || "texto"}*`, 1, (selected || "texto").length + 1],
    list: [`- ${selected || "item"}`, 2, (selected || "item").length + 2], task: [`- [ ] ${selected || "tarefa"}`, 6, (selected || "tarefa").length + 6],
    link: [`[${selected || "texto"}](https://)`, 1, (selected || "texto").length + 1]
  };
  const [text, start, end] = formats[type]; insertAtSelection(editor, text, start, end); scheduleSave();
}

function setupSpeech() {
  if (!("speechSynthesis" in window)) {
    $("#speechPlay").disabled = true; $("#speechStatus").textContent = "Voz indisponível neste navegador"; return;
  }
  const populate = () => {
    const voices = speechSynthesis.getVoices(); const select = $("#voiceSelect"); const selected = select.value;
    select.replaceChildren(new Option("Voz padrão do sistema", ""));
    voices.forEach(voice => select.append(new Option(`${voice.name} — ${voice.lang}`, voice.name)));
    select.value = selected;
  };
  populate(); speechSynthesis.addEventListener("voiceschanged", populate);
}

function toggleSpeech() {
  if (state.speech.speaking) {
    if (state.speech.paused) { speechSynthesis.resume(); state.speech.paused = false; $("#speechPlay").textContent = "❚❚"; $("#speechStatus").textContent = "Lendo"; }
    else { speechSynthesis.pause(); state.speech.paused = true; $("#speechPlay").textContent = "▶"; $("#speechStatus").textContent = "Pausado"; }
    return;
  }
  const text = stripMarkdown(currentNote()?.content); if (!text) return toast("A nota não possui texto para leitura.");
  const utterance = new SpeechSynthesisUtterance(text); const voice = speechSynthesis.getVoices().find(item => item.name === $("#voiceSelect").value);
  if (voice) utterance.voice = voice; utterance.rate = Number($("#speechRate").value); utterance.pitch = Number($("#speechPitch").value);
  utterance.onstart = () => { state.speech.speaking = true; $("#speechPlay").textContent = "❚❚"; $("#speechStatus").textContent = "Lendo"; $("#speechVoiceLabel").textContent = utterance.voice?.name ?? "Voz do sistema"; };
  utterance.onend = stopSpeechUi; utterance.onerror = stopSpeechUi; state.speech.utterance = utterance; speechSynthesis.speak(utterance);
}
function stopSpeechUi() { state.speech = { utterance: null, paused: false, speaking: false }; $("#speechPlay").textContent = "▶"; $("#speechStatus").textContent = "Leitura por voz"; }
function stopSpeech() { if ("speechSynthesis" in window) speechSynthesis.cancel(); stopSpeechUi(); }

function toast(message, undo = false) {
  const root = $("#toast"); root.querySelector("span").textContent = message; const button = root.querySelector("button"); button.hidden = !undo;
  root.classList.add("show"); clearTimeout(toast.timer); toast.timer = setTimeout(() => root.classList.remove("show"), 4500);
}

async function loadSettings() {
  const values = await Promise.all([getSetting("autosave", true), getSetting("wrap", true), getSetting("motion", false), getSetting("rate", 1), getSetting("pitch", 1), getSetting("voice", "")]);
  $("#autosaveToggle").checked = values[0]; $("#wrapToggle").checked = values[1]; $("#motionToggle").checked = values[2];
  $("#speechRate").value = values[3]; $("#speechRateQuick").value = values[3]; $("#speechPitch").value = values[4]; $("#voiceSelect").dataset.saved = values[5]; applySettings();
}

function applySettings() {
  $("#markdownEditor").classList.toggle("no-wrap", !$("#wrapToggle").checked); document.body.classList.toggle("reduce-motion", $("#motionToggle").checked);
  $("#speechRateOutput").value = `${Number($("#speechRate").value).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×`;
  $("#speechPitchOutput").value = Number($("#speechPitch").value).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

async function updateStorageEstimate() {
  if (!navigator.storage?.estimate) return $("#storageEstimate").textContent = "Estimativa não oferecida pelo navegador.";
  const estimate = await navigator.storage.estimate(); const usage = (estimate.usage / 1024 / 1024).toFixed(1); const quota = (estimate.quota / 1024 / 1024).toFixed(0);
  $("#storageEstimate").textContent = `${usage} MB usados de aproximadamente ${quota} MB disponíveis para este site.`;
}

function setupEvents() {
  $$("[data-route]").forEach(button => button.addEventListener("click", event => { event.preventDefault(); setRoute(button.dataset.route); }));
  $$("[data-mobile-pane]").forEach(button => button.addEventListener("click", () => setMobilePane(button.dataset.mobilePane)));
  $$("[data-format]").forEach(button => button.addEventListener("click", () => formatSelection(button.dataset.format)));
  $$("[data-create-type]").forEach(button => button.addEventListener("click", () => { state.createType = button.dataset.createType; updateCreateDialog(); }));
  $$("[data-search-filter]").forEach(button => button.addEventListener("click", () => { state.searchFilter = button.dataset.searchFilter; $$("[data-search-filter]").forEach(item => item.classList.toggle("active", item === button)); renderSearch(); }));
  $("#markdownEditor").addEventListener("input", scheduleSave);
  $("#createForm").addEventListener("submit", handleCreate);
  $("#explorerFilter").addEventListener("input", renderExplorer); $("#fileSearch").addEventListener("input", renderFiles);
  $("#searchPageInput").addEventListener("input", renderSearch); $("#searchPageButton").addEventListener("click", renderSearch);
  $("#globalSearch").addEventListener("input", event => { $("#searchPageInput").value = event.target.value; setRoute("search"); renderSearch(); });
  $("#speechPlay").addEventListener("click", toggleSpeech); $("#speechStop").addEventListener("click", stopSpeech);
  $("#speechRateQuick").addEventListener("input", event => { $("#speechRate").value = event.target.value; applySettings(); setSetting("rate", Number(event.target.value)); });
  $("#speechRate").addEventListener("input", event => { $("#speechRateQuick").value = event.target.value; applySettings(); setSetting("rate", Number(event.target.value)); });
  $("#speechPitch").addEventListener("input", event => { applySettings(); setSetting("pitch", Number(event.target.value)); });
  $("#voiceSelect").addEventListener("change", event => setSetting("voice", event.target.value));
  [["#autosaveToggle", "autosave"], ["#wrapToggle", "wrap"], ["#motionToggle", "motion"]].forEach(([selector, key]) => $(selector).addEventListener("change", event => { setSetting(key, event.target.checked); applySettings(); }));
  $("#graphFit").addEventListener("click", () => { state.graphSelectedId = state.currentNoteId ?? state.graph.nodes[0]?.id; renderKnowledgeGraph(); });
  $("#graphListToggle").addEventListener("click", () => { const list = $("#graphList"); list.hidden = !list.hidden; $("#graphListToggle").textContent = list.hidden ? "Ver lista" : "Ocultar lista"; });
  $("#importInput").addEventListener("change", event => importFiles([...event.target.files]));
  $("#folderInput").addEventListener("change", event => importFiles([...event.target.files], true));
  $("#imageInput").addEventListener("change", event => event.target.files[0] && insertImageFile(event.target.files[0]).then(() => refreshData()).catch(error => toast(error.message)));
  $("#toast button").addEventListener("click", async () => { if (state.undo) { await state.undo(); state.undo = null; await refreshData(); toast("Ação desfeita."); } });
  document.addEventListener("click", event => {
    const action = event.target.closest("[data-action]")?.dataset.action; if (!action) return;
    if (action === "new-note") openCreateDialog("note"); if (action === "new-folder") openCreateDialog("folder"); if (action === "new-menu") openCreateDialog("note");
    if (action === "download-note") downloadNote(); if (action === "note-menu" && currentNote()) openItemMenu("note", currentNote().id);
    if (action === "import") $("#importInput").click(); if (action === "import-folder") $("#folderInput").click(); if (action === "export-vault") exportVault();
    if (action === "fullscreen-preview") { setMobilePane("preview"); $("#markdownPreview").requestFullscreen?.().catch(() => toast("Tela cheia não é suportada neste dispositivo.")); }
  });
  document.addEventListener("keydown", event => {
    const command = event.ctrlKey || event.metaKey;
    if (command && event.key.toLowerCase() === "s") { event.preventDefault(); flushSave(); }
    if (command && event.key.toLowerCase() === "n") { event.preventDefault(); openCreateDialog("note"); }
    if (command && event.shiftKey && event.key.toLowerCase() === "f") { event.preventDefault(); openCreateDialog("folder"); }
    if (command && event.key.toLowerCase() === "g") { event.preventDefault(); setRoute("graph"); }
  });
  addEventListener("beforeunload", () => { if (state.saveTimer) flushSave(); for (const url of state.attachmentUrls.values()) URL.revokeObjectURL(url); });
}

async function init() {
  setupEvents(); setupSpeech();
  try {
    await initVault(); await loadSettings(); await refreshData({ preserveSelection: false }); await updateStorageEstimate();
    const savedVoice = $("#voiceSelect").dataset.saved; if (savedVoice) setTimeout(() => { $("#voiceSelect").value = savedVoice; }, 100);
    const route = location.hash.slice(1); if (["workspace", "search", "graph", "files", "settings"].includes(route)) setRoute(route);
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(() => {});
  } catch (error) {
    console.error(error); toast(`Não foi possível abrir o cofre local: ${error.message}`); $("#saveState").textContent = "Cofre indisponível";
  }
}

init();
