# FreeCuzFU Tool Template

Starting point for every tool at [freecuzfu.com](https://freecuzfu.com).

## Setup

```bash
cp .env.example .env
# Add your TUNNEL_TOKEN to .env
```

## Run

```bash
docker compose up -d
```

## Customise

- `site/manifest.json` — update `name`, `short_name`, `description`
- `site/index.html` — set `--accent` color in the `<style>` block, update `<title>` and `apple-mobile-web-app-title`
- `site/index.html` — add tool UI below the `<!-- TOOL UI -->` comment
- `site/app.js` — add tool logic
- `site/sw.js` — bump the `CACHE` constant (e.g. `toolname-v2`) whenever assets change

## Cloudflare tunnel

Get your token from Zero Trust → Networks → Tunnels → create a tunnel → Configure → copy the token into `.env`.
