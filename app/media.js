// File addresses on the PC, shared by the app and its service worker (sw.js): both must ask for exactly the
// same files, so the worker can fetch a gallery copy before the notification and the gallery finds it.

// v: the job an output belongs to. ComfyUI starts reusing file names once its output folder is emptied;
// the job id keeps every picture's address unique.
const version = (img) => (img.v ? `&v=${encodeURIComponent(img.v)}` : "");

export const thumbUrl = (img, size = 512) =>
  `api/thumb?size=${size}&type=${img.type === "input" ? "input" : "output"}&filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder ?? "")}${version(img)}`;

export const originalUrl = (img) =>
  `api/original?type=${img.type === "input" ? "input" : "output"}&filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder ?? "")}${version(img)}`;

export const isVideo = (img) => /\.(mp4|webm|mov|mkv)$/i.test(img.filename);
export const isAudio = (img) => /\.(mp3|wav|flac|ogg|opus|m4a)$/i.test(img.filename);

const COPY_SIZE = 8192; // full-size WebP (up to 8192 px a side): ~1 MB instead of a ~20 MB PNG

/** What a gallery copy fetches: its tile (audio has none), the copy itself (videos and audio as they are, a
 * few MB; images as a full-size WebP), and a video's poster. */
export const copyUrls = (img) => ({
  thumb: isAudio(img) ? null : thumbUrl(img),
  full: isVideo(img) || isAudio(img) ? originalUrl(img) : thumbUrl(img, COPY_SIZE),
  poster: isVideo(img) ? thumbUrl(img, 1600) : null,
});

// The gallery's copies fetched by sw.js before a notification, and "copy-setting": the Settings switch
// (gallery.js hands it over; the worker can't read localStorage).
export const PREFETCH = "prefetch-v1";
