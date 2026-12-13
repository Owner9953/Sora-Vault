# Sora Vault

> A single-page, multi-provider anime image vault with a modern neon-glass UI.
> No build step. No backend. Open `index.html` and go.

![License](https://img.shields.io/badge/license-MIT-8b5cff)
![Static](https://img.shields.io/badge/deploy-GitHub%20Pages-22d3ee)
![Single file](https://img.shields.io/badge/app-single%20HTML-ff5fa2)

---

## Overview

Sora Vault collects anime images from many public providers in one place. It lets you search, filter, sort, favorite, and view images in a full-screen lightbox. All settings, favorites, and custom providers are saved in the browser with `localStorage`. The whole app lives in one `index.html` file, so it deploys anywhere that serves static files.

## Features

- **Multi-provider aggregation** — Nekos.best, Nekosia, Nekos API, Marek Waifu, AnimePixels, IMNB Vault, Pic.re, Zerochan, AniBG, Waifu API, plus your own custom providers.
- **CORS proxy fallback** — Providers that block cross-origin requests are retried through `proxy.cors.dev`.
- **Smart filters** — Category, NSFW (age-gated), animated only, orientation (portrait/landscape/square), count per load, and free-text search.
- **Sorting** — Newest first, most favorited, or shuffle.
- **Dynamic layout** — Responsive grid that preserves each image's original aspect ratio and shows its original dimensions (e.g. `1200×795`).
- **Favorites (Vault)** — Save images locally; open a dedicated Vault view; count shown in the top bar.
- **Lightbox** — Full high-quality image, provider, tags, size, source link, favorite toggle, download, copy link, and prev/next navigation.
- **Per-provider rate limiting** — Token buckets, cooldown rings, queued requests, smart routing, and a live Pulse panel.
- **Dashboard** — Totals, provider status, request/error counts, and rate-limit bars.
- **Settings** — Theme (dark/light), auto-load, proxy fallback, rate-limit mode, max concurrency, custom provider JSON, age consent, plus import/export/clear data.
- **Responsive** — Works on mobile, tablet, and desktop.
- **Installable PWA** — Manifest + service worker cache the app shell and images for offline use; add to home screen.

## How it works

1. **Provider registry** — On load, `buildProviders()` creates one entry per provider. Each provider has a rate limiter, categories, stats, and a fetch adapter.
2. **Generation** — `generate()` picks enabled providers (or one selected provider), sorts them by available tokens in smart mode, runs them with a concurrency limit, filters results, deduplicates by URL, and appends to `currentImages`.
3. **Rendering** — `renderGrid()` sorts the list (newest/favorites/shuffle) and builds cards. Dynamic layout keeps original aspect ratios and derives missing dimensions by probing the image.
4. **Rate limiting** — Each provider uses a token bucket. Requests wait for a token; HTTP 429 marks the provider as limited with a cooldown. Queued requests are drained as tokens refill.
5. **Storage** — Settings go to `sv_settings`, favorites to `sv_favorites` in `localStorage`. No server is involved.
6. **CORS handling** — `fetchJSON` tries a direct request first; on failure (or when required) it retries through the proxy list.

## Run locally

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 3000
```

Then visit `http://localhost:3000`.

## Deploy

The repository includes a GitHub Pages workflow in `.github/workflows/static.yml`. Push to the `main` branch to deploy.

## Storage

Settings and favorites are stored in the browser (`localStorage`); cached image metadata and dimensions are stored in IndexedDB (`sora-vault`), with a `localStorage` fallback. IMNB Vault posts are pooled in `localStorage` (`sv_imnb_pool`) so repeat loads stay fast. No backend is required.

## Project structure

```
.
├── index.html          # The whole app (HTML, CSS, JS)
├── manifest.json       # PWA manifest
├── sw.js               # Service worker (app shell + image cache)
├── icon.svg            # App icon (SVG)
├── icon-512.jpg        # App icon (512x512)
├── README.md
├── LICENSE
├── .gitignore
└── .github/workflows/static.yml
```

## License

MIT