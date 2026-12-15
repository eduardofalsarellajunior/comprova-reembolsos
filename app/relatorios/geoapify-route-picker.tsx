"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { Coords, DoneCallback, LayerGroup } from "leaflet";
import { GEOAPIFY_MAP_ENDPOINT, type GeoapifySuggestion } from "@/lib/geoapify-maps";
import type { MapPoint, RoutePoint } from "@/lib/mileage-route";
import { api, supabase } from "@/lib/workspace-browser";

export function GeoapifyAddressField({ point, label, disabled, onChange }: {
  point: RoutePoint; label: string; disabled: boolean; onChange: (point: RoutePoint) => void;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [result, setResult] = useState<{ query: string; items: GeoapifySuggestion[]; error?: string }>();
  const [cursor, setCursor] = useState(-1);
  const query = point.label.trim();
  const selected = Boolean(point.coordinates);
  const visible = focused && !selected && !disabled && result?.query === query ? result : undefined;
  const items = visible?.items;

  useEffect(() => {
    if (disabled || !focused || selected || query.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { suggestions } = await api<{ suggestions: GeoapifySuggestion[] }>(GEOAPIFY_MAP_ENDPOINT, {
          method: "POST", body: JSON.stringify({ action: "search", query }), signal: controller.signal,
        });
        if (!controller.signal.aborted) setResult({ query, items: suggestions });
      } catch (err) {
        if (!controller.signal.aborted) setResult({ query, items: [], error: err instanceof Error ? err.message : "Sugestões indisponíveis." });
      }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [disabled, focused, query, selected]);

  function choose(item: GeoapifySuggestion) {
    onChange({ id: point.id, label: item.label, coordinates: item.coordinates });
    setResult(undefined);
    setCursor(-1);
  }

  return <div className="routeAutocomplete">
    <label htmlFor={id}>{label}</label>
    <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={!!items?.length}
      aria-controls={items?.length ? `${id}-options` : undefined}
      aria-activedescendant={items && cursor >= 0 && cursor < items.length ? `${id}-option-${cursor}` : undefined}
      autoComplete="off" required maxLength={200} placeholder="Digite um endereço ou nome de local" disabled={disabled} value={point.label}
      onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setCursor(-1); }}
      onChange={(event) => { setResult(undefined); setCursor(-1); setFocused(true); onChange({ id: point.id, label: event.target.value }); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && focused) { setFocused(false); setCursor(-1); return; }
        if (!items?.length) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const direction = event.key === "ArrowDown" ? 1 : -1;
          setCursor((current) => current < 0 && direction < 0 ? items.length - 1 : (current + direction + items.length) % items.length);
        } else if (event.key === "Enter" && items[cursor]) {
          event.preventDefault();
          choose(items[cursor]);
        }
      }} />
    {!!items?.length && <div className="routeSuggestions">
      <ul id={`${id}-options`} role="listbox" aria-label={`Sugestões para ${label}`}>
        {items.map((item, index) => <li key={index} id={`${id}-option-${index}`} role="option" aria-selected={cursor === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item)}>{item.label}</li>)}
      </ul>
      <div className="routeGoogleAttribution">
        <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a>
        {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
      </div>
    </div>}
    {visible && !items?.length && <small className="muted" role="status">{visible.error ?? "Nenhuma sugestão. Tente incluir o CEP ou marque o ponto no mapa."}</small>}
  </div>;
}

const attribution = 'Powered by <a href="https://www.geoapify.com/">Geoapify</a> | © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

// Leave room for address and route requests under the Free plan's per-second limit.
let tileQueue = Promise.resolve();
let lastTileStart = -Infinity;
function waitForTileSlot(signal: AbortSignal) {
  const ticket = tileQueue.then(async () => {
    if (signal.aborted) return false;
    const wait = Math.max(0, 350 - (performance.now() - lastTileStart));
    if (wait) await new Promise<void>((resolve) => window.setTimeout(resolve, wait));
    if (signal.aborted) return false;
    lastTileStart = performance.now();
    return true;
  });
  tileQueue = ticket.then(() => undefined);
  return ticket;
}

function protectedTiles(L: typeof import("leaflet")) {
  class ProtectedTiles extends L.GridLayer {
    private pending = new WeakMap<HTMLElement, AbortController>();

    constructor() {
      super({ noWrap: true, keepBuffer: 1, updateWhenIdle: true, attribution });
      this.on("tileunload", ({ tile }: { tile: HTMLElement }) => this.pending.get(tile)?.abort());
    }

    protected override createTile(coords: Coords, done: DoneCallback) {
      const tile = document.createElement("img");
      tile.alt = "";
      tile.setAttribute("role", "presentation");
      const abort = new AbortController();
      this.pending.set(tile, abort);
      void (async () => {
        const { data } = await supabase.auth.getSession();
        if (!data.session) throw new Error("Sessão inválida.");
        if (!(await waitForTileSlot(abort.signal))) return;
        const params = new URLSearchParams({ z: String(coords.z), x: String(coords.x), y: String(coords.y) });
        const response = await fetch(`${GEOAPIFY_MAP_ENDPOINT}?${params}`, {
          headers: { Authorization: `Bearer ${data.session.access_token}` }, signal: abort.signal,
        });
        if (!response.ok) throw new Error(response.status === 429 ? "Mapa temporariamente limitado." : "Mapa indisponível.");
        const blob = await response.blob();
        if (abort.signal.aborted) return;
        const source = URL.createObjectURL(blob);
        tile.onload = () => { URL.revokeObjectURL(source); if (!abort.signal.aborted) done(undefined, tile); };
        tile.onerror = () => { URL.revokeObjectURL(source); if (!abort.signal.aborted) done(new Error("Mapa indisponível."), tile); };
        tile.src = source;
      })().catch((err: Error) => { if (!abort.signal.aborted) done(err, tile); });
      return tile;
    }
  }
  return new ProtectedTiles();
}

export default function GeoapifyRoutePicker({ points, segments, onPick }: {
  points: RoutePoint[]; segments?: [number, number][][]; onPick: (point: MapPoint) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [tileError, setTileError] = useState("");
  const [initialized, setInitialized] = useState<{ L: typeof import("leaflet"); map: import("leaflet").Map; layer: LayerGroup }>();
  const pick = useEffectEvent(onPick);
  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;
    void import("leaflet").then((L) => {
      if (!active || !node.current) return;
      const map = L.map(node.current, { minZoom: 3, maxZoom: 18, scrollWheelZoom: false })
        .setView([-21.1775, -47.8103], 11);
      cleanup = () => map.remove();
      const grid = protectedTiles(L);
      grid.on("tileerror", ({ error }: { error?: Error }) => setTileError(error?.message ?? "Mapa indisponível."));
      grid.on("loading", () => setTileError(""));
      grid.addTo(map);
      const layer = L.layerGroup().addTo(map);
      map.on("click", ({ latlng }) => pick({ latitude: latlng.lat, longitude: latlng.lng }));
      setInitialized({ L, map, layer });
    }).catch(() => { if (active) setTileError("O mapa não pôde ser aberto. Use o percurso manual."); });
    return () => { active = false; cleanup?.(); };
  }, []);

  useEffect(() => {
    if (!initialized) return;
    const { L, map, layer } = initialized;
    layer.clearLayers();
    const positions = points.flatMap(({ coordinates }, index): [number, number][] => {
      if (!coordinates) return [];
      const position: [number, number] = [coordinates.latitude, coordinates.longitude];
      const letter = String.fromCharCode(65 + index);
      L.marker(position, { title: letter, icon: L.divIcon({ className: "mileageMapPin", html: letter, iconSize: [26, 26] }) }).addTo(layer);
      return [position];
    });
    if (segments?.length) {
      const line = L.polyline(segments, { color: "#1b5c98", weight: 5 }).addTo(layer);
      map.fitBounds(line.getBounds(), { padding: [26, 26], maxZoom: 15 });
    } else if (positions.length > 1) {
      map.fitBounds(L.latLngBounds(positions), { padding: [26, 26], maxZoom: 15 });
    } else if (positions.length === 1) {
      map.panTo(positions[0]);
    }
  }, [initialized, points, segments]);

  return <div className="googleMapPicker">
    <div ref={node} className="googleMapCanvas" role="region" aria-label="Mapa do percurso" />
    {tileError ? <p className="mileageHint" role="status">{tileError} Você pode continuar no modo manual.</p>
      : !initialized && <p className="mileageHint" role="status">Carregando mapa…</p>}
  </div>;
}
