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

const searchSteam = callable<[query: string], { ok: boolean; games: GameSearchResult[]; error?: string; message?: string }>("search_steam");
const getGameDetails = callable<[appId: number], GameDetails>("get_game_details");
const scanInstalledGames = callable<[], { ok: boolean; games: { app_id: number; name: string }[]; count: number; error?: string }>("scan_installed_games");
const getSources = callable<[], { ok: boolean; sources: { id: string; name: string; enabled: boolean; downloader?: { enabled: boolean; type: string | null } }[] }>("get_sources");

function Content() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GameSearchResult[]>([]);
  const [selected, setSelected] = useState<GameDetails | null>(null);
  const [installedCount, setInstalledCount] = useState<number | null>(null);
  const [sourceCount, setSourceCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Search the Steam catalog by game name.");

  const runSearch = async () => {
    setBusy(true);
    setSelected(null);
    setStatus("Searching Steam…");
    try {
      const response = await searchSteam(query);
      setResults(response.games ?? []);
      setStatus(response.error ?? response.message ?? (response.games.length ? "Select a game to inspect it." : "No matching games found."));
    } catch {
      setStatus("Steam search failed. Check your connection and try again.");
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

  const loadSources = async () => {
    try {
      const response = await getSources();
      setSourceCount(response.sources.filter((source) => source.enabled).length);
    } catch {
      setSourceCount(0);
    }
  };

  // Load the source count on demand; the plugin remains usable if the registry is unavailable.
  const initialize = () => { void loadSources(); };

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
              placeholder="Search a game or enter a name"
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
            {busy ? "Working…" : "Search Steam"}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => void scanLibrary()}>
            {installedCount === null ? "Scan installed games" : `Rescan installed games (${installedCount})`}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ color: "var(--decky-text-secondary)", fontSize: "12px" }}>
            {status}
          </div>
        </PanelSectionRow>
      </PanelSection>

      {results.length > 0 && (
        <PanelSection title={`Search results (${results.length})`}>
          {results.map((game) => (
            <PanelSectionRow key={game.app_id}>
              <ButtonItem layout="below" onClick={() => void inspectGame(game)}>
                {game.name} · App {game.app_id}
              </ButtonItem>
            </PanelSectionRow>
          ))}
        </PanelSection>
      )}

      {selected?.exists && (
        <PanelSection title="Game details">
          <PanelSectionRow>
            <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
              <strong>{selected.name}</strong>
              <span style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>
                Steam App ID: {selected.app_id}
              </span>
              <span style={{ fontSize: "12px" }}>
                {selected.installed ? "Already installed on this device" : "Not detected in local Steam libraries"}
              </span>
              <span style={{ fontSize: "12px", color: "var(--decky-text-secondary)" }}>
                Setup file: {selected.setup?.status === "unknown" ? "Not inspected" : "Unknown"}
              </span>
              <span style={{ fontSize: "11px", color: "var(--decky-text-secondary)" }}>
                {selected.setup?.note}
              </span>
            </div>
          </PanelSectionRow>
        </PanelSection>
      )}

      <PanelSection title="Sources">
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={initialize}>
            {sourceCount === null ? "Check source registry" : `${sourceCount} enabled sources`}
          </ButtonItem>
        </PanelSectionRow>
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
