# DeckLoad

DeckLoad is a Decky Loader plugin concept for SteamOS. It provides game discovery, Steam catalog lookup, local library scanning, and a configurable registry of legitimate game sources.

## Current MVP

- Search the Steam Store catalog by title.
- Resolve a Steam App ID into game metadata.
- Scan local Steam library manifests for installed games.
- Load enabled sources and downloader metadata from `sources/sources.json`.
- Represent setup-file detection as unknown until a source exposes verifiable file metadata.

## Important boundaries

DeckLoad does not bypass Steam ownership checks, DRM, or paid-game access controls. Steam games are installed through the official Steam client. Other sources must be authorized to distribute the game. A source being listed does not prove that a game exists there or that its files are safe.

The current MVP does not download or install third-party game packages yet. It is a discovery and local-library foundation.

## Development

Requirements: Node.js 16.14+, pnpm 9, and the Decky Loader development environment.

```bash
pnpm install
pnpm run typecheck
pnpm run build
```

Install/deploy the built plugin using the official Decky development workflow.

## Layout

- `src/index.tsx` — Decky Gaming Mode interface.
- `main.py` — Python backend exposed through Decky callable methods.
- `sources/sources.json` — editable source registry and discovery policy.

## Status

Early development. Not yet tested on physical Steam Deck hardware.
