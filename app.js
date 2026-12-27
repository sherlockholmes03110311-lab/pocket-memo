(() => {
  const STORAGE_KEY = "pocket_memo_notes_v1";
  const THEME_KEY = "pocket_memo_theme_v1";
  const INIT_KEY = "pocket_memo_initialized_v1";

  /** @type {Array<{id: string, title: string, content: string, pinned: boolean, updatedAt: number}>} */
  let notes = [];
  let selectedId = null;
  let searchQuery = "";
  let saveTimer = null;
  let toastTimer = null;
  let lastDeleted = null;

  // DOM refs
  const appShell = document.getElementById("app-shell");
  const noteList = document.getElementById("note-list");
  const noteCount = document.getElementById("note-count");
  const emptyList = document.getElementById("empty-list");
  const emptyTitle = document.getElementById("empty-title");
  const emptySub = document.getElementById("empty-sub");
  const searchInput = document.getElementById("search-input");
  const searchClear = document.getElementById("search-clear");
  const themeToggle = document.getElementById("theme-toggle");
  const themeColorMeta = document.getElementById("theme-color-meta");

  const newNoteFab = document.getElementById("new-note-fab");
  const newNoteDesktop = document.getElementById("new-note-desktop");
  const emptyCreateBtn = document.getElementById("empty-create-btn");

  const backBtn = document.getElementById("back-btn");
  const pinBtn = document.getElementById("pin-btn");
  const copyBtn = document.getElementById("copy-btn");
  const deleteBtn = document.getElementById("delete-btn");
  const editorHeader = document.getElementById("editor-header");
  const editorToolbar = document.getElementById("editor-toolbar");
  const editorEmpty = document.getElementById("editor-empty");
  const editorBody = document.getElementById("editor-body");
  const saveStatus = document.getElementById("save-status");
  const saveStatusText = document.getElementById("save-status-text");
  const metaUpdated = document.getElementById("meta-updated");
  const metaChars = document.getElementById("meta-chars");
  const titleInput = document.getElementById("note-title");
  const contentInput = document.getElementById("note-content");

  const toast = document.getElementById("toast");
  const toastMessage = document.getElementById("toast-message");
  const toastAction = document.getElementById("toast-action");

  let activeField = contentInput;
  let preferredColumnX = null;
  let repeatDelayTimer = null;
  let repeatIntervalTimer = null;
  let activeToolBtn = null;

  function generateId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function isDesktop() {
    return window.matchMedia("(min-width: 720px)").matches;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeColorMeta.setAttribute(
      "content",
      theme === "dark" ? "#151412" : "#F7F5F0"
    );
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }

  function loadTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") {
        applyTheme(saved);
        return;
      }
    } catch {
      // ignore
    }
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  function loadNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          notes = parsed;
        }
      }
      if (!localStorage.getItem(INIT_KEY) && notes.length === 0) {
        notes = [
          {
            id: generateId(),
            title: "ポケットメモへようこそ",
            content:
              "スマホからすぐ使えるシンプルなメモ帳です。\n\n・入力した内容は自動でブラウザに保存されます\n・右上のピンボタンで大切なメモを上に固定できます\n・検索バーからタイトル・本文をすばやく探せます\n・GitHub Pages に公開して、GitHub Copilot で機能追加もできます",
            pinned: true,
            updatedAt: Date.now(),
          },
        ];
        localStorage.setItem(INIT_KEY, "1");
        persistNotes();
      }
    } catch {
      notes = [];
    }
  }

  function persistNotes() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {
      showToast("保存できませんでした（容量を確認してください）");
    }
  }

  function formatRelativeTime(timestamp) {
    const now = Date.now();
    const diffSec = Math.floor((now - timestamp) / 1000);
    if (diffSec < 60) return "たった今";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}分前`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}時間前`;

    const d = new Date(timestamp);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(
      d.getMinutes()
    )}`;
  }

  function formatFullTime(timestamp) {
    const d = new Date(timestamp);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(
      d.getDate()
    )} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function getFilteredNotes() {
    const q = searchQuery.trim().toLowerCase();
    return [...notes]
      .filter((note) => {
        if (!q) return true;
        return (
          note.title.toLowerCase().includes(q) ||
          note.content.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }

  function getSelectedNote() {
    return notes.find((n) => n.id === selectedId) || null;
  }

  function renderPinSvg() {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 17v5"></path>
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path>
    </svg>`;
  }

  function renderList() {
    const filtered = getFilteredNotes();
    noteCount.textContent = String(notes.length);
    noteList.innerHTML = "";

    if (filtered.length === 0) {
      noteList.hidden = true;
      emptyList.hidden = false;
      if (searchQuery.trim()) {
        emptyTitle.textContent = "一致するメモがありません";
        emptySub.textContent = "別のキーワードで検索してみてください。";
      } else {
        emptyTitle.textContent = "メモはまだありません";
        emptySub.textContent = isDesktop()
          ? "「新規」ボタンから最初のメモを作成できます。"
          : "右下の「＋」ボタンから最初のメモを作成できます。";
      }
      return;
    }

    noteList.hidden = false;
    emptyList.hidden = true;

    const fragment = document.createDocumentFragment();
    for (const note of filtered) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "note-card";
      if (note.id === selectedId) {
        btn.classList.add("is-selected");
      }

      const top = document.createElement("div");
      top.className = "note-card-top";

      const titleEl = document.createElement("span");
      const displayTitle = note.title.trim() || "無題のメモ";
      titleEl.className = "note-card-title";
      if (!note.title.trim()) titleEl.classList.add("is-untitled");
      titleEl.textContent = displayTitle;
      top.appendChild(titleEl);

      if (note.pinned) {
        const pinEl = document.createElement("span");
        pinEl.className = "pin-badge";
        pinEl.title = "ピン留め中";
        pinEl.innerHTML = renderPinSvg();
        top.appendChild(pinEl);
      }

      const previewEl = document.createElement("div");
      previewEl.className = "note-card-preview";
      previewEl.textContent =
        note.content.replace(/\s+/g, " ").trim() || "本文なし";

      const metaEl = document.createElement("div");
      metaEl.className = "note-card-meta";
      metaEl.textContent = `${formatRelativeTime(note.updatedAt)} · ${
        note.content.length
      }文字`;

      btn.append(top, previewEl, metaEl);
      btn.addEventListener("click", () => selectNote(note.id));
      fragment.appendChild(btn);
    }
    noteList.appendChild(fragment);
  }

  function renderEditor() {
    const note = getSelectedNote();
    if (!note) {
      editorBody.hidden = true;
      editorToolbar.hidden = true;
      editorEmpty.hidden = false;
      pinBtn.disabled = true;
      copyBtn.disabled = true;
      deleteBtn.disabled = true;
      editorHeader.style.opacity = "0.65";
      return;
    }

    editorBody.hidden = false;
    editorToolbar.hidden = false;
    editorEmpty.hidden = true;
    pinBtn.disabled = false;
    copyBtn.disabled = false;
    deleteBtn.disabled = false;
    editorHeader.style.opacity = "1";

    titleInput.value = note.title;
    contentInput.value = note.content;
    activeField = contentInput;
    preferredColumnX = null;
    pinBtn.classList.toggle("is-active", note.pinned);
    pinBtn.setAttribute("aria-pressed", String(note.pinned));
    metaUpdated.textContent = `更新: ${formatFullTime(note.updatedAt)}`;
    metaChars.textContent = `${note.content.length}文字`;
    saveStatusText.textContent = "保存済み";
  }

  function selectNote(id) {
    selectedId = id;
    appShell.setAttribute("data-view", "editor");
    renderList();
    renderEditor();
  }

  function createNote() {
    const newNote = {
      id: generateId(),
      title: "",
      content: "",
      pinned: false,
      updatedAt: Date.now(),
    };
    notes.unshift(newNote);
    persistNotes();

    if (searchQuery.trim()) {
      searchQuery = "";
      searchInput.value = "";
      searchClear.hidden = true;
    }

    selectNote(newNote.id);
    titleInput.focus();
  }

  function scheduleSave() {
    const note = getSelectedNote();
    if (!note) return;

    note.title = titleInput.value;
    note.content = contentInput.value;
    note.updatedAt = Date.now();
    metaChars.textContent = `${note.content.length}文字`;
    metaUpdated.textContent = `更新: ${formatFullTime(note.updatedAt)}`;

    saveStatus.classList.add("is-saving");
    saveStatusText.textContent = "保存中...";

    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      persistNotes();
      saveStatus.classList.remove("is-saving");
      saveStatusText.textContent = "保存済み";
      renderList();
    }, 220);
  }

  function togglePin() {
    const note = getSelectedNote();
    if (!note) return;
    note.pinned = !note.pinned;
    persistNotes();
    pinBtn.classList.toggle("is-active", note.pinned);
    pinBtn.setAttribute("aria-pressed", String(note.pinned));
    renderList();
    showToast(note.pinned ? "ピン留めしました" : "ピン留めを解除しました");
  }

  async function copyNote() {
    const note = getSelectedNote();
    if (!note) return;
    const text = [note.title.trim(), note.content].filter(Boolean).join("\n\n");
    if (!text) {
      showToast("コピーする内容がありません");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("メモをコピーしました");
    } catch {
      const prevField = document.activeElement === titleInput || document.activeElement === contentInput
        ? document.activeElement
        : null;
      const prevStart = prevField ? prevField.selectionStart : null;
      const prevEnd = prevField ? prevField.selectionEnd : null;
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
      if (prevField) {
        prevField.focus({ preventScroll: true });
        if (prevStart !== null && prevEnd !== null) {
          prevField.setSelectionRange(prevStart, prevEnd);
        }
      }
      showToast("メモをコピーしました");
    }
  }

  function deleteNote() {
    const note = getSelectedNote();
    if (!note) return;
    const index = notes.findIndex((n) => n.id === note.id);
    if (index === -1) return;

    lastDeleted = { note, index };
    notes.splice(index, 1);
    persistNotes();

    if (isDesktop()) {
      const next = getFilteredNotes()[0];
      selectedId = next ? next.id : null;
    } else {
      selectedId = null;
      appShell.setAttribute("data-view", "list");
    }

    renderList();
    renderEditor();
    showToast("メモを削除しました", "元に戻す", undoDelete);
  }

  function undoDelete() {
    if (!lastDeleted) return;
    const { note, index } = lastDeleted;
    lastDeleted = null;
    const insertAt = Math.min(index, notes.length);
    notes.splice(insertAt, 0, note);
    persistNotes();
    selectNote(note.id);
    hideToast();
  }

  function showToast(message, actionLabel = "", onAction = null) {
    toastMessage.textContent = message;
    if (actionLabel && onAction) {
      toastAction.textContent = actionLabel;
      toastAction.hidden = false;
      toastAction.onclick = onAction;
    } else {
      toastAction.hidden = true;
      toastAction.onclick = null;
    }
    toast.hidden = false;

    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, actionLabel ? 4200 : 2200);
  }

  function hideToast() {
    toast.hidden = true;
    lastDeleted = null;
  }

  // ==========================================================================
  // Cursor & Edit Toolbar Helpers
  // ==========================================================================

  function prevCodePointIndex(text, pos) {
    if (pos <= 0) return 0;
    const prev = text.charCodeAt(pos - 1);
    if (pos >= 2 && prev >= 0xdc00 && prev <= 0xdfff) {
      const high = text.charCodeAt(pos - 2);
      if (high >= 0xd800 && high <= 0xdbff) {
        return pos - 2;
      }
    }
    return pos - 1;
  }

  function nextCodePointIndex(text, pos) {
    if (pos >= text.length) return text.length;
    const curr = text.charCodeAt(pos);
    if (pos + 1 < text.length && curr >= 0xd800 && curr <= 0xdbff) {
      const low = text.charCodeAt(pos + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        return pos + 2;
      }
    }
    return pos + 1;
  }

  function getLogicalLineBounds(text, pos) {
    const start = pos === 0 ? 0 : text.lastIndexOf("\n", pos - 1) + 1;
    const nextNl = text.indexOf("\n", pos);
    const end = nextNl === -1 ? text.length : nextNl;
    return { start, end };
  }

  function createMirrorForTextarea(textarea) {
    const style = window.getComputedStyle(textarea);
    const mirror = document.createElement("div");
    mirror.setAttribute("aria-hidden", "true");
    const props = [
      "boxSizing",
      "width",
      "paddingTop",
      "paddingRight",
      "paddingBottom",
      "paddingLeft",
      "borderTopWidth",
      "borderRightWidth",
      "borderBottomWidth",
      "borderLeftWidth",
      "fontFamily",
      "fontSize",
      "fontWeight",
      "fontStyle",
      "letterSpacing",
      "wordSpacing",
      "lineHeight",
      "textIndent",
      "textTransform",
      "tabSize",
    ];
    for (const prop of props) {
      mirror.style[prop] = style[prop];
    }
    mirror.style.position = "fixed";
    mirror.style.top = "-9999px";
    mirror.style.left = "-9999px";
    mirror.style.visibility = "hidden";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.overflowWrap = "break-word";
    mirror.style.wordBreak = style.wordBreak || "normal";
    mirror.style.pointerEvents = "none";
    document.body.appendChild(mirror);
    return mirror;
  }

  function measureCaretPos(mirror, text, index) {
    const before = text.slice(0, index);
    const after = text.slice(index) || "\u200b";
    mirror.textContent = before;
    const marker = document.createElement("span");
    marker.textContent = "\u200b";
    mirror.appendChild(marker);
    mirror.appendChild(document.createTextNode(after));
    return {
      x: marker.offsetLeft,
      y: marker.offsetTop,
      h: marker.offsetHeight || 20,
    };
  }

  function measureLineSegments(textarea, startIndex, endIndex) {
    const text = textarea.value;
    const mirror = createMirrorForTextarea(textarea);
    try {
      const origin = measureCaretPos(mirror, text, 0);
      const curr = measureCaretPos(mirror, text, startIndex);
      return { origin, curr, mirror };
    } catch {
      mirror.remove();
      return null;
    }
  }

  function moveVerticalLogical(textarea, pos, direction) {
    const text = textarea.value;
    const line = getLogicalLineBounds(text, pos);
    const col = pos - line.start;
    if (direction < 0) {
      if (line.start === 0) return null; // signal jump to title
      const prevLine = getLogicalLineBounds(text, line.start - 1);
      return Math.min(prevLine.start + col, prevLine.end);
    } else {
      if (line.end >= text.length) return text.length;
      const nextLine = getLogicalLineBounds(text, line.end + 1);
      return Math.min(nextLine.start + col, nextLine.end);
    }
  }

  function moveVerticalVisual(textarea, pos, direction) {
    const text = textarea.value;
    const mirror = createMirrorForTextarea(textarea);
    try {
      const curr = measureCaretPos(mirror, text, pos);
      if (preferredColumnX === null) {
        preferredColumnX = curr.x;
      }
      const targetX = preferredColumnX;
      const lineTol = Math.max(4, curr.h * 0.45);

      // Search within adjacent logical lines for speed
      const currLine = getLogicalLineBounds(text, pos);
      const minBound =
        direction < 0
          ? currLine.start === 0
            ? 0
            : getLogicalLineBounds(text, currLine.start - 1).start
          : currLine.start;
      const maxBound =
        direction > 0
          ? currLine.end >= text.length
            ? text.length
            : getLogicalLineBounds(text, currLine.end + 1).end
          : currLine.end;

      // Collect candidate visual-line positions strictly above/below current line
      let targetY = null;
      let bestPos = null;
      let bestDist = Infinity;

      if (direction < 0) {
        for (let i = prevCodePointIndex(text, pos); ; i = prevCodePointIndex(text, i)) {
          const p = measureCaretPos(mirror, text, i);
          if (p.y < curr.y - lineTol) {
            if (targetY === null) targetY = p.y;
            if (Math.abs(p.y - targetY) <= lineTol) {
              const dist = Math.abs(p.x - targetX);
              if (dist < bestDist) {
                bestDist = dist;
                bestPos = i;
              }
            } else {
              break;
            }
          }
          if (i <= minBound) break;
        }
        if (bestPos === null && currLine.start === 0) {
          // Already on very first visual line -> signal jump to title
          return null;
        }
        return bestPos !== null ? bestPos : 0;
      } else {
        for (let i = nextCodePointIndex(text, pos); ; i = nextCodePointIndex(text, i)) {
          const p = measureCaretPos(mirror, text, i);
          if (p.y > curr.y + lineTol) {
            if (targetY === null) targetY = p.y;
            if (Math.abs(p.y - targetY) <= lineTol) {
              const dist = Math.abs(p.x - targetX);
              if (dist < bestDist) {
                bestDist = dist;
                bestPos = i;
              }
            } else {
              break;
            }
          }
          if (i >= maxBound) break;
        }
        return bestPos !== null ? bestPos : text.length;
      }
    } catch {
      return moveVerticalLogical(textarea, pos, direction);
    } finally {
      mirror.remove();
    }
  }

  function scrollCaretIntoView(field) {
    if (field !== contentInput) return;
    const mirror = createMirrorForTextarea(field);
    try {
      const caret = measureCaretPos(mirror, field.value, field.selectionEnd ?? 0);
      const caretTop = field.offsetTop + caret.y;
      const caretBottom = caretTop + caret.h;
      const viewTop = editorBody.scrollTop;
      const viewBottom = viewTop + editorBody.clientHeight;
      const margin = 48;

      if (caretTop < viewTop + margin) {
        editorBody.scrollTop = Math.max(0, caretTop - margin);
      } else if (caretBottom > viewBottom - margin) {
        editorBody.scrollTop = caretBottom - editorBody.clientHeight + margin;
      }
    } catch {
      // ignore scroll errors
    } finally {
      mirror.remove();
    }
  }

  function getActiveEditorField() {
    if (document.activeElement === titleInput || document.activeElement === contentInput) {
      activeField = document.activeElement;
    }
    return activeField || contentInput;
  }

  function focusAndSetCaret(field, start, end = start) {
    activeField = field;
    if (document.activeElement !== field) {
      field.focus({ preventScroll: true });
    }
    field.setSelectionRange(start, end);
    scrollCaretIntoView(field);
  }

  function runEditorTool(tool) {
    if (!getSelectedNote()) return;

    if (tool === "copy-all") {
      copyNote();
      return;
    }

    const field = getActiveEditorField();
    const text = field.value;
    const start = field.selectionStart ?? text.length;
    const end = field.selectionEnd ?? start;

    if (tool === "left") {
      preferredColumnX = null;
      if (start !== end) {
        focusAndSetCaret(field, start);
      } else if (start > 0) {
        focusAndSetCaret(field, prevCodePointIndex(text, start));
      } else if (field === contentInput) {
        focusAndSetCaret(titleInput, titleInput.value.length);
      } else {
        focusAndSetCaret(field, 0);
      }
      return;
    }

    if (tool === "right") {
      preferredColumnX = null;
      if (start !== end) {
        focusAndSetCaret(field, end);
      } else if (end < text.length) {
        focusAndSetCaret(field, nextCodePointIndex(text, end));
      } else if (field === titleInput) {
        focusAndSetCaret(contentInput, 0);
      } else {
        focusAndSetCaret(field, text.length);
      }
      return;
    }

    if (tool === "up") {
      if (field === titleInput) {
        preferredColumnX = null;
        focusAndSetCaret(titleInput, 0);
        return;
      }
      const nextPos = moveVerticalVisual(contentInput, start, -1);
      if (nextPos === null) {
        preferredColumnX = null;
        focusAndSetCaret(titleInput, titleInput.value.length);
      } else {
        focusAndSetCaret(contentInput, nextPos);
      }
      return;
    }

    if (tool === "down") {
      if (field === titleInput) {
        preferredColumnX = null;
        focusAndSetCaret(contentInput, 0);
        return;
      }
      const nextPos = moveVerticalVisual(contentInput, end, 1);
      focusAndSetCaret(contentInput, nextPos === null ? contentInput.value.length : nextPos);
      return;
    }

    if (tool === "backspace") {
      preferredColumnX = null;
      if (start !== end) {
        field.setRangeText("", start, end, "end");
      } else if (start > 0) {
        const delStart = prevCodePointIndex(text, start);
        field.setRangeText("", delStart, start, "end");
      } else if (field === contentInput && titleInput.value.length > 0) {
        focusAndSetCaret(titleInput, titleInput.value.length);
        return;
      } else {
        focusAndSetCaret(field, start);
        return;
      }
      scheduleSave();
      focusAndSetCaret(field, field.selectionEnd ?? 0);
      return;
    }

    if (tool === "delete") {
      preferredColumnX = null;
      if (start !== end) {
        field.setRangeText("", start, end, "end");
      } else if (end < text.length) {
        const delEnd = nextCodePointIndex(text, end);
        field.setRangeText("", end, delEnd, "start");
      } else {
        focusAndSetCaret(field, end);
        return;
      }
      scheduleSave();
      focusAndSetCaret(field, field.selectionStart ?? 0);
    }
  }

  function stopToolRepeat() {
    clearTimeout(repeatDelayTimer);
    clearInterval(repeatIntervalTimer);
    repeatDelayTimer = null;
    repeatIntervalTimer = null;
    if (activeToolBtn) {
      activeToolBtn.classList.remove("is-pressed");
      activeToolBtn = null;
    }
  }

  // Event listeners
  newNoteFab.addEventListener("click", createNote);
  newNoteDesktop.addEventListener("click", createNote);
  emptyCreateBtn.addEventListener("click", createNote);

  backBtn.addEventListener("click", () => {
    clearTimeout(saveTimer);
    persistNotes();
    appShell.setAttribute("data-view", "list");
    renderList();
  });

  [titleInput, contentInput].forEach((field) => {
    field.addEventListener("focus", () => {
      activeField = field;
    });
    field.addEventListener("pointerdown", () => {
      preferredColumnX = null;
    });
    field.addEventListener("input", () => {
      preferredColumnX = null;
      scheduleSave();
    });
  });

  titleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      contentInput.focus();
    }
  });

  const REPEATABLE_TOOLS = new Set([
    "left",
    "right",
    "up",
    "down",
    "backspace",
    "delete",
  ]);

  editorToolbar.querySelectorAll("[data-tool]").forEach((btn) => {
    const tool = btn.getAttribute("data-tool");

    btn.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });

    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      stopToolRepeat();
      activeToolBtn = btn;
      btn.classList.add("is-pressed");
      runEditorTool(tool);

      if (REPEATABLE_TOOLS.has(tool)) {
        repeatDelayTimer = setTimeout(() => {
          repeatIntervalTimer = setInterval(() => {
            runEditorTool(tool);
          }, 68);
        }, 380);
      }
    });

    btn.addEventListener("click", (e) => {
      // Handle keyboard activation (Enter / Space) without double-firing touch/mouse
      if (e.detail === 0) {
        runEditorTool(tool);
      }
    });
  });

  window.addEventListener("pointerup", stopToolRepeat);
  window.addEventListener("pointercancel", stopToolRepeat);
  editorToolbar.addEventListener("pointerleave", stopToolRepeat);

  pinBtn.addEventListener("click", togglePin);
  copyBtn.addEventListener("click", copyNote);
  deleteBtn.addEventListener("click", deleteNote);

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    searchClear.hidden = !searchQuery;
    renderList();
  });

  searchClear.addEventListener("click", () => {
    searchQuery = "";
    searchInput.value = "";
    searchClear.hidden = true;
    searchInput.focus();
    renderList();
  });

  themeToggle.addEventListener("click", () => {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    applyTheme(current === "dark" ? "light" : "dark");
  });

  // Keep header and cursor toolbar pinned when mobile keyboard opens (iOS / Android)
  function syncVisualViewport() {
    if (!window.visualViewport || isDesktop()) {
      document.documentElement.style.removeProperty("--vvh");
      document.documentElement.style.removeProperty("--vv-top");
      return;
    }
    const vv = window.visualViewport;
    document.documentElement.style.setProperty(
      "--vvh",
      `${Math.round(vv.height)}px`
    );
    document.documentElement.style.setProperty(
      "--vv-top",
      `${Math.round(vv.offsetTop)}px`
    );
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncVisualViewport);
    window.visualViewport.addEventListener("scroll", syncVisualViewport);
  }
  window.addEventListener("resize", syncVisualViewport);
  window.addEventListener("orientationchange", () => {
    setTimeout(syncVisualViewport, 150);
  });
  [titleInput, contentInput].forEach((field) => {
    field.addEventListener("focus", () => {
      setTimeout(syncVisualViewport, 80);
      setTimeout(syncVisualViewport, 300);
    });
    field.addEventListener("blur", () => {
      setTimeout(syncVisualViewport, 120);
    });
  });

  // Init
  loadTheme();
  loadNotes();
  if (isDesktop() && notes.length > 0) {
    selectedId = getFilteredNotes()[0]?.id || null;
  }
  renderList();
  renderEditor();
  syncVisualViewport();
})();
