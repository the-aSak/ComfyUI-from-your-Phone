// Keeps the app shell available offline. Network first, so updates show up on the next reload.
// A module worker (app.js registers it so): it shares the PC's file addresses with the app (media.js).
import { copyUrls, isVideo, PREFETCH } from "./media.js";

const CACHE = "shell-v104";
const SHELL = ["./", "app.js", "api.js", "media.js", "editor.js", "gallery.js", "mask.js", "picker.js", "reorder.js", "settings.js", "library.js", "prompts.js", "tasks.js", "style.css",
  "vendor/photoswipe.esm.min.js", "vendor/photoswipe.css", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const shellPaths = () => SHELL.map((p) => new URL(p, self.registration.scope).pathname);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

// The last workflow list, workflows, node descriptions and task list from the PC, so they can be looked at while
// it's away. Text only: pictures never go into a cache (the gallery keeps the phone's copies).
const DATA = "data-v1"; // editor.js keepCopy updates it too
const DATA_PATHS = [/\/phone\/api\/workflows$/, /\/phone\/api\/workflows\/[^/]+$/, /\/api\/object_info\/[^/]+$/,
  /\/phone\/api\/jobs$/]; // the task list: see dataFromPcOrCopy

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![CACHE, DATA, PREFETCH].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// ---------- notifications ----------
// The PC's push message is empty; what finished comes from the PC itself, over Tailscale.
let testUntil = 0; // the Test button in Settings: show it even though the app is open
self.addEventListener("message", (event) => {
  if (event.data === "push-test") testUntil = Date.now() + 60_000;
});

const FINISHED = ["done", "error", "cancelled"];

function describe(job) {
  const ok = job.runs.filter((r) => r.status === "done").length;
  const failed = job.runs.filter((r) => r.status === "error").length;
  const video = job.runs.some((r) => r.outputs.some(isVideo));
  const what = (n) => `${n} ${video ? "video" : "image"}${n === 1 ? "" : "s"}`;
  if (!failed) return `${what(ok)} ready`;
  return ok ? `${what(ok)} ready, ${failed} failed` : `Failed: ${job.runs.find((r) => r.error)?.error ?? "error"}`;
}

// ---------- gallery copies right after the notification ----------
// With copying on, the push goes on to fetch the gallery copies of the finished job (at most PREFETCH_LIMIT), so
// opening the app only files them. The notification comes first: a sleeping phone may not give a push that long
// (one job wasn't notified while the PC, busy with the next, was slow to send its pictures), and Chrome stops a
// push after 90 s (kPushEventTimeoutSeconds).
const PREFETCH_LIMIT = 75_000; // ms, from the start of the push
const KEEP_PREFETCHED = 24 * 3600_000; // ms: fetched, but the gallery never took it (it copied by itself meanwhile)
const settingUrl = () => new URL("copy-setting", self.registration.scope).href;

/** Fetches what gallery.js copyNew will ask for (the same addresses, media.js copyUrls) into PREFETCH. */
async function prefetchCopies(job) {
  const copy = await caches.match(settingUrl(), { cacheName: PREFETCH }).then((res) => res?.json());
  if (copy === undefined || copy === "off") return; // not handed over yet (app not opened since the update), or off
  const since = Number(copy ?? 0) / 1000; // turned on again: only what finished since then, as in the gallery
  const cache = await caches.open(PREFETCH);
  for (const request of await cache.keys()) {
    if (request.url === settingUrl()) continue;
    const date = Date.parse((await cache.match(request))?.headers.get("Date"));
    if (!(Date.now() - date < KEEP_PREFETCHED)) await cache.delete(request);
  }
  const urls = job.runs.filter((r) => (r.finished ?? 0) >= since)
    .flatMap((r) => r.outputs.filter((img) => !img.again)) // a repeat of a file already copied: nothing to fetch
    .flatMap((img) => Object.values(copyUrls({ ...img, v: job.id })).filter(Boolean))
    .map((url) => new URL(url, self.registration.scope).href);
  for (const url of urls) {
    if (await cache.match(url)) continue;
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) await cache.put(url, res);
  }
}

// Only the app's own windows: ComfyUI's page (same origin, over Tailscale) open on the phone isn't the app.
const visibleWindow = async () => (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
  .some((w) => w.visibilityState === "visible" && w.url.startsWith(self.registration.scope));

// The push says nothing, so each one takes the newest finished job that no other push took and that has no
// notification yet: two jobs finishing within a second both get theirs. (Not the oldest: a job whose notification
// was tapped, or that finished with the app open, has none, and would take the new one's.) The gallery files the
// copies in the order the jobs finished itself. Pushes run side by side in one worker.
const taken = new Set();

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    const deadline = Date.now() + PREFETCH_LIMIT; // Chrome's 90 s count from here
    const test = Date.now() < testUntil;
    if (!test && await visibleWindow()) return; // the app is open: Tasks shows it, the gallery copies
    let title = "Comfy Phone";
    let body = test ? "Notifications work." : "Your images are ready.";
    let tag = "phone";
    let prefetch = null; // the job whose copies to fetch once the notification is out
    if (!test) {
      try {
        const [res, shown] = await Promise.all([fetch(new URL("api/jobs", self.registration.scope),
          { cache: "no-store", signal: AbortSignal.timeout(15_000) }), // slower: the plain message, now
          self.registration.getNotifications()]);
        const done = (await res.json())
          .filter((j) => !j.cancelled && j.runs.every((r) => FINISHED.includes(r.status)))
          .map((j) => ({ job: j, at: Math.max(...j.runs.map((r) => r.finished ?? 0)) }))
          .sort((a, b) => b.at - a.at);
        const tags = new Set(shown.map((n) => n.tag));
        // None left (a push the PC sent twice, say): the newest, as before; its notification is replaced.
        const recent = (d) => Date.now() / 1000 - d.at < 600; // finished in the last 10 minutes
        const next = done.find((d) => recent(d) && !taken.has(d.job.id) && !tags.has(d.job.id)) ?? done[0];
        if (next) taken.add(next.job.id);
        if (next && recent(next)) {
          title = next.job.name;
          tag = next.job.id; // one notification per job, replaced rather than stacked
          body = describe(next.job);
          prefetch = next.job;
        }
      } catch { /* PC not reachable from here right now: the plain message */ }
    }
    testUntil = 0;
    await self.registration.showNotification(title, { body, tag, icon: "icon-192.png" });
    // Tapped before the copies are here: the app shows Tasks and moves to the picture once it is (app.js).
    if (prefetch) {
      await Promise.race([prefetchCopies(prefetch).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, Math.max(0, deadline - Date.now())))]);
    }
  })());
});

// A tapped notification opens the app on its job (app.js openFromNotification). The target is also kept for the
// app to pick up when it shows: a message to an app Android had put to sleep is lost, and it would then open
// wherever it was last (Workflows, after Generate).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = { job: event.notification.tag === "phone" ? null : event.notification.tag, at: Date.now() };
  event.waitUntil((async () => {
    const windows = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .filter((w) => w.url.startsWith(self.registration.scope)); // the app, not ComfyUI's page
    const shown = windows.length ? windows[0].focus() : self.clients.openWindow(new URL("#tasks", self.registration.scope).href);
    await caches.open(DATA).then((cache) => cache.put(new URL("notification-target", self.registration.scope),
      new Response(JSON.stringify(target)))).catch(() => {});
    windows[0]?.postMessage({ open: target });
    return shown;
  })());
});

// The task list is asked for every 1.5 to 8 s: kept at most every 30 s (not hundreds of KB a minute to the
// phone's storage), and the PC gets longer to answer, so one slow answer doesn't put the whole app offline.
const JOBS_PATH = /\/phone\/api\/jobs$/;
let jobsKeptAt = 0;

/** Workflow data and the task list: from the PC when it answers (and kept); otherwise the kept copy, marked as such. */
async function dataFromPcOrCopy(request) {
  const isJobs = JOBS_PATH.test(new URL(request.url).pathname);
  try {
    const res = await Promise.race([fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("PC asleep")), isJobs ? 15_000 : 5000))]);
    // Deleted on the PC: so is the copy, and the app learns it's gone. Only the node's own 404 says so; any other
    // (ComfyUI runs, this node didn't load) counts as "PC away", and the copy stays.
    if (res.status === 404 && res.headers.get("X-Phone-Gone")) {
      await caches.open(DATA).then((cache) => cache.delete(request));
      return res;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`); // 502: PC on, ComfyUI off
    if (isJobs) {
      if (Date.now() - jobsKeptAt < 30_000) return res;
      jobsKeptAt = Date.now();
    }
    const copy = res.clone();
    caches.open(DATA).then((cache) => cache.put(request, copy));
    return res;
  } catch (err) {
    const cached = await caches.match(request, { cacheName: DATA });
    if (!cached) throw err;
    const headers = new Headers(cached.headers);
    headers.set("X-Phone-Copy", "1"); // the app shows it's offline
    return new Response(cached.body, { status: 200, headers });
  }
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  // A gallery copy fetched with the notification. gallery.js fetches its copies with no-store; pictures on
  // screen (and a video's ranges) never come from here.
  if (event.request.cache === "no-store" && /\/api\/(thumb|original)$/.test(url.pathname) && !event.request.headers.has("Range")) {
    return event.respondWith(caches.match(event.request, { cacheName: PREFETCH }).then((hit) => hit ?? fetch(event.request)));
  }
  if (DATA_PATHS.some((p) => p.test(url.pathname))) return event.respondWith(dataFromPcOrCopy(event.request));
  if (!shellPaths().includes(url.pathname)) return;
  event.respondWith((async () => {
    const network = fetch(event.request);
    // Only a good answer replaces the offline copy. PC on but ComfyUI off: Tailscale answers 502.
    const fresh = network.then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return res;
    });
    const cached = await caches.match(event.request);
    if (!cached) return fresh.catch(() => network);
    // Falls back to the cached copy when the PC doesn't answer quickly (asleep, or no network).
    const slow = new Promise((resolve) => setTimeout(() => resolve(cached), 3000));
    return Promise.race([fresh.catch(() => cached), slow]);
  })());
});
