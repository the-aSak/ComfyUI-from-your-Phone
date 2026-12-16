# ComfyUI from your Phone

[![Comfy Registry](https://img.shields.io/badge/Comfy%20Registry-phone--remote-blue)](https://registry.comfy.org/nodes/phone-remote)
[![Release](https://img.shields.io/github/v/release/the-aSak/ComfyUI-from-your-Phone)](https://github.com/the-aSak/ComfyUI-from-your-Phone/releases/latest)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-green)](LICENSE)

**Your ComfyUI workflows, on your phone, wherever you are.**

Share a workflow from ComfyUI to your phone with one click, then change prompts and settings, queue images and
watch them render, wherever you are. The results land in a gallery on the phone. It all runs over your own private
[Tailscale](https://tailscale.com) network: no cloud service, no account, no subscription. Your images go from your
PC to your phone and nowhere else.

<p align="center">
  <img src="docs/images/workflows.webp" width="15.5%" alt="The workflow list on the phone">
  <img src="docs/images/workflow.webp" width="15.5%" alt="A workflow with its settings and the Generate button">
  <img src="docs/images/tasks.webp" width="15.5%" alt="Tasks: progress, time left and a live preview">
  <img src="docs/images/gallery.webp" width="15.5%" alt="The gallery on the phone">
  <img src="docs/images/gallery-update.webp" width="15.5%" alt="The gallery in the orange accent, with a picture made for version 1.1">
  <img src="docs/images/settings-light.webp" width="15.5%" alt="Settings in the light theme with a pink accent">
</p>

## Highlights

- **Generate from anywhere.** Write a prompt, pick your settings, tap **Generate**, and watch your image take
  shape, step by step, right on your phone.
- **Any workflow, as it is.** No extra nodes, no rebuilding. Open a workflow in ComfyUI, choose
  **File → Share to phone**, tick what the phone may change. Done.
- **Whatever it makes.** Images, videos, audio, even an LLM's answer.
- **Private.** No cloud, no account, no analytics, no cost. Just your PC and your phone, over your own tailnet.
- **The queue lives on the PC.** Queue a dozen images and put the phone away: closing the app or losing signal
  changes nothing.
- **A gallery on the phone.** Your results are copied to the phone as they finish, with the settings each one was
  made with. Swipe through them, save them, share them.
- **Your layout, your way.** Your canvas groups arrive as sections. Move them around, pull the settings you use
  most to the top, and a saved copy of a workflow picks up the order you gave the original.
- **Prompts & snippets.** Keep your favourite prompts and building blocks in a library and drop them into any
  text field.
- **The same app on the PC.** **File → Phone app** opens it in a browser tab, with everything it can do. Queue
  images there, and they land in your phone's gallery as they finish.

It is a ComfyUI custom node with the phone app built in. Nothing else to install on the PC.

<details>
<summary><b>Everything it does</b> · click to open the full feature list and more screenshots</summary>

**On the PC**
- **File → Share to phone** sends the open workflow to the phone, saved or not. A dialog lists every setting of
  every node, in the order of your canvas groups; you tick the ones the phone may change. Prompts, seeds, sizes,
  models and LoRAs come pre-ticked, and so does whatever you shared before on the same kind of node.
- Also: widgets you exposed on a subgraph, notes on the canvas, on/off (bypass) switches for single nodes, also for
  nodes bypassed on the PC (they start off on the phone), and which text outputs the phone shows, in your order.
- **File → Phone app** opens the phone app in a browser tab on the PC, with the same functions as on the phone:
  handy for editing prompts with a keyboard. Changes reach your phones like those made on another phone, tasks
  queued there show up in the phone's Tasks, and their images are copied to the phone's gallery as they finish.
  The PC tab has a gallery of its own, and its own theme and accent.
- Sharing the same workflow again updates it on the phone and keeps what you set there. Under a new name it
  becomes a second workflow on the phone (the dialog asks whether to remove the old one).
- A new share can take its order on the phone from one already there: the dialog suggests the most similar, a
  copy you saved before changing a workflow, say. Its settings land where you had put them; new ones follow.

**Workflows**
- Text, numbers, switches, lists with search (models and LoRAs come live from the PC), seeds (random or fixed),
  Power Lora Loader rows, photos with a mask you paint with your finger, videos and audio (Load Video, Load Audio and
  the VideoHelperSuite's loaders). Take them from the phone, or pick one that's already on the PC: one list of
  ComfyUI's `input` and `output` folders, newest first, so the clip you just made is right at the top.
- Dynamic prompts like `{red|blue|green}` and `//` comments, rolled for each image as ComfyUI does.
- Sections: your canvas groups become headings on the phone. Move whole sections, or single settings between them
  and to the top; add, rename and remove sections.
- Reorder, rename, reset to the PC's values. Pick how many images, tap **Generate**.

**Tasks**
- Progress, time left, a live preview. Pause, resume, skip an image, cancel, reorder; or pause, resume and cancel
  the whole queue at once. A waiting task shows the start of its prompt; tap it for all its settings.
- Unfinished tasks survive a restart of ComfyUI: they come back paused (an image that was generating starts
  over), so you choose when they go on.
- Text results (an LLM's answer, say) with Copy, Share and Save as prompt.

**Gallery**
- Images, videos and audio, viewable without the PC. Swipe and pinch-zoom. Sort by date, file name, type, size,
  workflow or resolution.
- The settings each image was made with: its real seed, its roll of a dynamic prompt. Drag the panel to the height
  you like; the image moves up above it.
- **Use again** turns an image's settings into a new workflow, even after the workflow it came from was deleted.
- Save to the phone or share, as a small WebP or as the original file from the PC.

**Prompts & snippets**
- A library on the phone, backed up to the PC and shared between your devices. Search, reorder, sort into
  categories (prompts and snippets each have their own).
- On every text field: the ☰ menu saves or loads a prompt; below the field, "Add snippet" keeps the marked text
  and "Insert snippets…" puts snippets in at the cursor.

**And**
- Optional notifications when your images are ready; with copying to the gallery on, the phone starts fetching
  the copies right away. Tapping one opens the image (or the gallery, for several), or Tasks while they aren't in
  the gallery yet. Light and dark theme, six accent colors. Swipe between tabs.
- Much of it works without the PC: workflows you opened before, the gallery, your prompts and snippets, and the
  task list as last seen (more under *How it works → Without the PC*).

<p align="center">
  <img src="docs/images/viewer.webp" width="18.5%" alt="An image in the gallery viewer">
  <img src="docs/images/details.webp" width="18.5%" alt="The settings an image was made with, and Use again">
  <img src="docs/images/prompts.webp" width="18.5%" alt="The prompt library">
  <img src="docs/images/snippets.webp" width="18.5%" alt="Saving a snippet">
  <img src="docs/images/settings-dark.webp" width="18.5%" alt="Settings in the dark theme: theme, accent colour, copying to the gallery, notifications">
</p>

</details>

## Requirements

- ComfyUI on a PC (tested with ComfyUI portable on Windows).
- [Tailscale](https://tailscale.com) on the PC and on the phone (free for personal use).

### Recommended

- A phone browser that can install web apps (tested with Chrome on Android). The app then gets its own icon and
  the whole screen. A bookmark works too.
- For notifications: the Python packages `PyJWT` and `cryptography`. If you use ComfyUI-Manager, you already have
  them; otherwise see step 1 below.

## Installation

1. **The custom node.** In ComfyUI-Manager, search for **ComfyUI from your Phone** (`phone-remote` in the Comfy
   Registry) and install it. Or, in ComfyUI's `custom_nodes` folder:
   ```
   git clone https://github.com/the-aSak/ComfyUI-from-your-Phone
   ```
   (Or download the ZIP and unpack it there.) Restart ComfyUI.

   Notifications need the Python packages `PyJWT` and `cryptography`. ComfyUI-Manager brings them along, so if
   you use it, you're set. Otherwise everything else works without them, and turning notifications on tells you
   they're missing. To install them, for ComfyUI portable, in its folder:
   ```
   python_embeded\python.exe -m pip install -r ComfyUI\custom_nodes\ComfyUI-from-your-Phone\requirements.txt
   ```
   (Installed from ComfyUI-Manager, the node's folder may be called `phone-remote` instead.)
   Then restart ComfyUI.
2. **Tailscale.** [Install it](https://tailscale.com/download) on the PC and on the phone, signed in to the same
   account. Leave it on: only traffic to your own devices goes through it.
3. **HTTPS.** In the [Tailscale admin console](https://login.tailscale.com/admin/dns), keep MagicDNS on and
   click **Enable HTTPS** under *HTTPS Certificates*. The app needs an `https://` address: without one, the
   phone's browser won't install it, keep it ready offline or send notifications. (As Tailscale tells you there,
   your PC's name and your tailnet's name then appear in public certificate logs.)
4. **Share ComfyUI in your tailnet.** On the PC:
   ```
   tailscale serve --bg 8188
   ```
   8188 is ComfyUI's usual port. If you started ComfyUI with another `--port`, put that number there instead.
   This stays set up after restarts. It prints your address, like `https://my-pc.tail1234.ts.net/`. You also
   find it in the Tailscale app on the phone (tap your PC) or in the admin console.

   **ComfyUI itself needs no `--listen`**: Tailscale reaches it on the PC. If you use `--listen` for something
   else, keep 127.0.0.1 in (`0.0.0.0` does), because the app talks to ComfyUI there over plain HTTP. For the same
   reason, don't use `--tls-keyfile`.
5. **The app.** On the phone, open `https://my-pc.tail1234.ts.net/phone/` in Chrome. *Connection details* should
   say Connected. Then ⋮ → **Install app**.

### Your first workflow

Open a workflow in ComfyUI on the PC, choose **File → Share to phone**, and tick what you want to change. On the
phone, open it, change the prompt and tap **Generate**.

<p align="center">
  <img src="docs/images/pc-menu.webp" width="63%" alt="File → Share to phone in ComfyUI's menu">
  <img src="docs/images/pc-share-dialog.webp" width="30%" alt="The share dialog: tick the settings the phone may change">
</p>

## Before you start

- **Save your results.** The phone gets what the workflow **saves**: use **Save Image**, **Save Video** or
  **Save Audio** (other save nodes work too, as long as they write to ComfyUI's output folder), and text from
  nodes like *Preview as Text*. Preview Image alone keeps nothing; Tasks tells you so.
- **Supported formats:** PNG, JPG, WebP, GIF, MP4, WebM, MOV, MKV, MP3, WAV, FLAC, OGG, Opus, M4A. Videos and
  audio the phone's browser can't play stay on the PC; the app says so.
- **Sharing takes a snapshot.** The phone keeps running that version, even if you change or delete the workflow
  on the PC. For a workflow saved as a file, the list shows "changed" with the date, or "no longer saved on PC".
  Share it again to update the phone. A workflow only breaks where it would on the PC too: missing models,
  LoRAs, custom nodes or input images.
- **One person, several devices.** Two phones share workflows, tasks and prompts, and each one's gallery copies
  all images. Two PCs are two separate apps, each with its own address and data; *Connection details* says
  which one you're on.

## How it works

**The queue.** Tapping Generate hands the task to the PC, which works through it image by image. The phone only
looks in. The newest 200 finished tasks stay listed; older ones drop off, while their images stay in the gallery
and on the PC.

**The gallery keeps copies.** While the app is open, each new result is copied to the phone, including those
that finished while it was closed. Images become full-size WebP; videos and audio are copied as they are. The
originals stay in ComfyUI's output folder. Deleting from the gallery removes only the phone's copy, never the file
on the PC. Copying can be turned off in Settings (⚙); then you add images from
Tasks yourself.

**Saving and sharing.** The switch at the top of the gallery chooses what **Save** stores:
- **WebP:** the small copy on the phone. Works offline, but it's the one file without ComfyUI's workflow
  inside: its settings are in the app.
- **Original:** the file from the PC, exactly as ComfyUI wrote it. A PNG keeps its workflow, to drop back into
  ComfyUI. A GIF stays animated, even though the gallery shows it as a still. When the PC can't be reached, or
  the file was deleted there, Save falls back to the WebP copy and tells you why.

**Share** always sends the copy on the phone, so it works offline too.

**Same settings, same file.** With a fixed seed, generating the same settings again gives the same image.
ComfyUI doesn't make it twice, so the gallery keeps one copy. If you delete it from the gallery, it doesn't
come back by itself: generate it again, or add it from Tasks while its task is still listed.

**Use again.** Each image remembers how it was made. **Use again** turns that into a new workflow, placed
below the one it came from. If that one was deleted, the new workflow goes to the end of the list.

**Without the PC** (asleep, ComfyUI closed, or no signal). The app says "Offline" at the top and greys out what
needs the PC.
- **Workflows:** the ones you opened on this phone before. Change values; they go to the PC when it's back.
  Generating, renaming, reordering, reset and delete need the PC.
- **Tasks:** the list as last seen, with the gallery's copies of its pictures. Pausing, resuming, cancelling,
  reordering and Add to gallery need the PC; once it's back, Tasks loads afresh.
- **Gallery:** all of it, Share included. Save as original falls back to the WebP copy.
- **Prompts & snippets:** all of it; changes reach your other devices once the PC is back.
- **Notifications** need the PC, and its internet connection.

**Prompts & snippets.** The library belongs to the phones; the PC keeps a backup and passes changes on to your
other devices. When two devices change the same prompt, the newer change wins, by each device's clock.

### Where your data is

On the PC, in the `data/` folder of the node's folder (`ComfyUI/custom_nodes/ComfyUI-from-your-Phone`, or
`phone-remote` from ComfyUI-Manager). Back it up along with ComfyUI; deleting the node's folder deletes it.

| | |
|---|---|
| `workflows/` | the shared workflows, one file each, with what you set on the phone |
| `workflow-order.json` | the order of the workflow list |
| `jobs.json` | the tasks |
| `prompts.json` | your prompts and snippets (the backup, and how they reach other devices) |
| `prompts.prev.json` | the version before, in case the file breaks (without the text of anything deleted) |
| `push.json` | the key and phones for notifications |
| `thumbs/` | preview images, emptied whenever ComfyUI starts |

Elsewhere on the PC: your images are in ComfyUI's `output` folder as always. Photos, videos and audio you pick on
the phone are uploaded to `input/phone` (with a copy for each painted mask) and stay there until you delete them.
ComfyUI takes uploads of up to 100 MB; start it with `--max-upload-size` to allow more, and the app follows.

On the phone, in the app's own storage: the gallery copies, the prompt library, and the workflows opened there.
The app asks Chrome to keep this storage, but Android may still clear it when space runs out, so save the images
you want to keep. Uninstalling the app, or clearing Chrome's data for the PC's address, deletes it.

## Troubleshooting

- **No "Install app" in Chrome's menu.** HTTPS isn't on yet (step 3), or you opened the address with `http://`.
  Open it with `https://`.
- **"Not connected".** Tailscale is off on the phone or the PC, ComfyUI isn't running, or `tailscale serve`
  isn't set up (`tailscale serve status` shows it).
- **No "Share to phone" in ComfyUI's File menu.** Restart ComfyUI after installing, then reload the ComfyUI page
  in the PC's browser.
- **Notifications don't arrive.** Check that the packages are installed (turning notifications on tells you).
  Android may also hold back notifications for apps it puts to sleep; allowing the app to run in the background
  in Android's battery settings helps.
- **A task fails.** The app shows ComfyUI's error. Usually it's what would fail on the PC too: a missing model,
  LoRA, custom node or input image.
- **The gallery stays empty.** The workflow needs a save node (see *Before you start*), and copying must be on
  in Settings (⚙). Images made in ComfyUI's own interface don't come to the phone; only tasks from the app do (on
  the phone, or in File → Phone app on the PC).

## Updating

Update it in ComfyUI-Manager, or `git pull` in the node's folder (or unpack the new ZIP over it), then restart
ComfyUI. The app on the phone updates the next time you open it. Your data in `data/` stays.

## Uninstalling

1. Uninstall it in ComfyUI-Manager, or delete the node's folder in `custom_nodes`, then restart ComfyUI. This also
   deletes its `data/` folder. (Your images in `output`, and the uploads in `input/phone`, stay.)
2. `tailscale serve reset` on the PC stops sharing ComfyUI in your tailnet.
3. Uninstall the app on the phone. This deletes its gallery and prompt library.

## Security and privacy

- **No login of its own.** Whoever can reach your tailnet can use ComfyUI fully, with or without this app. The
  app doesn't open ComfyUI any wider than Tailscale already does. Web pages from elsewhere can't use it from
  your browser: ComfyUI refuses their requests (unless you start it with `--enable-cors-header`, which turns
  that check off).
- **Never use `tailscale funnel`** for this, only `tailscale serve`. Funnel puts ComfyUI on the public
  internet.
- **Sharing your PC with others** in Tailscale gives them full access to ComfyUI too.
- **The full ComfyUI interface** is reachable from the phone too, at the same address without `/phone/`. Better
  not open it in the phone's browser: the JavaScript of every custom node runs there and could read the app's
  gallery and prompts.
- **Collects no data.** No analytics, nothing sent anywhere but between your devices. The only exception is
  notifications: if you turn them on, the PC asks your browser maker's push service (Google's, for Chrome)
  to wake the phone, with an empty message. The phone then asks the PC itself what finished.

## Known limits

- **Made for one person, on as many devices as you like.** There are no separate users and no login of its own:
  everyone who gets in shares the same workflows, tasks and prompts. You can let others in through Tailscale,
  but they then get full access to ComfyUI too, which I don't recommend.
- **Tested on Android only.** iPhones and other browsers may work, but nobody has tried yet.
- **GIFs show as stills** in the gallery. Saved as the original, they stay animated.
- **Copies from Use again of a deleted workflow** carry no drawing of the canvas. Their PNGs still hold the
  workflow, but ComfyUI lays its nodes out in a plain grid.
- **Only the newest 200 finished tasks** stay in the list. The gallery keeps everything until you delete it.

## Tested with

Pixel 8a, Chrome (installed as an app), Google's own keyboard (Gboard); ComfyUI 0.44 and newer, portable, on Windows 11.
If something doesn't work for you, please open an issue.

## Contributing

Issues, bug reports and ideas are welcome. This is a one-person project, so pull requests may not be merged.

## License and credits

GPL-3.0, like ComfyUI. Includes [PhotoSwipe](https://photoswipe.com) (MIT, see `app/vendor/LICENSE-photoswipe.txt`).

Built with the help of AI (Claude by Anthropic).

Not affiliated with or endorsed by Comfy Org / ComfyUI or Tailscale. ComfyUI is a registered trademark of its
owner.

Provided as is, without warranty, as the GPL-3.0 says. As with any software: keep backups of what matters to you.
