export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

export function normalizeText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

export function noteTitle(name) {
  return String(name ?? "").replace(/\.(md|markdown)$/i, "");
}

export function extractTags(markdown) {
  const tags = new Set();
  const pattern = /(^|\s)#([\p{L}\p{N}_-]{2,40})/gu;
  for (const match of String(markdown ?? "").matchAll(pattern)) tags.add(match[2].toLocaleLowerCase("pt-BR"));
  return [...tags];
}

export function extractWikilinks(markdown) {
  return [...new Set([...String(markdown ?? "").matchAll(/\[\[([^\]|#]{1,120})(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g)].map(match => match[1].trim()).filter(Boolean))];
}

export function stripMarkdown(markdown) {
  return String(markdown ?? "")
    .replace(/^---[\s\S]*?---/m, " ")
    .replace(/```[\s\S]*?```/g, match => match.replace(/```\w*/g, " "))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, title, alias) => alias || title)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function safeHref(raw) {
  const value = String(raw ?? "").trim();
  if (/^(https?:|mailto:)/i.test(value)) return escapeHtml(value);
  if (/^(#|\.\.?\/)/.test(value)) return escapeHtml(value);
  return null;
}

function inline(source, attachmentUrls) {
  const code = [];
  let value = String(source ?? "").replace(/`([^`\n]+)`/g, (_, text) => {
    code.push(`<code>${escapeHtml(text)}</code>`);
    return `\u0000CODE${code.length - 1}\u0000`;
  });
  value = escapeHtml(value);
  value = value.replace(/!\[([^\]]*)\]\(attachment:\/\/([a-zA-Z0-9-]+)\)/g, (_, alt, attachmentId) => {
    const url = attachmentUrls?.get(attachmentId);
    return url ? `<img src="${escapeHtml(url)}" alt="${alt}" loading="lazy">` : `<span class="broken-image">Imagem local indisponível: ${alt || "sem descrição"}</span>`;
  });
  value = value.replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_, target, alias) => `<a href="#" data-note-title="${escapeHtml(target.trim())}">${escapeHtml((alias || target).trim())}</a>`);
  value = value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safe = safeHref(href);
    return safe ? `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>` : `${label} <small>(link bloqueado)</small>`;
  });
  value = value.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  value = value.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  value = value.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  value = value.replace(/~~([^~\n]+)~~/g, "<s>$1</s>");
  value = value.replace(/(^|\s)#([\p{L}\p{N}_-]{2,40})/gu, '$1<span class="tag">#$2</span>');
  value = value.replace(/\u0000CODE(\d+)\u0000/g, (_, index) => code[Number(index)]);
  return value;
}

export function renderMarkdown(markdown, { attachmentUrls = new Map() } = {}) {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let paragraph = [];
  let listType = null;
  let quote = [];
  let inCode = false;
  let codeLanguage = "";
  let codeLines = [];

  const flushParagraph = () => {
    if (paragraph.length) output.push(`<p>${inline(paragraph.join(" "), attachmentUrls)}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (listType) output.push(`</${listType}>`);
    listType = null;
  };
  const flushQuote = () => {
    if (quote.length) output.push(`<blockquote>${inline(quote.join(" "), attachmentUrls)}</blockquote>`);
    quote = [];
  };
  const flushBlocks = () => { flushParagraph(); closeList(); flushQuote(); };

  for (const line of lines) {
    const fence = line.match(/^```\s*([\w-]*)\s*$/);
    if (fence) {
      if (inCode) {
        output.push(`<pre><code${codeLanguage ? ` class="language-${escapeHtml(codeLanguage)}"` : ""}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCode = false;
        codeLines = [];
        codeLanguage = "";
      } else {
        flushBlocks();
        inCode = true;
        codeLanguage = fence[1];
      }
      continue;
    }
    if (inCode) { codeLines.push(line); continue; }
    if (!line.trim()) { flushBlocks(); continue; }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushBlocks();
      const level = heading[1].length;
      output.push(`<h${level}>${inline(heading[2], attachmentUrls)}</h${level}>`);
      continue;
    }
    const divider = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
    if (divider) { flushBlocks(); output.push("<hr>"); continue; }
    const blockquote = line.match(/^>\s?(.*)$/);
    if (blockquote) { flushParagraph(); closeList(); quote.push(blockquote[1]); continue; }
    const task = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (task) {
      flushParagraph(); flushQuote();
      if (listType !== "ul") { closeList(); listType = "ul"; output.push("<ul>"); }
      output.push(`<li class="task${task[1].toLowerCase() === "x" ? " done" : ""}">${inline(task[2], attachmentUrls)}</li>`);
      continue;
    }
    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph(); flushQuote();
      const nextType = unordered ? "ul" : "ol";
      if (listType !== nextType) { closeList(); listType = nextType; output.push(`<${nextType}>`); }
      output.push(`<li>${inline((unordered || ordered)[1], attachmentUrls)}</li>`);
      continue;
    }
    closeList(); flushQuote(); paragraph.push(line.trim());
  }
  if (inCode) output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  flushBlocks();
  return output.join("\n");
}
