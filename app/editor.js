// Workflow editor: one control per shared field, autosave, reorder and Generate.
import { $, api, audioThumb, describeFile, fileLabel, fileRef, h, keyboardOpen, openMenu, originalUrl, splitPath, thumbUrl, toast } from "./api.js";
import { paintMask } from "./mask.js";
import { pick } from "./picker.js";
import { fieldMenu, snippetChips } from "./prompts.js";
import { enableReorder, orderButtons } from "./reorder.js";
import { showTasks } from "./tasks.js";

const keyOf = (f) => `${f.node}/${f.input}`;
const BYPASS = "#bypass"; // in values: ids of the nodes switched off on the phone
const specCache = new Map(); // class_type -> object_info inputs
// values: what the controls show; touched: fields changed on the phone. Only touched fields are
// saved, so fields left alone keep following the PC when the workflow is shared again.
// edited: fields changed since opening. Saving sends only these, so a copy opened offline, older than
// what the PC has, never takes back the fields it didn't change.
let state = null; // { wf, values, touched, edited, count, saveTimer, dirty, uploading }

const changedValues = () => Object.fromEntries([...state.touched].map((k) => [k, state.values[k]]));

// Text fields grow to 40 % of the window. The keyboard shrinks the window: they shrink with it, so the
// buttons below a field stay in sight while typing.
addEventListener("resize", () => document.querySelectorAll("#field-list textarea").forEach((ta) => ta.grow?.()));

async function loadSpecs(classes) {
  await Promise.all([...new Set(classes)].filter((c) => !specCache.has(c)).map(async (c) => {
    try {
      const info = await api(`/api/object_info/${encodeURIComponent(c)}`);
      specCache.set(c, info[c]?.input ?? {});
    } catch {
      specCache.set(c, {}); // controls fall back to plain inputs
    }
  }));
}

function specOf(classType, input) {
  const d = specCache.get(classType) ?? {};
  return d.required?.[input] ?? d.optional?.[input] ?? null;
}

function comboOptions(spec) {
  if (!spec) return [];
  const [type, opts = {}] = spec;
  return Array.isArray(type) ? type : opts.options ?? [];
}

function defaultValue(field, inputs) {
  if (field.kind === "loras") {
    return Object.entries(inputs)
      .filter(([k]) => /^lora_\d+$/.test(k))
      .map(([, l]) => ({ on: !!l?.on, lora: l?.lora ?? "", strength: l?.strength ?? 1 }));
  }
  if (field.kind === "seed") {
    const v = inputs[field.input];
    return { mode: "random", value: Number.isInteger(v) && v >= 0 ? v : 0 };
  }
  if (field.kind === "image") return { image: inputs[field.input], mask: inputs.mask_data ?? null };
  if (field.kind === "note") return field.text ?? ""; // a note on the PC's canvas, not in the workflow
  return inputs[field.input];
}

// ---------- saving ----------

function setStatus(text, bad = false) {
  const el = $("#save-status");
  el.textContent = text;
  el.classList.toggle("bad", bad);
}

function set(key, value) {
  state.values[key] = value;
  state.touched.add(key);
  state.edited.add(key);
  state.dirty = true;
  setStatus("Saving…");
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveNow, 600);
}

// Values changed while the PC was away, per workflow id: { name, values }, only the fields changed. Only
// their latest state is kept, so reconnecting sends at most one request per workflow.
const PENDING = "pendingValues";
const KEPT = "Saved on this phone – goes to the PC when it's back.";
function readPending() {
  try {
    return JSON.parse(localStorage.getItem(PENDING)) ?? {};
  } catch {
    return {};
  }
}
/** False when the phone can't keep it (storage full, or none in private mode). */
function writePending(pending) {
  try {
    if (Object.keys(pending).length) localStorage.setItem(PENDING, JSON.stringify(pending));
    else localStorage.removeItem(PENDING);
    return true;
  } catch {
    return false;
  }
}
/** With values: only if nothing newer was kept meanwhile (typed while the request was on its way). */
function dropPending(id, values) {
  const pending = readPending();
  if (!(id in pending)) return;
  if (values && JSON.stringify(pending[id].values) !== JSON.stringify(values)) return;
  delete pending[id];
  writePending(pending);
}
const offline = () => document.body.classList.contains("offline");
const pcAway = (err) => err instanceof TypeError || [502, 503, 504].includes(err.status);
// The PC keeps what it has for the fields not sent, and answers with all values it keeps now.
const putValues = (id, values) => api(`api/workflows/${encodeURIComponent(id)}/values`, { method: "PUT", body: { values } });

// sw.js keeps the PC's last answer for each workflow, to show it offline. Saving updates that copy, so
// offline the phone shows what it saved last, not what it showed when the workflow was opened last.
let copying = Promise.resolve(); // one after another: each update builds on the one before
const copyUrl = (id) => new URL(`api/workflows/${encodeURIComponent(id)}`, location.href).href;
function keepCopy(id, changes) {
  copying = copying.then(async () => {
    const cache = await caches.open("data-v1"); // DATA in sw.js
    const url = copyUrl(id);
    const kept = await cache.match(url);
    if (kept && !Object.values(changes).includes(undefined)) await cache.put(url, Response.json({ ...(await kept.json()), ...changes }));
  }).catch(() => {}); // no copy kept, or no room: offline shows the older copy
}
// Deleted is deleted: no copy of its values stays on the phone either.
const dropCopy = (id) => (copying = copying.then(() => caches.open("data-v1")).then((cache) => cache.delete(copyUrl(id))).catch(() => {}));

export async function saveNow() {
  if (!state?.dirty) return;
  clearTimeout(state.saveTimer);
  const { wf } = state;
  // What changed since opening, plus what was kept from before (changed offline, not sent yet).
  const values = { ...readPending()[wf.id]?.values, ...Object.fromEntries([...state.edited].map((k) => [k, state.values[k]])) };
  state.dirty = false;
  // Kept on the phone first (synchronously), so neither the app closing nor a request cut off by the
  // PC going away loses the change. Dropped again once the PC has it.
  const kept = writePending({ ...readPending(), [wf.id]: { name: wf.phone_name || wf.name, values } });
  if (offline()) {
    if (kept) return setStatus(KEPT);
    state.dirty = true;
    return setStatus("Not saved: no room on this phone", true);
  }
  try {
    const saved = await putValues(wf.id, values);
    dropPending(wf.id, values);
    keepCopy(wf.id, { values: saved.values });
    if (state?.wf === wf) setStatus("Saved");
  } catch (err) {
    if (pcAway(err) && kept) {
      if (state?.wf === wf) setStatus(KEPT);
      return;
    }
    if (state?.wf === wf) {
      state.dirty = true;
      setStatus(`Not saved (${err.message})`, true);
    }
  }
}

/** Sends the values kept on the phone, one workflow after another; stops when the PC goes away again. */
let flushing = false;
export async function flushPending() {
  if (flushing) return;
  flushing = true;
  try {
    for (const [id, { name, values }] of Object.entries(readPending())) {
      if (offline()) break;
      if (state?.wf.id === id && document.body.classList.contains("editing")) { // the open workflow sends what its controls show now
        state.dirty = true;
        await saveNow();
        continue;
      }
      try {
        const saved = await putValues(id, values);
        dropPending(id);
        keepCopy(id, { values: saved.values });
      } catch (err) {
        // Gone or no longer valid on the PC: retrying wouldn't help. Anything else is tried again later.
        if (err.status === 404) toast(`"${name}" is no longer on the PC; its changes from this phone were dropped`, "bad");
        else if (err.status === 400) toast(`Changes to "${name}" not saved: ${err.message}`, "bad");
        else continue;
        dropPending(id);
      }
    }
  } finally {
    flushing = false;
  }
}

// ---------- controls ----------

function numberInput(spec, value, kind, onChange) {
  const opts = spec?.[1] ?? {};
  const input = h("input", {
    type: "number",
    inputMode: kind === "int" ? "numeric" : "decimal",
    step: opts.step ?? (kind === "int" ? 1 : "any"),
    value: value ?? "",
  });
  if (opts.min !== undefined) input.min = opts.min;
  if (opts.max !== undefined) input.max = opts.max;
  input.addEventListener("change", () => {
    let n = Number(input.value);
    if (input.value.trim() === "" || !Number.isFinite(n)) {
      input.value = value ?? "";
      return;
    }
    if (kind === "int") n = Math.round(n);
    if (opts.min !== undefined) n = Math.max(opts.min, n);
    if (opts.max !== undefined) n = Math.min(opts.max, n);
    input.value = value = n;
    onChange(n);
  });
  return input;
}

// Digits after the point, as written ("0.25" -> 2, "1e-7" -> 7).
const decimalsOf = (n) => {
  const [, digits = "", exp] = /^-?\d*\.?(\d*)(?:e-(\d+))?$/i.exec(String(n)) ?? [];
  return digits.length + Number(exp ?? 0);
};

/** −/+ beside a number field, like the image count beside Generate: by the field's step, rounded to the digits of
 * the step or of the value, whichever has more (0.1 + 0.2 gives 0.3; 1 + 0.25 gives 1.25). The field checks the range. */
function withStepper(input, label) {
  const step = Number(input.step) > 0 ? Number(input.step) : 0.1; // "any": a decimal number without a step of its own
  const nudge = (dir) => {
    const value = Number(input.value) || 0;
    input.value = Number((value + dir * step).toFixed(Math.max(decimalsOf(step), decimalsOf(value))));
    input.dispatchEvent(new Event("change"));
  };
  return h("div", { className: "num-stepper" },
    h("button", { className: "icon-btn", "aria-label": `Less ${label}`, textContent: "−", onclick: () => nudge(-1) }), input,
    h("button", { className: "icon-btn", "aria-label": `More ${label}`, textContent: "+", onclick: () => nudge(1) }));
}

function toggle(checked, label, onChange) {
  const btn = h("button", { className: "switch", role: "switch", "aria-checked": String(checked), "aria-label": label });
  btn.addEventListener("click", () => {
    checked = !checked;
    btn.setAttribute("aria-checked", String(checked));
    onChange(checked);
  });
  return btn;
}

function pickerButton(title, options, value, onChange) {
  const label = (v) => {
    const { name, folder } = splitPath(v);
    return [h("span", { className: "picker-name", textContent: name || "(none)" }),
      folder ? h("span", { className: "picker-folder", textContent: folder }) : ""];
  };
  const btn = h("button", { className: "select-btn" }, ...label(value));
  btn.addEventListener("click", async () => {
    const chosen = await pick(title, options, value);
    if (chosen === undefined) return;
    value = chosen;
    btn.replaceChildren(...label(value));
    onChange(value);
  });
  return btn;
}

function comboControl(field, spec, value, onChange) {
  const options = comboOptions(spec);
  if (!options.length) {
    const input = h("input", { type: "text", value: value ?? "" });
    input.addEventListener("input", () => onChange(input.value));
    return input;
  }
  if (options.length > 12) return pickerButton(field.label, options, value, onChange);
  const select = h("select", {}, ...options.map((o) => h("option", { value: o, textContent: o, selected: o === value })));
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function seedControl(field, spec, value, onChange) {
  let { mode, value: seed } = value;
  const max = Math.min(spec?.[1]?.max ?? Infinity, 2 ** 50 - 1); // the node's own limit; the PC rolls within it too (jobs.seed_range)
  const input = h("input", { type: "number", inputMode: "numeric", value: seed, min: 0, max, step: 1, "aria-label": `${field.label} value` });
  const buttons = ["random", "fixed"].map((m) => h("button", { className: "seg", textContent: m === "random" ? "Random" : "Fixed" }));
  const sync = () => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(["random", "fixed"][i] === mode)));
    input.disabled = mode === "random";
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    mode = ["random", "fixed"][i];
    sync();
    onChange({ mode, value: seed });
  }));
  input.addEventListener("change", () => {
    const n = Math.round(Number(input.value));
    if (!Number.isFinite(n) || n < 0) {
      input.value = seed;
      return;
    }
    input.value = seed = Math.min(n, max);
    onChange({ mode, value: seed });
  });
  sync();
  return h("div", { className: "seed" }, h("div", { className: "segmented", role: "group", "aria-label": "Seed mode" }, ...buttons), input);
}

function lorasControl(loras, loraOptions, onChange) {
  // Inactive LoRAs are folded away; a row switched off stays visible until the list is redrawn.
  const items = loras.map((l) => ({ ...l, visible: l.on }));
  let showInactive = false;
  const box = h("div", { className: "loras" });
  const emit = () => onChange(items.map(({ on, lora, strength }) => ({ on, lora, strength })));

  const row = (l) => {
    const strength = numberInput([null, { step: 0.05 }], l.strength, "float", (n) => {
      l.strength = n;
      emit();
    });
    strength.classList.add("strength");
    strength.setAttribute("aria-label", `Strength of ${splitPath(l.lora).name}`);
    const el = h("div", { className: `lora${l.on ? "" : " off"}` },
      toggle(l.on, `Enable ${splitPath(l.lora).name}`, (on) => {
        l.on = on;
        el.classList.toggle("off", !on);
        emit();
      }),
      pickerButton("LoRA", loraOptions, l.lora, (v) => {
        l.lora = v;
        emit();
      }),
      strength,
      h("button", { className: "icon-btn", "aria-label": `Remove ${splitPath(l.lora).name}`, textContent: "✕", onclick: () => {
        items.splice(items.indexOf(l), 1);
        emit();
        render();
      } }));
    return el;
  };

  const render = () => {
    const shown = items.filter((l) => l.on || l.visible || showInactive);
    shown.forEach((l) => (l.visible = true));
    const hidden = items.length - shown.length;
    box.replaceChildren(
      ...(shown.length ? shown.map(row) : [h("p", { className: "muted", textContent: "No active LoRAs" })]),
      h("div", { className: "lora-actions" },
        h("button", { className: "chip", textContent: "+ Add LoRA", onclick: async () => {
          const chosen = await pick("Add LoRA", loraOptions, null);
          if (chosen === undefined) return;
          items.push({ on: true, lora: chosen, strength: 1, visible: true });
          emit();
          render();
        } }),
        hidden || showInactive ? h("button", { className: "chip", textContent: showInactive ? "Hide inactive" : `Show ${hidden} inactive`, onclick: () => {
          showInactive = !showInactive;
          if (!showInactive) items.forEach((l) => (l.visible = l.on));
          render();
          // Folding a long list away would leave the page far below it: back to this card.
          const card = box.closest(".field");
          if (!showInactive && card && card.getBoundingClientRect().top < $(".topbar").offsetHeight) {
            card.scrollIntoView({ block: "start" });
          }
        } }) : null));
  };
  render();
  return box;
}

function control(field, value, prompt, loraOptions) {
  const classType = prompt[field.node]?.class_type;
  const spec = specOf(classType, field.input);
  const owner = state; // a change arriving late (an upload) after another workflow was opened, or Reset, is dropped
  const onChange = (v) => state === owner && set(keyOf(field), v);
  switch (field.kind) {
    case "note": // edits are kept with the workflow but change nothing in it
    case "text": {
      const ta = h("textarea", { rows: 3, value: value ?? "" });
      const grow = () => {
        ta.style.height = "auto";
        ta.style.height = `${Math.min(ta.scrollHeight + 2, window.innerHeight * 0.4)}px`;
      };
      ta.addEventListener("input", () => {
        grow();
        onChange(ta.value);
      });
      requestAnimationFrame(grow);
      ta.grow = grow; // again when the keyboard opens or closes (see regrow)
      return ta;
    }
    case "string": {
      // One line to type in (Enter does nothing), but it keeps line breaks that come with a loaded
      // prompt or a paste, where a plain input would silently drop them.
      const ta = h("textarea", { rows: 1, className: "one-line", value: value ?? "" });
      const grow = () => {
        ta.style.height = "auto";
        ta.style.height = `${Math.min(ta.scrollHeight + 2, window.innerHeight * 0.4)}px`;
      };
      ta.addEventListener("keydown", (e) => e.key === "Enter" && e.preventDefault());
      ta.addEventListener("input", () => {
        grow();
        onChange(ta.value);
      });
      requestAnimationFrame(grow);
      ta.grow = grow;
      return ta;
    }
    case "int":
    case "float":
      return withStepper(numberInput(spec, value, field.kind, onChange), field.label);
    case "bool":
      return toggle(!!value, field.label, onChange);
    case "combo":
      return field.media ? mediaControl(field, spec, value, onChange) : comboControl(field, spec, value, onChange);
    case "seed":
      return seedControl(field, spec, value, onChange);
    case "loras":
      return lorasControl(value ?? [], loraOptions, onChange);
    case "image":
      return imageControl(field, spec, value, prompt, onChange);
    case "bypass":
      return null; // a card with just the node's switch
    default:
      return h("p", { className: "muted", textContent: String(value) });
  }
}

// ---------- image + mask ----------

/** "phone/a.jpg" or "a.png [output]" -> its thumbnail, turned like the loader turns it. */
const inputThumb = (name, size) => thumbUrl(fileRef(name), size);

const megabytes = (bytes) => `${Math.ceil(bytes / 1048576)} MB`;

/** Sends a photo, video or audio file from the phone to input/phone; returns its name for the loader.
 * onProgress(0…1) while it goes; onStart(abort) hands over a way to stop it (the error then has .cancelled).
 * Errors say why, in words. */
async function upload(file, onProgress, onStart) {
  const { max_upload: limit } = await api("api/status").catch(() => {
    throw new Error("the PC can't be reached");
  });
  if (limit && file.size > limit) {
    throw new Error(`it's ${megabytes(file.size)}, and ComfyUI takes at most ${megabytes(limit)} (more if you start it with --max-upload-size)`);
  }
  // No extension in the name: from its type ("video/mp4" -> .mp4), else .jpg
  const fromType = { "video/quicktime": "mov", "audio/mpeg": "mp3" }[file.type] ?? /^\w+\/(\w+)$/.exec(file.type)?.[1];
  const ext = (/\.\w+$/.exec(file.name)?.[0] ?? (fromType ? `.${fromType}` : ".jpg")).toLowerCase();
  const form = new FormData();
  form.append("image", file, `phone-${Date.now()}${ext}`); // ComfyUI's upload takes any file under this name
  form.append("subfolder", "phone");
  form.append("type", "input");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); // unlike fetch, it tells how far the upload is
    xhr.open("POST", "/api/upload/image");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status === 413) return reject(new Error(`it's too large for ComfyUI (at most ${megabytes(limit)})`));
      if (xhr.status !== 200) return reject(new Error("the PC didn't take the file"));
      try {
        const data = JSON.parse(xhr.responseText);
        resolve(data.subfolder ? `${data.subfolder}/${data.name}` : data.name);
      } catch {
        reject(new Error("the PC's answer was unreadable"));
      }
    };
    xhr.onerror = () => reject(new Error("the connection to the PC broke off. Try again, and keep the app open while it uploads"));
    xhr.onabort = () => reject(Object.assign(new Error("cancelled"), { cancelled: true }));
    xhr.send(form);
    onStart(() => xhr.abort()); // after send: only then does abort() end the promise
  });
}

/** Uploads for a field: its caption shows the progress, and after a second "Cancel upload" takes the place of
 * its buttons (quick uploads never show it). Returns the file's name, or undefined if cancelled or failed. */
async function uploadInField(file, what, caption, actions) {
  const owner = state; // counted per workflow: Generate waits for all of its uploads
  owner.uploading = (owner.uploading ?? 0) + 1;
  let abort = null;
  let stop = false; // tapped while the PC was still being asked for its limit: stop as soon as sending starts
  const later = setTimeout(() => actions.replaceChildren(h("button", { className: "chip", textContent: "Cancel upload",
    onclick: () => ((stop = true), abort?.()) })), 1000);
  caption.textContent = "Uploading…";
  try {
    const name = await upload(file, (p) => (caption.textContent = `Uploading… ${Math.round(p * 100)} %. Keep the app open.`),
      (a) => ((abort = a), stop && a()));
    if (state !== owner) toast(`The ${what} is on the PC now, but its workflow was closed meanwhile. It's at the top of "From PC".`);
    return name;
  } catch (err) {
    if (err.cancelled) toast("Upload cancelled");
    else toast(`Couldn't upload the ${what}: ${err.message}`, "bad");
    return undefined;
  } finally {
    clearTimeout(later);
    owner.uploading--;
  }
}

/** Files of this kind on the PC (input and output folders, newest first); asked anew so new files show up. */
async function pcFiles(kind, spec) {
  try {
    return await api(`api/files?kind=${kind}`);
  } catch {
    return comboOptions(spec); // offline: the loader's list from when the workflow was opened (input folder only)
  }
}

/** Lets you pick one of the PC's files; undefined when closed without a choice. */
async function pickPcFile(kind, spec, current) {
  const files = await pcFiles(kind, spec);
  if (!files.length) {
    toast(`No ${kind === "audio" ? "audio files" : `${kind}s`} in ComfyUI's input or output folder`, "bad");
    return undefined;
  }
  const thumb = kind === "audio" ? () => audioThumb : (o) => thumbUrl(fileRef(o), 512);
  return pick(`${kind === "image" ? "Pictures" : kind === "video" ? "Videos" : "Audio"} on the PC`, files, current, describeFile, false, thumb);
}

/** Video or audio: a player for the chosen file, then "Choose video/audio" (from the phone) and "From PC". */
function mediaControl(field, spec, value, onChange) {
  const kind = field.media;
  const box = h("div", { className: "image-field" });
  const fileInput = h("input", { type: "file", accept: `${kind}/*`, hidden: true });
  const caption = h("p", { className: "item-meta" });
  const choose = (name) => {
    value = name;
    onChange(name);
    render();
  };

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    const name = await uploadInField(file, kind, caption, box.querySelector(".image-actions"));
    if (name) choose(name);
    else render(); // the buttons back
  });

  function render() {
    caption.textContent = value ? fileLabel(value) : `No ${kind} chosen`;
    box.replaceChildren(
      // preload=metadata: only the start of the file, to show its first frame and length
      value ? h(kind, { className: "media-preview", src: originalUrl(fileRef(value)), controls: true, preload: "metadata",
        playsInline: true, onerror: (e) => e.target.remove() }) : null,
      caption,
      h("div", { className: "image-actions" },
        h("button", { className: "chip", textContent: `Choose ${kind}`, onclick: () => fileInput.click() }),
        h("button", { className: "chip", textContent: "From PC", onclick: async () => {
          const chosen = await pickPcFile(kind, spec, value);
          if (chosen !== undefined && chosen !== value) choose(chosen);
        } })),
      fileInput);
  }

  render();
  return box;
}

function imageControl(field, spec, value, prompt, onChange) {
  // value: { image, mask }; mask null = the PC's mask, "" = none
  let current = typeof value === "string" ? { image: value, mask: null } : { ...value };
  const node = prompt[field.node] ?? { inputs: {} };
  const trix = "mask_data" in node.inputs;
  // Load Image keeps its mask in the picture's transparency (the server makes a copy with the painted
  // mask); offered only when the workflow uses its MASK output.
  const maskUsed = Object.values(prompt).some((n) => Object.values(n.inputs).some((v) => Array.isArray(v) && v[0] === field.node && v[1] === 1));
  const hasMask = trix || (node.class_type === "LoadImage" && maskUsed);
  const box = h("div", { className: "image-field" });
  const fileInput = h("input", { type: "file", accept: "image/*", hidden: true });

  const update = (next) => {
    current = next;
    onChange({ ...current });
    render();
  };

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    const name = await uploadInField(file, "photo", caption, box.querySelector(".image-actions"));
    if (name) update({ image: name, mask: hasMask ? "" : null }); // a new photo starts without a mask; an old one wouldn't fit
    else render(); // the buttons back
  });

  const caption = h("p", { className: "item-meta" });
  function render() {
    const mask = current.mask ?? (trix ? node.inputs.mask_data : "");
    const pcMask = !trix && current.mask === null; // a Load Image mask painted on the PC isn't shown here
    caption.textContent = `${fileLabel(current.image)}${hasMask ? (mask ? " · mask painted" : pcMask ? " · mask as on the PC" : " · no mask yet") : ""}`;
    box.replaceChildren(
      h("button", { className: "image-preview", "aria-label": hasMask ? "Paint mask" : "Choose photo",
        onclick: () => (hasMask ? openPainter(mask) : fileInput.click()) },
        h("img", { src: inputThumb(current.image, 1600), alt: "" }),
        mask ? h("img", { className: "mask-overlay", src: mask, alt: "" }) : null),
      caption,
      h("div", { className: "image-actions" },
        h("button", { className: "chip", textContent: "Choose photo", onclick: () => fileInput.click() }),
        h("button", { className: "chip", textContent: "From PC", onclick: fromPC }),
        hasMask ? h("button", { className: "chip", textContent: "Paint mask", onclick: () => openPainter(mask) }) : null,
        hasMask && mask ? h("button", { className: "chip", textContent: "Clear mask", onclick: () => update({ ...current, mask: "" }) }) : null),
      fileInput);
  }

  async function fromPC() {
    const chosen = await pickPcFile("image", spec, current.image);
    if (chosen !== undefined && chosen !== current.image) update({ image: chosen, mask: hasMask ? "" : null });
  }

  async function openPainter(mask) {
    const result = await paintMask(inputThumb(current.image, 1600), mask);
    if (result !== undefined) update({ ...current, mask: result });
  }

  render();
  return box;
}

// ---------- reorder ----------

/** Sends the order as shown, and the sections with it (workflows.py set_order). redraw: after a field went into
 * another section, so empty sections and the hints in them are right again. */
async function saveOrder(redraw = false) {
  const list = $("#field-list");
  const items = [...list.querySelectorAll("li.field")];
  const keys = items.map((li) => li.dataset.key);
  const { wf } = state;
  const byKey = new Map(wf.fields.map((f) => [keyOf(f), f]));
  const body = { keys };
  if (wf.sections) { // a share from before sections has none: its order alone, as before
    const names = new Map(wf.sections.map((s) => [s.id, s.name]));
    wf.sections = [...list.children].map((li) => li.dataset.section).filter(Boolean).map((id) => ({ id, name: names.get(id) }));
    body.sections = wf.sections;
    body.placement = Object.fromEntries(items.map((li) => [li.dataset.key, li.closest(".field-section")?.dataset.section ?? ""]));
    for (const [key, section] of Object.entries(body.placement)) {
      if (section) byKey.get(key).section = section;
      else delete byKey.get(key).section;
    }
  }
  wf.fields = keys.map((k) => byKey.get(k));
  if (redraw) renderFields();
  try {
    await api(`api/workflows/${encodeURIComponent(wf.id)}/order`, { method: "PUT", body });
    keepCopy(wf.id, { fields: wf.fields, ...(wf.sections && { sections: wf.sections }) });
  } catch (err) {
    toast(`Order not saved: ${err.message}`, "bad");
  }
}

// ---------- sections: headings over the fields, at first the canvas groups (workflows.py arrange) ----------

/** An id for a new section, like the PC makes them (workflows.py new_section). */
function sectionId(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "") || "section";
  const taken = new Set((state.wf.sections ?? []).map((s) => s.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Changes the sections (made, renamed, removed), draws them and saves. */
function changeSections(change) {
  change(state.wf);
  renderFields();
  saveOrder();
}

let closeSectionMenu = null;
function sectionMenu(btn, section) {
  if (closeSectionMenu) return closeSectionMenu();
  closeSectionMenu = openMenu(btn, [
    { label: "Rename", run: () => {
      const name = prompt("Name of the section", section.name)?.trim();
      // By its id: saving makes the list of sections anew, so the one this menu was drawn with may be an old copy.
      if (name && name !== section.name) {
        changeSections((wf) => (wf.sections.find((s) => s.id === section.id).name = [...name].slice(0, 120).join("")));
      }
    } },
    { label: "Remove", hint: "its settings go on top", run: () => changeSections((wf) => {
      wf.sections = wf.sections.filter((s) => s.id !== section.id);
      for (const f of wf.fields) if (f.section === section.id) delete f.section;
    }) },
  ], () => (closeSectionMenu = null));
}

function newSection() {
  const name = prompt("Name of the new section")?.trim();
  if (!name) return;
  changeSections((wf) => (wf.sections = [...(wf.sections ?? []), { id: sectionId(name), name: [...name].slice(0, 120).join("") }]));
}

/** A section: its heading (none for the settings on top, except while reordering) and its fields in a list of
 * their own. Fields move within it and, past its ends or by dragging, into the next one. */
function fieldSection(section, fields, loraOptions) {
  const sub = h("ul", { className: "list fields field-sublist" }, ...fields.map((f) => fieldItem(f, loraOptions)));
  if (!fields.length) sub.append(h("li", { className: "item-meta field-hint", textContent: "Drag settings here." }));
  enableReorder(sub, () => saveOrder(), {
    lists: () => [...$("#field-list").querySelectorAll(".field-sublist")],
    onCross: () => saveOrder(true),
  });
  const li = h("li", { className: `field-section${fields.length ? "" : " empty"}${section ? "" : " top"}` },
    section
      ? h("div", { className: "section-head field-section-head" },
        h("span", { className: "drag", "aria-hidden": "true", textContent: "⠿" }),
        h("button", { className: "field-section-name", "aria-haspopup": "menu", textContent: section.name,
          onclick: (e) => sectionMenu(e.currentTarget, section) }),
        orderButtons(section.name))
      : h("div", { className: "section-head field-section-head" }, h("h3", { textContent: "On top" })),
    sub);
  li.dataset.section = section?.id ?? "";
  return li;
}

// ---------- bypass ----------

function setBypassed(node, off) {
  const nodes = new Set(state.values[BYPASS]);
  if (off) nodes.add(node);
  else nodes.delete(node);
  set(BYPASS, [...nodes]);
  // A node with several settings shows its switch on each of them.
  for (const li of $("#field-list").querySelectorAll("li.field")) {
    if (li.dataset.node !== node) continue;
    li.classList.toggle("bypassed", off);
    li.querySelector(".node-switch")?.setAttribute("aria-checked", String(!off));
  }
}

// ---------- page ----------

/** The fields: on top those without a section, then each section under its heading. Without sections one plain
 * list, as before there were any. */
function renderFields(loraOptions = state.loraOptions) {
  state.loraOptions = loraOptions;
  const { wf } = state;
  const list = $("#field-list");
  if (!wf.sections?.length) return void list.replaceChildren(...wf.fields.map((f) => fieldItem(f, loraOptions)));
  const ids = new Set(wf.sections.map((s) => s.id));
  const inSection = (id) => wf.fields.filter((f) => (ids.has(f.section) ? f.section : "") === id);
  list.replaceChildren(fieldSection(null, inSection(""), loraOptions),
    ...wf.sections.map((s) => fieldSection(s, inSection(s.id), loraOptions)));
}

function fieldItem(f, loraOptions) {
  const { wf, values } = state;
  const id = `f-${keyOf(f).replace(/[^a-z0-9]/gi, "_")}`;
  const ctl = control(f, values[keyOf(f)], wf.prompt, loraOptions);
  const input = ctl?.classList.contains("num-stepper") ? ctl.querySelector("input") : ctl; // the label names the field
  if (["INPUT", "TEXTAREA", "SELECT"].includes(input?.tagName)) input.id = id;
  const off = values[BYPASS].includes(f.node);
  let nodeSwitch = null;
  if (wf.bypass?.[f.node]) {
    nodeSwitch = toggle(!off, `${f.label}: node on`, (on) => setBypassed(f.node, !on));
    nodeSwitch.classList.add("node-switch");
  }
  // An on/off setting: its switch beside the label, as in Settings. Next to the node's own switch it stays below.
  const inHead = f.kind === "bool" && !nodeSwitch;
  if (inHead) ctl.classList.add("head-switch");
  const li = h("li", { className: `field${off ? " bypassed" : ""}` },
    h("div", { className: "field-head" },
      h("span", { className: "drag", "aria-hidden": "true", textContent: "⠿" }),
      h("label", { className: "field-label", for: id, textContent: f.label }),
      nodeSwitch,
      inHead ? ctl : null,
      f.kind === "text" || f.kind === "string" ? fieldMenu(ctl, f.label) : null, // prompts and snippets
      orderButtons(f.label)),
    ctl && !inHead && h("div", { className: "field-body" }, ctl, f.kind === "text" || f.kind === "string" ? snippetChips(ctl) : null));
  li.dataset.key = keyOf(f);
  li.dataset.node = f.node;
  return li;
}

// Counts openings: an answer arriving after another workflow was opened (or the editor left) is dropped.
let opening = 0;

export function leaveEditor() {
  opening++;
  saveNow();
  document.body.classList.remove("editing");
}

export async function showWorkflow(id) {
  const me = ++opening;
  if (state?.dirty) await saveNow();
  document.body.classList.add("editing");
  const title = $("#h-workflow");
  const list = $("#field-list");
  title.textContent = "Loading…";
  $("#rename-btn").hidden = true;
  list.replaceChildren();
  $("#field-list").classList.remove("reordering");
  $("#reorder-btn").textContent = "Reorder";
  $("#section-new").hidden = true;
  $("#reset-btn").hidden = $("#delete-btn").hidden = false;
  setStatus("");
  try {
    const wf = await api(`api/workflows/${encodeURIComponent(id)}`);
    const pending = readPending()[wf.id];
    if (pending) wf.values = { ...wf.values, ...pending.values }; // changed offline: newer than what came
    const classes = wf.fields.map((f) => wf.prompt[f.node]?.class_type).filter(Boolean);
    const needLoras = wf.fields.some((f) => f.kind === "loras");
    await loadSpecs(needLoras ? [...classes, "LoraLoader"] : classes);
    if (me !== opening) return;
    const loraOptions = needLoras ? comboOptions(specOf("LoraLoader", "lora_name")) : [];
    const values = {};
    for (const f of wf.fields) {
      const stored = wf.values?.[keyOf(f)];
      values[keyOf(f)] = stored !== undefined ? stored : defaultValue(f, wf.prompt[f.node]?.inputs ?? {});
    }
    values[BYPASS] = wf.values?.[BYPASS] ?? [];
    state = { wf, values, touched: new Set(Object.keys(wf.values ?? {})), edited: new Set(),
      count: state?.wf?.id === wf.id ? state.count : 1, saveTimer: null, dirty: false };
    title.textContent = wf.phone_name || wf.name;
    $("#rename-btn").hidden = false;
    $("#count").value = state.count;
    renderFields(loraOptions);
    if (pending) {
      state.dirty = true;
      saveNow(); // offline it stays kept on the phone (and says so), online it goes to the PC now
    }
  } catch (err) {
    if (me !== opening) return;
    state = null;
    title.textContent = "Workflow";
    list.replaceChildren(h("li", { className: "bad", textContent: `Couldn't load this workflow (${err.message}).` }));
  }
}

async function generate() {
  if (!state) return;
  if (state.uploading) return toast("Wait until the upload is done", "bad");
  const btn = $("#generate-btn");
  if (btn.disabled) return;
  btn.disabled = true;
  const started = Date.now();
  // The field being typed in keeps its focus (and keyboard): take over what it holds, as leaving it would.
  if (document.activeElement?.matches("#view-workflow input, #view-workflow select")) {
    document.activeElement.dispatchEvent(new Event("change", { bubbles: true }));
  }
  try {
    clearTimeout(state.saveTimer);
    state.dirty = false;
    const values = changedValues();
    const res = await api("api/jobs", { method: "POST", body: { workflow_id: state.wf.id, values, count: state.count } });
    dropPending(state.wf.id, values); // generating saved the values too
    keepCopy(state.wf.id, { values });
    setStatus("Saved");
    // Stays here, so the next variation is one tap away; Tasks shows the queue.
    toast(`Queued ${res.count} image${res.count === 1 ? "" : "s"} · see Tasks`, "ok");
    showTasks(); // poll now (and fast while it runs), as opening Tasks used to
  } catch (err) {
    state.dirty = true;
    toast(`Not queued: ${err.message}`, "bad");
  } finally {
    // Greyed out for at least half a second, so a second tap doesn't queue the same thing twice.
    setTimeout(() => (btn.disabled = document.body.classList.contains("offline")), Math.max(0, 500 - (Date.now() - started)));
  }
}

export function initEditor() {
  enableReorder($("#field-list"), saveOrder);
  $("#reorder-btn").addEventListener("click", () => {
    const on = $("#field-list").classList.toggle("reordering");
    $("#reorder-btn").textContent = on ? "Done" : "Reorder";
    // While sorting, "+ Section" instead of Reset and Delete (one row on a phone).
    $("#section-new").hidden = !on;
    $("#reset-btn").hidden = $("#delete-btn").hidden = on;
  });
  $("#section-new").addEventListener("click", newSection);
  $("#reset-btn").addEventListener("click", async () => {
    if (!state || !confirm("Reset the name and all values to the ones shared from the PC?")) return;
    clearTimeout(state.saveTimer);
    state.dirty = false;
    try {
      await api(`api/workflows/${encodeURIComponent(state.wf.id)}/values`, { method: "DELETE" });
      dropPending(state.wf.id);
      await showWorkflow(state.wf.id);
      toast("Reset to PC values");
    } catch (err) {
      toast(`Reset failed: ${err.message}`, "bad");
    }
  });
  $("#rename-btn").addEventListener("click", async () => {
    if (!state) return;
    const { wf } = state;
    const name = prompt(`Name on the phone (empty = the PC's name "${wf.name}")`, wf.phone_name || wf.name);
    if (name === null || state?.wf !== wf) return;
    try {
      await api(`api/workflows/${encodeURIComponent(wf.id)}/name`, { method: "PUT", body: { name: name.trim() || null } });
      wf.phone_name = name.trim() && name.trim() !== wf.name ? name.trim() : null;
      keepCopy(wf.id, { phone_name: wf.phone_name });
      $("#h-workflow").textContent = wf.phone_name || wf.name;
      toast("Renamed");
    } catch (err) {
      toast(`Rename failed: ${err.message}`, "bad");
    }
  });
  $("#delete-btn").addEventListener("click", async () => {
    if (!state) return;
    const { wf } = state;
    const name = wf.phone_name || wf.name;
    if (!confirm(`Delete "${name}" from the phone? Queued tasks and gallery images stay. Share it again from the PC to get it back.`)) return;
    clearTimeout(state.saveTimer);
    state.dirty = false; // nothing left to save to
    try {
      await api(`api/workflows/${encodeURIComponent(wf.id)}`, { method: "DELETE" });
      dropPending(wf.id);
      dropCopy(wf.id);
      state = null;
      toast(`Deleted "${name}"`);
      location.hash = "#workflows";
    } catch (err) {
      toast(`Delete failed: ${err.message}`, "bad");
    }
  });
  const count = $("#count");
  const setCount = (n) => {
    n = Math.max(1, Math.min(100, Math.round(Number(n)) || 1));
    count.value = n;
    if (state) state.count = n;
  };
  count.addEventListener("change", () => setCount(count.value));
  // −/+ and Generate don't take the focus while the keyboard is open: the text field keeps it, so the buttons
  // don't jump away under the finger. With the keyboard closed, Android still leaves the field focused, and
  // keeping that focus would bring the keyboard back: let go of it instead.
  $(".generate-bar").addEventListener("pointerdown", (e) => {
    if (!e.target.closest("button")) return;
    if (keyboardOpen()) e.preventDefault();
    else if (document.activeElement?.matches("input, textarea")) document.activeElement.blur();
  });
  $("#count-minus").addEventListener("click", () => setCount(Number(count.value) - 1));
  $("#count-plus").addEventListener("click", () => setCount(Number(count.value) + 1));
  $("#generate-btn").addEventListener("click", generate);
  window.addEventListener("pagehide", saveNow);
  // Android often skips pagehide when the app is swiped away; hiding it comes first and reliably.
  document.addEventListener("visibilitychange", () => document.hidden && saveNow());
}
