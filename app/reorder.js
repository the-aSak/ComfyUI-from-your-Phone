// Reordering list items while the list has the class "reordering": drag the ⠿ handle or use ⤒ ↑ ↓ ⤓.
import { h } from "./api.js";

const MOVES = [ // data-move, words for screen readers, icon
  ["top", "to the top", "M5 4h14M12 20V9M7 13l5-5 5 5"],
  ["up", "up", "M12 19V6M7 11l5-5 5 5"],
  ["down", "down", "M12 5v13M7 13l5 5 5-5"],
  ["bottom", "to the bottom", "M5 20h14M12 4v11M7 11l5 5 5-5"],
];

/** The ⤒ ↑ ↓ ⤓ buttons of a list item, shown while its list is reordering. name: what they move. */
export function orderButtons(name) {
  const span = h("span", { className: "order-btns" });
  span.innerHTML = MOVES.map(([move, , path]) => `<button class="icon-btn" data-move="${move}">`
    + `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`).join("");
  [...span.children].forEach((b, i) => b.setAttribute("aria-label", `Move ${name} ${MOVES[i][1]}`));
  return span;
}

/** Draws a list anew and puts the focus back on the same ⤒ ↑ ↓ ⤓ button of the same item: a move redraws the
 * Prompts tab at once and Tasks with the next poll, which would drop it (keyboard, screen reader). */
export function keepingFocus(draw) {
  const btn = document.activeElement?.closest?.("[data-move]");
  const id = btn?.closest("li[data-id]")?.dataset.id;
  draw();
  if (id) document.querySelector(`li[data-id="${CSS.escape(id)}"] [data-move="${btn.dataset.move}"]`)?.focus();
}

/** Moves an item to the top, one up, one down or to the bottom. Past the first or last place, ↑ and ↓ go on into
 * the neighbouring list, if lists are connected (cross). Returns the list it ended up in, or null if it didn't move. */
function moveItem(li, move, lists) {
  const list = li.parentElement;
  const items = [...list.children];
  const from = items.indexOf(li);
  const to = { top: 0, up: from - 1, down: from + 1, bottom: items.length - 1 }[move];
  if (to >= 0 && to < items.length && to !== from) {
    list.insertBefore(li, to < from ? items[to] : items[to].nextElementSibling);
  } else {
    const all = lists?.() ?? [];
    const next = (move === "up" || move === "down") && all[all.indexOf(list) + (move === "up" ? -1 : 1)];
    if (!next) return null;
    if (move === "up") next.append(li); // the end of the list above
    else next.prepend(li); // the start of the one below
  }
  li.querySelector(`[data-move="${move}"]`)?.focus();
  return li.parentElement;
}

/** Lets items be moved by their buttons or dragged by their .drag handle; onChange runs after each move. Lists may
 * be nested (categories with their prompts): each moves only its own items. Reordering: the list or one around it
 * has the class "reordering". Connected lists (lists: a function giving all of them, in order) let an item go from
 * one to another; then onCross(item, newList) runs instead of onChange. */
export function enableReorder(list, onChange, { lists = null, onCross = null } = {}) {
  const own = (el) => el?.closest("li")?.parentElement === list ? el.closest("li") : null;
  const done = (item, from) => (item.parentElement !== from && onCross ? onCross(item, item.parentElement) : onChange());
  list.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-move]");
    const item = own(btn);
    if (item && moveItem(item, btn.dataset.move, lists)) done(item, list);
  });
  list.addEventListener("dragstart", (e) => e.preventDefault()); // no native drag, it would cancel ours
  list.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".drag");
    const item = own(handle);
    if (!item || !list.closest(".reordering")) return;
    e.preventDefault();
    item.classList.add("dragging");
    // Listen on window: moving the item in the DOM drops pointer capture on the handle.
    const onMove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      // Connected lists: the one nearest the finger.
      const gap = (l) => { const r = l.getBoundingClientRect(); return Math.max(r.top - ev.clientY, ev.clientY - r.bottom, 0); };
      const target = lists ? lists().reduce((a, b) => (gap(b) < gap(a) ? b : a)) : list;
      const after = [...target.children].find((s) => {
        if (s === item) return false;
        const r = s.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      if (after !== item.nextElementSibling || target !== item.parentElement) target.insertBefore(item, after ?? null);
      if (ev.clientY < 90) window.scrollBy(0, -14);
      else if (ev.clientY > window.innerHeight - 170) window.scrollBy(0, 14);
    };
    const onUp = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      item.classList.remove("dragging");
      done(item, list);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
}
