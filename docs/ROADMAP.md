# DeckLoad roadmap

## Milestone 0.1 — Discovery foundation

- [x] Decky Loader plugin scaffold
- [x] Steam Store title search
- [x] Steam App ID metadata lookup
- [x] Scan installed Steam library manifests
- [x] JSON source registry with per-source downloader settings
- [x] Setup-file detection metadata model
- [ ] Verify frontend build in CI
- [ ] Test on physical Steam Deck

## Milestone 0.2 — Steam library integration

- [ ] Detect the currently selected Steam game from the Steam UI
- [ ] Resolve the selected game to its Steam App ID
- [ ] Show whether the current account can install it using Steam's own client
- [ ] Provide an explicit hand-off to Steam installation
- [ ] Avoid requesting or storing Steam passwords

## Milestone 0.3 — Source discovery

- [ ] Source adapters with explicit supported search methods
- [ ] Availability checks with timeouts and clear status
- [ ] Per-game source results and source provenance
- [ ] File metadata and checksum verification where publishers provide it
- [ ] Detect installer packages without assuming every EXE is a setup program

## Milestone 0.4 — Installation management

- [ ] Official Steam install hand-off
- [ ] Authorized third-party source installers
- [ ] Native Linux, AppImage, archive, and Windows/Proton install paths
- [ ] Install progress, pause/resume, and logs
- [ ] Add non-Steam shortcuts only after the user confirms

## Milestone 0.5 — Desktop Mode companion

- [ ] Desktop interface for managing sources and downloads
- [ ] Shared settings and job state with the Decky plugin
- [ ] Import/export source registry
- [ ] Package and test on SteamOS

## Safety and product rules

- A Steam catalog result is not proof that the current account owns a game.
- A source result is not proof that a package is safe or authorized.
- Never bypass Steam ownership, DRM, or platform restrictions.
- Never execute an installer without explicit user confirmation.
- Treat setup detection as unknown until package metadata or file contents have been inspected.
