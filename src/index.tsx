import {
  ButtonItem,
  PanelSection,
  PanelSectionRow,
} from "@decky/ui";
import { callable, definePlugin } from "@decky/api";
import { useState } from "react";
import { FaGamepad } from "react-icons/fa";

type GameSearchResult = {
  app_id: number;
  name: string;
  image?: string;
  store_url: string;
  source: string;
};

type RegistryGame = {
  id?: string;
  name: string;
  app_id?: number;
  aliases?: string[];
  source?: string;
  setup?: {
    exists?: boolean | null;
    filename?: string | null;
    type?: string | null;
  };
  torrent?: {
    legal?: boolean;
    magnet_uri?: string;
    title?: string;
  };
};

type GameDetails = {
  ok: boolean;
  exists?: boolean;
  app_id?: number;
  name?: string;
  type?: string;
  is_free?: boolean;
  installed?: boolean;
  platforms?: { windows?: boolean; mac?: boolean; linux?: boolean };
  setup?: { exists: boolean | null; filename: string | null; status: string; note?: string };
  error?: string;
};

type Source = {
  id: string;
  name: string;
  enabled: boolean;
  downloader?: { enabled: boolean; type: string | null };
};

type RegistryResponse = {
  ok: boolean;
  sources: Source[];
  games: RegistryGame[];
  registry?: {
    status: "remote" | "local_fallback" | "unavailable";
    url: string;
    version?: number;
    warning?: string | null;
  };
};

const searchSteam = callable<[query: string], { ok: boolean; games: GameSearchResult[]; error?: string; message?: string }>("search_steam");
const getGameDetails = callable<[appId: number], GameDetails>("get_game_details");
const scanInstalledGames = callable<[], { ok: boolean; games: { app_id: number; name: string }[]; count: number; error?: string }>("scan_installed_games");
const getSources = callable<[], RegistryResponse>("get_sources");
const searchRegistryGames = callable<[query: string], { ok: boolean; games: RegistryGame[]; warning?: string }>("search_registry_games");

function Content() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GameSearchResult[]>([]);
  const [registryGames, setRegistryGames] = useState<RegistryGame[]>([]);
  const [selected, setSelected] = useState<GameDetails | null>(null);
  const [selectedRegistryGame, setSelectedRegistryGame] = useState<RegistryGame | null>(null);
  const [installedCount, setInstalledCount] = useState<number | null>(null);
  const [registry, setRegistry] = useState<RegistryResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Search Steam or the DeckLoad catalogue.");

  const refreshRegistry = async () => {
    try {
      const response = await getSources();
      setRegistry(response);
      if (!response.ok) setStatus("The DeckLoad source catalogue is unavailable.");
      else if (response.registry?.status === "local_fallback") setStatus("Website catalogue is offline; using the bundled fallback.");
      else setStatus("DeckLoad catalogue updated.");
    } catch {
      setStatus("Could not load the DeckLoad catalogue.");
    }
  };

  const runSearch = async () => {
    if (query.trim().length < 2) return;
    setBusy(true);
    setSelected(null);
    setSelectedRegistryGame(null);
    setStatus("Searching Steam and DeckLoad catalogue…");
    try {
      if (/^\\d+$/.test(query.trim())) {
        const details = await getGameDetails(Number(query.trim()));
        setSelected(details.exists ? details : null);
        setResults([]);
        setRegistryGames([]);
        setStatus(details.exists ? "App ID found in the Steam catalog." : "This App ID was not found in Steam.");
        return;
      }
      const [steamResponse, registryResponse] = await Promise.all([
        searchSteam(query),
        searchRegistryGames(query),
      ]);
      setResults(steamResponse.games ?? []);
      setRegistryGames(registryResponse.games ?? []);
      const total = (steamResponse.games?.length ?? 0) + (registryResponse.games?.length ?? 0);
      setStatus(total ? "Select a result to inspect it." : "No matching games found in the checked catalogues.");
    } catch {
      setStatus("Search failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const inspectGame = async (game: GameSearchResult) => {
    setBusy(true);
    setStatus("Checking game details…");
    try {
      const details = await getGameDetails(game.app_id);
      setSelected(details);
      setStatus(details.exists ? "Game found in the Steam catalog." : "Steam did not return this game.");
    } catch {
      setStatus("Could not inspect this game.");
    } finally {
      setBusy(false);
    }
  };

  const scanLibrary = async () => {
    setBusy(true);
    try {
      const response = await scanInstalledGames();
      setInstalledCount(response.count);
      setStatus(response.error ?? `Found ${response.count} installed games on this device.`);
    } catch {
      setStatus("Could not scan local Steam libraries.");
    } finally {
      setBusy(false);
    }
  };

  const openSteamStore = () => {
    if (!selected?.app_id) return;
    setStatus("Opening this game's Steam store page…");
    window.location.href = `steam://store/${selected.app_id}`;
  };

  const installThroughSteam = () => {
    if (!selected?.app_id || selected.installed) return;
    setStatus("Asking Steam to install this game. Steam will check ownership…");
    window.location.href = `steam://install/${selected.app_id}`;
  };

  const launchThroughSteam = () => {
    if (!selected?.app_id || !selected.installed) return;
    setStatus("Launching game through Steam…");
    window.location.href = `steam://run/${selected.app_id}`;
  };

  const downloadThroughTorrent = () => {
    const game = selectedRegistryGame;
    if (!game?.torrent?.legal || !game.torrent.magnet_uri?.startsWith("magnet:?")) return;
    const source = registry?.sources.find((item) => item.id === game.source);
    if (!source?.enabled || !source.downloader?.enabled || source.downloader.type !== "torrent") {
      setStatus("No enabled torrent downloader is configured for this source.");
      return;
    }
    setStatus("Opening the registered legal torrent in your torrent client…");
    window.location.href = game.torrent.magnet_uri;
  };

  return (
    <>
      <PanelSection title="DeckLoad">
        <PanelSectionRow>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
            <div style={{ color: "var(--decky-text-secondary)", fontSize: "12px" }}>GAME DISCOVERY</div>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") void runSearch(); }}
              placeholder="Search a game by name or App ID"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "10px 12px",
                borderRadius: "4px",
                border: "1px solid var(--decky-input-border)",
                background: "var(--decky-input-background)",
                color: "var(--decky-text)",
                fontSize: "14px"
              }}
            />
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy || query.trim().length < 2} onClick={() => void runSearch()}>
            {busy ? "Searching…" : "Search games"}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={() => void scanLibrary()}>
            {installedCount === null ? "Scan installed games" : `Rescan installed games (${installedCount})`}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ color: "var(--decky-text-secondary)", fontSize: "12px" }}>{status}</div>
        </PanelSectionRow>
      </PanelSection>

      {results.length > 0 && (
        <PanelSection title={`Steam results (${results.length})`}>
          {results.map((game) => (
            <PanelSectionRow key={game.app_id}>
              <ButtonItem layout="below" onClick={() => void inspectGame(game)}>
                {game.name} · App {game.app_id}
              </ButtonItem>
            </PanelSectionRow>
          ))}
        </PanelSection>
      )}

      {registryGames.length > 0 && (
        <PanelSection title={`DeckLoad catalogue (${registryGames.length})`}>
          {registryGames.map((game, index) => (
            <PanelSectionRow key={game.id ?? game.app_id ?? `${game.name}-${index}`}>
              <ButtonItem layout="below" onClick={() => { setSelectedRegistryGame(game); setSelected(null); }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  <strong>{game.name}</strong>
                  <span style={{ fontSize: "11px", color: "var(--decky-text-secondary)" }}>
                    {game.app_id ? `Steam App ${game.app_id}` : "External catalogue entry"}
                    {game.source ? ` · ${game.source}` : ""}
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--decky-text-secondary)" }}>
                    Setup: {game.setup?.exists === true ? game.setup.filename ?? "Available" : game.setup?.exists === false ? "Not listed" : "Unknown"}
                  </span>
                </div>
              </ButtonItem>
            </PanelSectionRow>
          ))}
        </PanelSection>
      )}

      {selectedRegistryGame && (
        <PanelSection title="Catalogue game">
          <PanelSectionRow>
            <div style={{ display: "flex", flexDirection: "column", gap: "5px", width: "100%" }}>
              <strong>{selectedRegistryGame.name}</strong>
              <span style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>
                Source: {selectedRegistryGame.source ?? "Not specified"}
              </span>
              {selectedRegistryGame.torrent?.legal === true && selectedRegistryGame.torrent.magnet_uri?.startsWith("magnet:?") && (
                <ButtonItem layout="below" onClick={downloadThroughTorrent}>
                  Download via torrent
                </ButtonItem>
              )}
              {selectedRegistryGame.torrent?.legal !== true && (
                <span style={{ fontSize: "11px", color: "var(--decky-text-secondary)" }}>
                  No verified legal torrent is listed for this game.
                </span>
              )}
            </div>
          </PanelSectionRow>
        </PanelSection>
      )}

      {selected?.exists && (
        <PanelSection title="Game details">
          <PanelSectionRow>
            <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
              <strong>{selected.name}</strong>
              <span style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>Steam App ID: {selected.app_id}</span>
              <span style={{ fontSize: "12px" }}>
                {selected.installed ? "Already installed on this device" : "Not detected in local Steam libraries"}
              </span>
              <span style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>
                Setup file: {selected.setup?.status === "unknown" ? "Not exposed by Steam" : "Unknown"}
              </span>
              <span style={{ fontSize: "11px", color: "var(--decky-text-secondary)" }}>{selected.setup?.note}</span>
              {selected.app_id && (
                <ButtonItem layout="below" disabled={busy} onClick={openSteamStore}>
                  {selected.is_free ? "Get on Steam" : "Buy / View on Steam"}
                </ButtonItem>
              )}
              {selected.installed && selected.app_id && (
                <ButtonItem layout="below" disabled={busy} onClick={launchThroughSteam}>
                  Launch through Steam
                </ButtonItem>
              )}
              {!selected.installed && selected.app_id && (
                <ButtonItem layout="below" disabled={busy} onClick={installThroughSteam}>
                  Install through Steam
                </ButtonItem>
              )}
            </div>
          </PanelSectionRow>
        </PanelSection>
      )}

      <PanelSection title="Source catalogue">
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => void refreshRegistry()}>
            {registry ? "Refresh catalogue" : "Load catalogue"}
          </ButtonItem>
        </PanelSectionRow>
        {registry?.registry && (
          <>
            <PanelSectionRow>
              <div style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>
                Registry: {registry.registry.status === "remote" ? "Website" : registry.registry.status === "local_fallback" ? "Offline fallback" : "Unavailable"}
              </div>
            </PanelSectionRow>
            <PanelSectionRow>
              <div style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>
                {registry.sources.filter((source) => source.enabled).length} enabled sources · {registry.games.length} catalogue entries
              </div>
            </PanelSectionRow>
          </>
        )}
      </PanelSection>
    </>
  );
}

export default definePlugin(() => ({
  name: "DeckLoad",
  titleView: <div>DeckLoad</div>,
  content: <Content />,
  icon: <FaGamepad />,
}));
