# Source registry

The registry lives at `sources/sources.json`.

Each source has:

- `id`: stable identifier used by games.
- `name`: display name.
- `base_url`: official source homepage.
- `kind`: source classification.
- `enabled`: whether discovery may query this source.
- `search`: adapter type and search endpoint.
- `downloader.enabled`: whether DeckLoad has an implemented downloader adapter.
- `downloader.type`: adapter identifier, or null when no adapter is configured.
- `downloader.requires_ownership`: whether account ownership/authorization is required.
- `setup_detection`: supported package metadata and file extensions.

A source entry is configuration only. It does not automatically make a website compatible: DeckLoad needs a dedicated adapter for that site's documented API or download flow.

## Setup detection

The result uses three states:

- `true`: a verified installer package was found.
- `false`: the source explicitly reports that no installer package exists.
- `null`: not checked or not knowable.

Do not infer that every `.exe` is an installer. It may be the game's executable. The detector must inspect trusted package metadata and, where possible, publisher-provided checksums.

## Adding a source

1. Add a unique source object to `sources`.
2. Set `enabled` to false until its adapter is implemented and tested.
3. Configure downloader metadata only when the adapter exists.
4. Use official APIs or documented distribution endpoints.
5. Record whether login, ownership, or a license is required.
