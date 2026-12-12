# Sora Vault

Sora Vault is a single-page anime image vault. It collects images from many providers, lets you filter, sort, favorite, and view them in a lightbox. It runs as a static site and deploys with GitHub Pages.

## Features

- Multi-provider image search (Nekos.best, Nekosia, Nekos API, Marek Waifu, AnimePixels, IMNB Vault, Pic.re, Zerochan, AniBG, Waifu API, and custom providers).
- CORS proxy fallback for providers that need it.
- Filters: category, NSFW, animated, orientation, count per load.
- Sort: newest first, most favorited, shuffle.
- Layouts: dynamic responsive grid.
- Favorites (vault) saved in the browser.
- Lightbox with navigation, download, copy link, and favorite toggle.
- Per-provider rate limiting with token buckets, cooldowns, queues, smart routing, and a live pulse panel.
- Dashboard with totals, provider status, and rate-limit bars.
- Settings import/export and custom provider JSON.
- Responsive design for mobile, tablet, and desktop.

## Run locally

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 3000
```

Then visit `http://localhost:3000`.

## Deploy

The repository includes a GitHub Pages workflow in `.github/workflows/static.yml`. Push to the `main` branch to deploy.

## Storage

Settings, favorites, and cached images are stored in the browser (`localStorage`). No backend is required.

## License

MIT