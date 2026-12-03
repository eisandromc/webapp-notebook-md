const DB_NAME = "mdata-db";
const DB_VERSION = 1;
const MAX_NOTE_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

const id = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const now = () => new Date().toISOString();
const request = value => new Promise((resolve, reject) => {
  value.onsuccess = () => resolve(value.result);
  value.onerror = () => reject(value.error);
});
const complete = transaction => new Promise((resolve, reject) => {
  transaction.oncomplete = resolve;
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error ?? new Error("Transação cancelada"));
});

let databasePromise;
function openDatabase() {
  if (!databasePromise) databasePromise = new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, DB_VERSION);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      if (!db.objectStoreNames.contains("folders")) db.createObjectStore("folders", { keyPath: "id" });
      if (!db.objectStoreNames.contains("notes")) db.createObjectStore("notes", { keyPath: "id" });
      if (!db.objectStoreNames.contains("attachments")) db.createObjectStore("attachments", { keyPath: "id" });
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "key" });
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  return databasePromise;
}

async function getAll(storeName) {
  const db = await openDatabase();
  return request(db.transaction(storeName).objectStore(storeName).getAll());
}

async function put(storeName, value) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(value);
  await complete(transaction);
  return value;
}

async function get(storeName, key) {
  const db = await openDatabase();
  return request(db.transaction(storeName).objectStore(storeName).get(key));
}

export function cleanName(input, { note = false } = {}) {
  let value = String(input ?? "").trim();
  if (note) value = value.replace(/\.(md|markdown)$/i, "");
  if (!value || value === "." || value === "..") throw new Error("Informe um nome válido.");
  if (/[\\/\u0000-\u001f]/.test(value) || value.includes("..")) throw new Error("O nome contém caracteres não permitidos.");
  value = value.replace(/[. ]+$/g, "").slice(0, 80);
  if (!value) throw new Error("Informe um nome válido.");
  return note ? `${value}.md` : value;
}

async function assertUnique(storeName, name, folderId, ignoredId = null) {
  const items = await getAll(storeName);
  if (items.some(item => !item.deletedAt && item.id !== ignoredId && item.folderId === folderId && item.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) {
    throw new Error("Já existe um item com esse nome neste local.");
  }
}

export async function initVault() {
  await openDatabase();
  const notes = await getAll("notes");
  if (notes.length) return;
  const rootId = "folder-estudos";
  const projectsId = "folder-projetos";
  const refsId = "folder-referencias";
  const folders = [
    { id: rootId, name: "Estudos", folderId: null, createdAt: now(), updatedAt: now(), deletedAt: null },
    { id: projectsId, name: "Projetos", folderId: null, createdAt: now(), updatedAt: now(), deletedAt: null },
    { id: refsId, name: "Referências", folderId: null, createdAt: now(), updatedAt: now(), deletedAt: null }
  ];
  const seededNotes = [
    { id: "note-welcome", name: "Bem-vindo ao MData.md", folderId: rootId, createdAt: now(), updatedAt: now(), deletedAt: null, content: "# Bem-vindo ao MData\n\nSeu espaço **local-first** para escrever, conectar e ouvir conhecimento.\n\n- Crie notas e pastas\n- Use `[[wikilinks]]` para formar conexões\n- Adicione tags como #mdata e #local\n- Importe e baixe Markdown\n\nContinue em [[Arquitetura local]] e depois explore o [[Grafo de conhecimento]]." },
    { id: "note-local", name: "Arquitetura local.md", folderId: projectsId, createdAt: now(), updatedAt: now(), deletedAt: null, content: "# Arquitetura local\n\nO conteúdo fica no **IndexedDB deste navegador**. O aplicativo não possui backend, analytics ou telemetria.\n\n> Faça backups periódicos para poder mover o cofre entre dispositivos.\n\nRelacionada a [[Bem-vindo ao MData]] e [[Grafo de conhecimento]].\n\n#mdata #privacidade" },
    { id: "note-graph", name: "Grafo de conhecimento.md", folderId: refsId, createdAt: now(), updatedAt: now(), deletedAt: null, content: "# Grafo de conhecimento\n\nO grafo 2D mostra conexões explícitas por `[[wikilinks]]` e relações contextuais por tags compartilhadas.\n\n- Linha contínua: wikilink\n- Linha tracejada: tag compartilhada\n\nVoltar para [[Arquitetura local]].\n\n#mdata #visualização" }
  ];
  const db = await openDatabase();
  const transaction = db.transaction(["folders", "notes"], "readwrite");
  folders.forEach(item => transaction.objectStore("folders").put(item));
  seededNotes.forEach(item => transaction.objectStore("notes").put(item));
  await complete(transaction);
}

export async function listFolders({ deleted = false } = {}) {
  return (await getAll("folders")).filter(item => deleted ? Boolean(item.deletedAt) : !item.deletedAt).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export async function listNotes({ deleted = false } = {}) {
  return (await getAll("notes")).filter(item => deleted ? Boolean(item.deletedAt) : !item.deletedAt).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export const listAttachments = () => getAll("attachments");
export const getNote = noteId => get("notes", noteId);
export const getAttachment = attachmentId => get("attachments", attachmentId);

export async function createFolder({ name, folderId = null }) {
  const safeName = cleanName(name);
  await assertUnique("folders", safeName, folderId);
  return put("folders", { id: id(), name: safeName, folderId, createdAt: now(), updatedAt: now(), deletedAt: null });
}

export async function createNote({ name, folderId = null, content = "# Nova nota\n\nComece a escrever…" }) {
  const safeName = cleanName(name, { note: true });
  if (new Blob([content]).size > MAX_NOTE_BYTES) throw new Error("A nota excede o limite local de 2 MB.");
  await assertUnique("notes", safeName, folderId);
  return put("notes", { id: id(), name: safeName, folderId, content, createdAt: now(), updatedAt: now(), deletedAt: null });
}

export async function saveNote(note) {
  if (!note?.id) throw new Error("Nota inválida.");
  if (new Blob([note.content ?? ""]).size > MAX_NOTE_BYTES) throw new Error("A nota excede o limite local de 2 MB.");
  return put("notes", { ...note, name: cleanName(note.name, { note: true }), updatedAt: now() });
}

export async function renameItem(type, itemId, nextName) {
  const storeName = type === "folder" ? "folders" : "notes";
  const item = await get(storeName, itemId);
  if (!item) throw new Error("Item não encontrado.");
  const safeName = cleanName(nextName, { note: type !== "folder" });
  await assertUnique(storeName, safeName, item.folderId, itemId);
  return put(storeName, { ...item, name: safeName, updatedAt: now() });
}

export async function moveNote(noteId, folderId) {
  const item = await get("notes", noteId);
  if (!item) throw new Error("Nota não encontrada.");
  await assertUnique("notes", item.name, folderId, item.id);
  return put("notes", { ...item, folderId: folderId || null, updatedAt: now() });
}

export async function duplicateNote(noteId) {
  const item = await get("notes", noteId);
  if (!item) throw new Error("Nota não encontrada.");
  const base = item.name.replace(/\.md$/i, "");
  let candidate = `${base} — cópia.md`;
  let suffix = 2;
  const notes = await getAll("notes");
  while (notes.some(note => !note.deletedAt && note.folderId === item.folderId && note.name.toLowerCase() === candidate.toLowerCase())) candidate = `${base} — cópia ${suffix++}.md`;
  return createNote({ name: candidate, folderId: item.folderId, content: item.content });
}

export async function trashItem(type, itemId) {
  const storeName = type === "folder" ? "folders" : "notes";
  const item = await get(storeName, itemId);
  if (!item) throw new Error("Item não encontrado.");
  const deletedAt = now();
  await put(storeName, { ...item, deletedAt, updatedAt: deletedAt });
  const affected = [{ type, id: itemId }];
  if (type === "folder") {
    const notes = await getAll("notes");
    for (const note of notes.filter(note => note.folderId === itemId && !note.deletedAt)) {
      await put("notes", { ...note, deletedAt, updatedAt: deletedAt });
      affected.push({ type: "note", id: note.id });
    }
  }
  return affected;
}

export async function restoreItems(items) {
  for (const item of items) {
    const storeName = item.type === "folder" ? "folders" : "notes";
    const record = await get(storeName, item.id);
    if (record) await put(storeName, { ...record, deletedAt: null, updatedAt: now() });
  }
}

export async function saveAttachment(file) {
  if (!IMAGE_TYPES.has(file.type)) throw new Error("Formato de imagem não permitido.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("A imagem excede o limite de 8 MB.");
  const attachment = { id: id(), name: cleanName(file.name || "imagem"), type: file.type, size: file.size, blob: file, createdAt: now() };
  await put("attachments", attachment);
  return attachment;
}

export async function getSetting(key, fallback = null) {
  return (await get("settings", key))?.value ?? fallback;
}

export async function setSetting(key, value) {
  await put("settings", { key, value });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function exportVaultData() {
  const [folders, notes, attachments] = await Promise.all([getAll("folders"), getAll("notes"), getAll("attachments")]);
  return {
    format: "mdata-backup",
    version: 1,
    exportedAt: now(),
    folders,
    notes,
    attachments: await Promise.all(attachments.map(async item => ({ ...item, blob: undefined, dataUrl: await blobToDataUrl(item.blob) })))
  };
}

function dataUrlToBlob(value) {
  const [header, encoded] = String(value).split(",");
  const mime = header.match(/^data:([^;]+);base64$/)?.[1];
  if (!mime || !IMAGE_TYPES.has(mime)) throw new Error("Anexo inválido no backup.");
  const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}

export async function importVaultData(payload) {
  if (payload?.format !== "mdata-backup" || payload.version !== 1 || !Array.isArray(payload.notes) || !Array.isArray(payload.folders)) throw new Error("Backup MData inválido ou incompatível.");
  if (payload.notes.length > 5000 || payload.folders.length > 1000 || (payload.attachments?.length ?? 0) > 1000) throw new Error("O backup excede os limites de segurança.");
  const db = await openDatabase();
  const transaction = db.transaction(["folders", "notes", "attachments"], "readwrite");
  for (const folder of payload.folders) {
    if (!folder?.id) continue;
    transaction.objectStore("folders").put({ ...folder, name: cleanName(folder.name) });
  }
  for (const note of payload.notes) {
    if (!note?.id || typeof note.content !== "string" || new Blob([note.content]).size > MAX_NOTE_BYTES) continue;
    transaction.objectStore("notes").put({ ...note, name: cleanName(note.name, { note: true }) });
  }
  for (const attachment of payload.attachments ?? []) {
    if (!attachment?.id || !attachment.dataUrl) continue;
    const blob = dataUrlToBlob(attachment.dataUrl);
    if (blob.size > MAX_IMAGE_BYTES) continue;
    transaction.objectStore("attachments").put({ id: attachment.id, name: cleanName(attachment.name), type: blob.type, size: blob.size, blob, createdAt: attachment.createdAt ?? now() });
  }
  await complete(transaction);
}
