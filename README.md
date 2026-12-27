# CLUTCHWARS: Mod 365

Phone-first pastel-chaos 2.5D survival roguelike built with TypeScript, HTML5 Canvas 2D, procedural Web Audio, and Vite.

## Local Development

```bash
npm install
npm run dev
```

## Checks & Production Build

```bash
npm test
npm run build
```

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds `dist/`, and publishes to GitHub Pages (`https://clutchwars.github.io/`).
Enable **Settings → Pages → Source: GitHub Actions** once on the repository.
