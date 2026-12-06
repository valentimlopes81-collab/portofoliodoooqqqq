# DOOOQQQQ — Afonso Quintela portfolio

Static portfolio site. No build step — just open `index.html` or host the
folder on any static host (GitHub Pages, Netlify, Vercel, etc.).

## Pages
- `index.html` — home:
  - **Hero** (full screen): the logo as an interactive **3D chrome object**
    (drag to spin it; it keeps the momentum, then settles into a slow idle
    turn; seen from behind it reads mirrored), over a dot field that lights
    up around the cursor and ripples where the screen is touched. The tall
    arrow on the left (with a light running down it) scrolls to the work.
  - **WORK** with four tabs — **Stills · Film · Creative Direction · Design**.
    Stills and Design are masonry grids that open in the lightbox; Film and
    Creative Direction are numbered rows (`01 'TITLE' CLIENT … mm:ss`) —
    click a row to open its video underneath, click again to close it.
    A tab can be linked directly: `index.html#film`, `#stills`,
    `#creative-direction`, `#design`.
- `corporate.html` — corporate work (Stills · Film), always shown in day mode;
  opened from **Corporate** in the header (left of the logo).
- `about.html` — the photo with DOOOQQQQ (serif italic) on its bottom edge: outlined where it crosses the photo, solid below — and the bio.
- `contact.html` — the 3-step request form (below).
- `stills.html`, `film.html`, `creative-direction.html`, `design.html` — old
  addresses; they now redirect to the matching tab on the home page.
- `admin.html` — private agenda editor (not linked anywhere).

Link previews (WhatsApp, iMessage…) use `assets/img/og-image.jpg`, a
screenshot of the home screen, via the `og:` tags in each page's head.

Header (on every page): **moon** button (night / day theme, remembered per
visitor) and the **music** button (a vinyl that spins while playing) on the
left, a pill with **Corporate**, the **logo** (home) and **About** in the centre, and
**Contact** on the right. Pages change without reloading, so the music
never stops.

## How to add / change content
All the work lives in `index.html`, inside `<section id="work">`; each panel
has a short comment explaining its format.

- **Stills / Design** — copy one `<div class="item item--tile" …>` block.
  `data-full` is what opens in the lightbox; `data-images` /
  `data-slides` make a gallery (`video:` prefix for a video slide).
- **Film / Creative Direction** — copy one `<li class="row" …>` block:
  `data-video` + `data-poster` for an uploaded file, or `data-yt="ID"`
  for YouTube (`ID1|ID2` = several videos in one row). Leave
  `row__dur` empty on YouTube rows and the duration is read from YouTube.

## 3D logo
`assets/3d/logo.dqm` is generated from `assets/img/logo.png` with the two
scripts in `tools/logo3d/` (instructions at the top of each). The viewer
is `assets/js/hero3d.js` (three.js, vendored in `assets/vendor/three/`).
If WebGL isn't available the flat logo is shown instead.

## Music player (header, on every page)
The vinyl button in the header (it spins while a song plays) opens a compact
"now playing" card: one play/pause toggle, previous/next, a draggable seek bar with times,
and a speaker button that mutes on click plus a volume slider. There's no
visible queue. It keeps playing as visitors move between pages (position,
volume and current track are remembered), though browsers may require one
click before audio can resume automatically on a fresh page load — that's a
browser autoplay rule, not a bug.

**How the songs are loaded:** the playlist is the `TRACKS` array at the top of
`assets/js/audio-player.js`. Each entry points at a local `.mp3` file in
`assets/audio/`. Full-length playback — the files play exactly as uploaded.

**To add the music:** drop each `.mp3` into `assets/audio/` and add a matching
entry to `TRACKS` (`{ title, artist, src: 'assets/audio/your-file.mp3' }`). To
remove a song, delete its file and its `TRACKS` entry. Optional per-track
artwork: add a `cover:` path (jpg/png) to that entry; otherwise a music-note
icon is shown.

**To change the playlist:** edit `TRACKS` — reorder, add or remove entries
freely (`{ title, artist, src }`). The player and the playlist list adapt
automatically.

## Contact page (`contact.html`)
A 3-step questionnaire — **Date → Service → Details** — in English:
1. **Date** — pick a day from the calendar (past days are disabled).
2. **Service** — Photo · Video · Creative Direction · Design.
3. **Details** — Name, Email, @instagram, **Budget** selector
   (Not specified · Flexible · up to €150 · €150–300 · €300–450 · €450–600 ·
   €600–900 · €900–1200 · €1200+), Location, and “Tell me your idea briefly”.

On **Send Request** it opens the visitor's email app pre-filled with all the
answers, addressed to `CONTACT_EMAIL`.
**Set your real email** in `assets/js/contact.js` (the `CONTACT_EMAIL` constant).

## To set up before going live
- **Footer links** — replace the placeholders:
  - Instagram: `https://instagram.com/` → your profile
  - Email: `mailto:hello@example.com` → your email
  - WhatsApp: `https://wa.me/351000000000` → your number
- **Contact email** — `CONTACT_EMAIL` in `assets/js/contact.js`.
- Replace the placeholder cover/content SVGs in `assets/img/` with real work.

## Fonts
Apple's system font (SF Pro) on Apple devices, with **Inter** as the stand-in
elsewhere; **Anton** for the big titles (WORK, contact steps) and **Instrument
Serif** italic for DOOOQQQQ on About. All self-hosted in
`assets/fonts/` (SIL Open Font License).
