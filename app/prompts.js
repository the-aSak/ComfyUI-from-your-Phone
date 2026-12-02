// The Prompts tab (prompts and snippets) and the ☰ menu on text fields that saves and uses them.
import { $, closeOnBack, h, isoDateTime, openMenu, setSetting, setting, toast } from "./api.js";
import { addEntry, byCategory, deleteEntry, editEntry, libraryReady, moveEntry, onLibraryChange, reorder, syncLibrary, syncState, visible } from "./library.js";
import { pick } from "./picker.js";
import { enableReorder, keepingFocus, orderButtons } from "./reorder.js";

let kind = "prompt"; // the list shown: "prompt" or "snippet"
let open = null; // id of the expanded entry
let editing = null; // id being edited, "new", or null
// What the open editor holds, kept as it is typed: a redraw (typing a search, tapping another entry) builds the
// editor again from this, not from the saved entry. key: the id being edited, or "new".
let draft = null; // { key, entry, kind, name, text, category }

// Cut by characters, never inside an emoji (whose half the PC can't store).
const firstWords = (text) => [...text.trim().split(/\s+/).slice(0, 6).join(" ")].slice(0, 60).join("");
const nameOf = (e) => e.name || firstWords(e.text) || "(empty)";

// ---------- the tab ----------
/** Stores the draft (a new entry or the edited one) and closes the editor. */
function storeDraft() {
  const { entry, kind: type, text, category } = draft;
  const name = type === "prompt" ? draft.name.trim() : "";
  if (entry) {
    if (entry.kind !== type || entry.name !== name || entry.text !== text) editEntry(entry.id, { kind: type, name, text });
    // Only a real change moves it: a deleted category (or one of the other kind) shows as "No category" already.
    const shown = visible(`${type}-category`).some((c) => c.id === entry.category) ? entry.category : "";
    if (category !== shown) moveEntry(entry.id, category);
  } else addEntry(type, text, name, category);
  kind = type;
  editing = draft = null;
}

// Keeps what the open editor holds when it goes another way than Save or Cancel (another tab, say, after a
// stray swipe), so no typing is lost. A new one without a name is named by its first words, as on Save.
function keepDraft() {
  const d = draft?.key === editing ? draft : null;
  if (!d?.text.trim() || (d.entry && d.text === d.entry.text && d.name.trim() === d.entry.name && d.kind === d.entry.kind
    && d.category === (d.entry.category || ""))) {
    draft = null; // closed already, nothing typed, or nothing changed
    return;
  }
  storeDraft();
  toast(d.entry ? "Your changes were saved" : `Draft saved to ${d.kind === "prompt" ? "Prompts" : "Snippets"}`, "ok");
}

function editor(entry) {
  const key = entry?.id ?? "new";
  if (draft?.key !== key) {
    draft = { key, entry, kind: entry?.kind ?? kind, name: entry?.name ?? "", text: entry?.text ?? "", category: entry?.category || "" };
  }
  const d = draft;
  const nameInput = h("input", { type: "text", value: d.name, placeholder: "Name (optional)", maxLength: 200,
    oninput: () => (d.name = nameInput.value) });
  const text = h("textarea", { rows: 5, maxLength: 50000, value: d.text, oninput: () => (d.text = text.value) });
  // The categories of the chosen kind (prompts and snippets have their own), and a new one made right here.
  const NEW = "#new"; // never an id (ids are letters, digits and dashes)
  const catSelect = h("select", { "aria-label": "Category", onchange: () => {
    if (catSelect.value !== NEW) return void (d.category = catSelect.value);
    const name = prompt(`Name of the new ${d.kind} category`)?.trim();
    if (name) d.category = addEntry(`${d.kind}-category`, "", name); // the open editor stays (render waits for it)
    fillCategories();
  } });
  const fillCategories = () => {
    const cats = visible(`${d.kind}-category`);
    catSelect.replaceChildren(h("option", { value: "", textContent: "No category" }),
      ...cats.map((c) => h("option", { value: c.id, textContent: c.name })),
      h("option", { value: NEW, textContent: "+ New category…" }));
    d.category = cats.some((c) => c.id === d.category) ? d.category : "";
    catSelect.value = d.category;
  };
  // What follows the kind chosen here: the name (a snippet's text is its name), the placeholder, the categories.
  const showKind = () => {
    nameInput.hidden = d.kind === "snippet";
    text.placeholder = d.kind === "prompt" ? "Prompt" : "Snippet";
    fillCategories();
  };
  const segs = ["prompt", "snippet"].map((k) => h("button", { className: "seg", textContent: k === "prompt" ? "Prompt" : "Snippet",
    "aria-pressed": String(k === d.kind), onclick: () => {
      d.kind = k;
      segs.forEach((s, i) => s.setAttribute("aria-pressed", String(["prompt", "snippet"][i] === d.kind)));
      showKind();
    } }));
  showKind();
  const save = () => {
    if (!d.text.trim()) return toast("The text is empty", "bad");
    storeDraft();
    render();
  };
  return h("div", { className: "prompt-edit" }, nameInput, text, catSelect,
    h("div", { className: "prompt-actions" },
      h("div", { className: "segmented", role: "group", "aria-label": "Type" }, ...segs),
      h("span", { className: "spacer" }),
      h("button", { className: "chip", textContent: "Cancel", onclick: () => { editing = draft = null; render(); } }),
      h("button", { className: "chip primary-chip", textContent: "Save", onclick: save })));
}

function item(e) {
  const li = h("li", { className: `prompt-item${open === e.id ? " open" : ""}` });
  li.dataset.id = e.id;
  if (editing === e.id) {
    li.append(editor(e));
    return li;
  }
  const body = kind === "prompt"
    ? [h("span", { className: "item-title", textContent: nameOf(e) }),
      h("span", { className: "item-meta", textContent: isoDateTime(e.created) }),
      h("span", { className: "prompt-text", textContent: e.text })]
    : [h("span", { className: "prompt-text", textContent: e.text })];
  li.append(
    h("span", { className: "drag", "aria-hidden": "true", textContent: "⠿" }),
    h("button", { className: "prompt-main", "aria-expanded": String(open === e.id), onclick: () => { open = open === e.id ? null : e.id; render(); } }, ...body),
    orderButtons(nameOf(e)));
  if (open === e.id) {
    li.append(h("div", { className: "prompt-actions" },
      h("button", { className: "chip", textContent: "Edit", onclick: () => { keepDraft(); editing = e.id; render(); } }),
      h("button", { className: "chip danger", textContent: "Delete", onclick: () => {
        if (!confirm(`Delete this ${e.kind}? It is removed from all your devices.`)) return;
        deleteEntry(e.id);
        render();
      } })));
  }
  return li;
}

const ids = (list) => [...list.children].map((li) => li.dataset.id).filter(Boolean);
// The new order of what is shown, put into the places these had among all: a search hides some, and those keep
// their places (Audit 11 #10). all: every id of that list, in order.
const inPlaces = (all, shown) => {
  const moved = new Set(shown);
  let i = 0;
  return all.map((id) => (moved.has(id) ? shown[i++] : id));
};
// Every entry of a category ("" or null: none, or a deleted one), in order, whatever the search.
const allIn = (categoryId) => byCategory(kind).find((g) => (g.category?.id ?? "") === (categoryId || ""))?.entries.map((e) => e.id) ?? [];
const noun = () => (kind === "prompt" ? "prompt" : "snippet");

/** A category's heading (or "No category"), with its entries in a list of their own. Without any categories: just
 * the list, as before there were any. Reordering moves categories by their heading, entries within theirs. */
function section({ category, entries }, withHeads) {
  const sub = h("ul", { className: "list prompt-sublist" }, ...entries.map(item));
  // Dragged into another category's list (or moved past its first or last place by ↑ ↓): it takes that category.
  enableReorder(sub, () => reorder(inPlaces(allIn(category?.id), ids(sub))), {
    lists: () => [...$("#prompt-list").querySelectorAll(".prompt-sublist")],
    onCross: (li, to) => {
      const target = to.closest(".prompt-section").dataset.id ?? "";
      moveEntry(li.dataset.id, target);
      reorder(inPlaces(allIn(target), ids(to)));
    },
  });
  const li = h("li", { className: "prompt-section" });
  if (category) li.dataset.id = category.id;
  if (withHeads) {
    const count = h("span", { className: "item-meta", textContent: String(entries.length) });
    li.append(category
      ? h("div", { className: "section-head prompt-section-head" },
        h("span", { className: "drag", "aria-hidden": "true", textContent: "⠿" }),
        h("button", { className: "prompt-cat", "aria-haspopup": "menu", textContent: category.name, onclick: (e) => categoryMenu(e.currentTarget, category) }),
        count, orderButtons(category.name))
      : h("div", { className: "section-head prompt-section-head" }, h("h3", { textContent: "No category" }), count));
    if (!entries.length) sub.append(h("li", { className: "item-meta", textContent: `No ${noun()}s in it yet.` }));
  }
  li.append(sub);
  return li;
}

let closeCategoryMenu = null;
function categoryMenu(btn, category) {
  if (closeCategoryMenu) return closeCategoryMenu();
  const count = visible(kind).filter((e) => e.category === category.id).length;
  closeCategoryMenu = openMenu(btn, [
    { label: "Rename", run: () => {
      const name = prompt("Name of the category", category.name)?.trim();
      if (name && name !== category.name) editEntry(category.id, { name: [...name].slice(0, 200).join("") });
    } },
    { label: "Delete", hint: `its ${noun()}s stay, without a category`, run: () => {
      if (confirm(`Delete the category "${category.name}"? Its ${count} ${noun()}${count === 1 ? " stays" : "s stay"}, without a category.`)) {
        deleteEntry(category.id);
      }
    } },
  ], () => (closeCategoryMenu = null));
}

function render() {
  if ($("#view-prompts").hidden) return;
  for (const b of $("#prompt-kind").children) b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
  const terms = $("#prompt-search").value.toLowerCase().split(/\s+/).filter(Boolean);
  const all = visible(kind);
  const shown = all.filter((e) => terms.every((t) => `${e.name} ${e.text}`.toLowerCase().includes(t)));
  const groups = byCategory(kind, shown);
  const withHeads = groups.length > 1; // there are categories
  // Searching: only where something matches. Otherwise every category, empty ones too; "No category" when it has any,
  // and while reordering (to move entries back into it).
  const list = $("#prompt-list");
  const reordering = list.classList.contains("reordering");
  const sections = groups.filter((g) => (!terms.length && (g.category || reordering)) || g.entries.length || !withHeads);
  keepingFocus(() => list.replaceChildren(...(editing === "new" ? [h("li", { className: "prompt-item" }, editor(null))] : []),
    ...sections.map((g) => section(g, withHeads))));
  // While reordering "Done" stays, also when something is typed into the search (the user's wish after Audit 11).
  $("#prompt-reorder").hidden = !reordering && ((all.length < 2 && groups.length < 3) || terms.length > 0);
  $("#prompt-empty").hidden = shown.length > 0 || editing === "new" || (withHeads && !terms.length);
  $("#prompt-empty").textContent = all.length ? "No matches."
    : kind === "prompt" ? "No prompts yet. Tap + New, or save one from a text field (☰)."
      : "No snippets yet. Tap + New, or mark text in a workflow's field and tap Add snippet.";
  const s = syncState();
  $("#prompt-sync").textContent = s.ok === false
    ? `Not synced with the PC (${s.error}). Everything is kept on this phone.`
    : s.at ? `Synced with the PC · ${isoDateTime(s.at)}` : "Not synced with the PC yet.";
}

export function showPrompts() {
  render();
  syncLibrary();
}

export function leavePrompts() {
  keepDraft();
  editing = null;
  $("#prompt-list").classList.remove("reordering");
  $("#prompt-reorder").textContent = "Reorder";
}

export function initPrompts() {
  onLibraryChange(() => editing === null && render()); // an edit in progress isn't thrown away
  // The categories' order (each category's entries reorder in their own list, see section).
  enableReorder($("#prompt-list"), () => reorder(inPlaces(visible(`${kind}-category`).map((c) => c.id), ids($("#prompt-list")))));
  $("#prompt-new-category").addEventListener("click", () => {
    const name = prompt(`Name of the new ${noun()} category`)?.trim();
    if (name) addEntry(`${kind}-category`, "", [...name].slice(0, 200).join(""));
  });
  $("#prompt-kind").addEventListener("click", (e) => {
    const k = e.target.closest(".seg")?.dataset.kind;
    if (!k || k === kind) return;
    keepDraft();
    kind = k;
    open = editing = null;
    $("#prompt-search").value = "";
    render();
  });
  $("#prompt-search").addEventListener("input", render);
  $("#prompt-new").addEventListener("click", () => {
    keepDraft();
    editing = "new";
    render();
    $("#prompt-list textarea")?.focus();
  });
  $("#prompt-reorder").addEventListener("click", () => {
    const on = $("#prompt-list").classList.toggle("reordering");
    $("#prompt-reorder").textContent = on ? "Done" : "Reorder";
    render(); // shows "No category" even when empty, to move entries back into it
  });
}

// ---------- the ☰ menu on a text field ----------
const describePrompt = (e) => ({ name: nameOf(e), folder: e.text.replace(/\s+/g, " ").slice(0, 140) });

/** A kind's entries in the order of their categories, and the heading each goes under (null without categories). */
function grouped(k) {
  const groups = byCategory(k);
  const withHeads = groups.length > 1;
  const heading = new Map(groups.flatMap((g) => g.entries.map((e) => [e.id, withHeads ? g.category?.name ?? "No category" : null])));
  return { list: groups.flatMap((g) => g.entries), heading: (e) => heading.get(e.id) };
}

/** Snippets to tick in the order they should go in (numbered, with a live preview), under their categories'
 * headings. Resolves with the text to insert, joined by the separator when there are several, or undefined. */
function pickSnippets(list, heading) {
  return new Promise((resolve) => {
    const order = []; // ids, in the order they were tapped
    let sep = setting("snippetSeparator", ", ");
    const joined = () => order.map((id) => list.find((e) => e.id === id).text).join(sep.replace(/\\n/g, "\n"));
    const search = h("input", { type: "search", placeholder: "Search…", className: "picker-search", "aria-label": "Search snippets" });
    const sepInput = h("input", { type: "text", value: sep, "aria-label": "Separator", className: "sep-input" });
    const preview = h("p", { className: "snippet-preview", "aria-live": "polite" });
    const ul = h("ul", { className: "picker-list" });
    const insert = h("button", { className: "primary insert-btn" });
    const close = (value, viaBack = false) => {
      if (!viaBack) release();
      overlay.remove();
      resolve(value);
    };
    const release = closeOnBack(() => close(undefined, true));
    const render = () => {
      const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      let last;
      ul.replaceChildren(...list.filter((e) => terms.every((t) => e.text.toLowerCase().includes(t))).flatMap((e) => {
        const n = order.indexOf(e.id) + 1;
        const g = heading(e);
        const head = g && g !== last ? [h("li", { className: "picker-group", role: "presentation", textContent: g })] : [];
        last = g;
        return [...head, h("li", {}, h("button", { className: "picker-option snippet-option", "aria-pressed": String(n > 0),
          onclick: () => {
            if (n) order.splice(n - 1, 1); // untick: the ones after move up a number
            else order.push(e.id);
            render();
          } },
        h("span", { className: "order-badge", textContent: n || "" }),
        h("span", { className: "picker-name", textContent: e.text.replace(/\s+/g, " ") })))];
      }));
      if (!ul.children.length) ul.append(h("li", { className: "empty", textContent: "No matches" }));
      preview.textContent = order.length ? joined() : "Tap snippets in the order they should go in.";
      preview.classList.toggle("empty", !order.length);
      insert.disabled = !order.length;
      insert.textContent = order.length > 1 ? `Insert ${order.length} snippets` : "Insert snippet";
    };
    search.addEventListener("input", render);
    sepInput.addEventListener("input", () => {
      sep = sepInput.value;
      setSetting("snippetSeparator", sep);
      render();
    });
    insert.addEventListener("click", () => close(joined())); // one snippet: no separator
    const overlay = h("div", { className: "picker", role: "dialog", "aria-modal": "true", "aria-label": "Insert snippets" },
      h("div", { className: "picker-head" },
        h("button", { className: "icon-btn", "aria-label": "Close", textContent: "✕", onclick: () => close(undefined) }),
        h("strong", { textContent: "Insert snippets" })),
      search,
      h("label", { className: "sep-row" }, h("span", { textContent: "Separator" }), sepInput,
        h("small", { className: "item-meta", textContent: "\\n = new line" })),
      preview, ul, h("div", { className: "picker-foot" }, insert));
    document.body.append(overlay);
    render();
  });
}

/** Puts text into the field the way typing would (saved with the workflow). */
function setText(field, value, caret) {
  field.value = value;
  if (caret !== undefined) field.setSelectionRange(caret, caret);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/** The ☰ button for a text field (a textarea or a one-line input). */
/** Asks for a name and a category, and keeps the text as a prompt (from a field, or what a text node showed). The
 * text is taken as it is now, and the field is left alone. A <dialog>: above everything else (keyboard and bars
 * included), and the focus goes back where it was when it closes. The category chosen last is chosen again. */
export async function saveAsPrompt(text) {
  await libraryReady; // the categories
  const NEW = "#new"; // never an id
  const nameInput = h("input", { type: "text", value: firstWords(text), maxLength: 200, "aria-label": "Name" });
  const catSelect = h("select", { "aria-label": "Category" });
  const fill = (chosen) => {
    const cats = visible("prompt-category");
    catSelect.replaceChildren(h("option", { value: "", textContent: "No category" }),
      ...cats.map((c) => h("option", { value: c.id, textContent: c.name })),
      h("option", { value: NEW, textContent: "+ New category…" }));
    category = catSelect.value = cats.some((c) => c.id === chosen) ? chosen : ""; // deleted meanwhile: none
  };
  let category;
  fill(setting("promptCategory"));
  catSelect.addEventListener("change", () => {
    if (catSelect.value !== NEW) return void (category = catSelect.value);
    const name = prompt("Name of the new prompt category")?.trim();
    if (name) category = addEntry("prompt-category", "", name);
    fill(category);
  });
  const cancel = h("button", { type: "button", className: "chip", textContent: "Cancel" });
  const form = h("form", { method: "dialog" }, h("h3", { textContent: "Save as prompt" }), nameInput, catSelect,
    h("div", { className: "dialog-buttons" }, cancel, h("button", { className: "chip primary-chip", value: "save", textContent: "Save" })));
  const dialog = h("dialog", { className: "save-dialog", "aria-label": "Save as prompt" }, form);
  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (e) => e.stopPropagation()); // Escape closes this, not the viewer below too
  const closeBack = closeOnBack(() => dialog.close()); // Android's back closes it, as with the other overlays
  dialog.addEventListener("close", () => {
    closeBack();
    dialog.remove();
    if (dialog.returnValue !== "save") return;
    addEntry("prompt", text, nameInput.value.trim(), category);
    setSetting("promptCategory", category || null);
    const cat = visible("prompt-category").find((c) => c.id === category);
    toast(`Saved to Prompts${cat ? ` · ${cat.name}` : ""}`, "ok");
  });
  document.body.append(dialog);
  dialog.showModal();
  nameInput.select(); // like the browser's own question did: type to replace, or keep it
}

export function fieldMenu(field, label) {
  const btn = h("button", { className: "icon-btn field-menu", "aria-label": `Prompts for ${label}`, "aria-haspopup": "menu", textContent: "☰" });
  btn.addEventListener("pointerdown", (e) => e.preventDefault()); // the field keeps its focus and selection
  let close = null; // set while the menu is open
  btn.addEventListener("click", () => {
    if (close) return close();
    close = openMenu(btn, [
      { label: "Save as prompt", run: () => {
        if (!field.value.trim()) return toast("Nothing to save: the field is empty", "bad");
        saveAsPrompt(field.value);
      } },
      { label: "Load prompt…", hint: "replaces the text in this field", run: async () => {
        const { list, heading } = grouped("prompt");
        if (!list.length) return toast("No prompts saved yet", "bad");
        field.blur(); // closes the keyboard, which would push the top of the list out of sight
        const chosen = await pick("Load prompt", list, null, describePrompt, false, null, heading); // keyboard only when tapping search
        if (!chosen) return;
        if (field.value.trim() && field.value !== chosen.text && !confirm("Replace the text in this field with the prompt?")) return;
        setText(field, chosen.text);
      } },
    ], () => (close = null));
  });
  return btn;
}

/** "Add snippet" (the marked text; greyed out while nothing is marked) and "Insert snippets…" (at the cursor),
 * always shown under a text field, so nothing moves while typing or marking. */
export function snippetChips(field) {
  const add = h("button", { className: "chip", textContent: "Add snippet", onclick: () => {
    // Exactly as marked, spaces included: a snippet is inserted as it was saved.
    const marked = field.value.slice(field.selectionStart, field.selectionEnd);
    if (!marked.trim()) return; // nothing but spaces: not a snippet
    addEntry("snippet", marked);
    toast("Saved to Snippets", "ok");
  } });
  const insert = h("button", { className: "chip", textContent: "Insert snippets…", onclick: async () => {
    const { list, heading } = grouped("snippet");
    if (!list.length) return toast("No snippets saved yet", "bad");
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    field.blur(); // closes the keyboard (the cursor position is kept above)
    const text = await pickSnippets(list, heading);
    if (text === undefined) return;
    const before = field.value.slice(0, start);
    const after = field.value.slice(end);
    setText(field, before + text + after, before.length + text.length); // exactly as saved, nothing added
  } });
  // After the event: a tap places the cursor only once it's handled.
  const update = () => setTimeout(() => (add.disabled = field.selectionStart === field.selectionEnd));
  for (const type of ["select", "selectionchange", "input", "keyup", "pointerup", "focus"]) field.addEventListener(type, update);
  update();
  const row = h("div", { className: "snippet-chips" }, add, insert);
  row.addEventListener("pointerdown", (e) => e.preventDefault()); // the field keeps its keyboard and marking
  return row;
}
