"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { MapPoint, RoutePoint } from "@/lib/mileage-route";

type LatLng = { lat: () => number; lng: () => number };
type MapsInstance = {
  addListener: (name: string, listener: (event: { latLng?: LatLng }) => void) => { remove: () => void };
  fitBounds: (bounds: unknown, padding: number) => void;
  panTo: (point: unknown) => void;
};
type MapLibrary = {
  Map: new (node: HTMLElement, options: Record<string, unknown>) => MapsInstance;
  Polyline: new (options: Record<string, unknown>) => { setMap: (map: null) => void };
};
type MapsApi = {
  importLibrary: (name: string) => Promise<unknown>;
  Marker: new (options: Record<string, unknown>) => { setMap: (map: null) => void };
  LatLngBounds: new () => { extend: (position: unknown) => void };
};
type Prediction = {
  placeId: string;
  text: { toString: () => string };
  toPlace: () => { location?: LatLng; fetchFields: (options: { fields: string[] }) => Promise<unknown> };
};
type PlacesApi = {
  AutocompleteSessionToken: new () => object;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (options: Record<string, unknown>) => Promise<{ suggestions: { placePrediction?: Prediction }[] }>;
  };
};

declare global {
  interface Window { google?: { maps?: MapsApi }; inepadGoogleMapsReady?: () => void }
}

export const hasGoogleMapsKey = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY);
let mapsPromise: Promise<MapsApi> | undefined;
let placesPromise: Promise<PlacesApi> | undefined;

function loadMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise<MapsApi>((resolve, reject) => {
    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;
    if (!key) { reject(new Error("Google Maps não configurado.")); return; }
    const script = document.createElement("script");
    const timeout = setTimeout(() => fail(), 15000);
    function fail() {
      clearTimeout(timeout);
      delete window.inepadGoogleMapsReady;
      script.remove();
      reject(new Error("O Google Maps não pôde ser carregado."));
    }
    window.inepadGoogleMapsReady = () => {
      if (!window.google?.maps?.importLibrary) { fail(); return; }
      clearTimeout(timeout);
      delete window.inepadGoogleMapsReady;
      resolve(window.google.maps);
    };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=inepadGoogleMapsReady&language=pt-BR&region=BR&v=weekly`;
    script.async = true;
    script.onerror = fail;
    document.head.appendChild(script);
  }).catch((error: unknown) => { mapsPromise = undefined; throw error; });
  return mapsPromise;
}

function loadPlaces() {
  placesPromise ??= loadMaps().then((maps) => maps.importLibrary("places") as Promise<PlacesApi>)
    .catch((error: unknown) => { placesPromise = undefined; throw error; });
  return placesPromise;
}

export function GoogleAddressField({ point, label, disabled, onChange, onLocate }: {
  point: RoutePoint; label: string; disabled: boolean; onChange: (point: RoutePoint) => void;
  onLocate: (id: number, placeId: string, coordinates: MapPoint) => void;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [result, setResult] = useState<{ query: string; items: Prediction[]; error?: boolean }>();
  const [cursor, setCursor] = useState(-1);
  const session = useRef<object | null>(null);
  const selection = useRef(0);
  const query = point.label.trim();
  const selected = Boolean(point.placeId || point.coordinates);
  const visibleResult = focused && !selected && !disabled && result?.query === query ? result : undefined;
  const items = visibleResult?.items;

  useEffect(() => {
    if (disabled || !focused || selected || query.length < 3) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const places = await loadPlaces();
        if (!current) return;
        session.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query, sessionToken: session.current, includedRegionCodes: ["br"], language: "pt-BR",
        });
        if (current) setResult({ query, items: suggestions.flatMap((item) => item.placePrediction ? [item.placePrediction] : []) });
      } catch {
        if (current) setResult({ query, items: [], error: true });
      }
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [disabled, focused, query, selected]);

  function choose(prediction: Prediction) {
    const label = prediction.text.toString().slice(0, 300);
    const version = ++selection.current;
    const chosen = { id: point.id, label, placeId: prediction.placeId };
    onChange(chosen);
    setResult(undefined);
    setCursor(-1);
    const place = prediction.toPlace();
    session.current = null;
    void place.fetchFields({ fields: ["location"] }).then(() => {
      if (selection.current !== version || !place.location) return;
      // The selected place ID already works for route calculation; coordinates are only for displaying the pin.
      onLocate(point.id, prediction.placeId, { latitude: place.location.lat(), longitude: place.location.lng() });
    }).catch(() => {});
  }

  return <div className="routeAutocomplete">
    <label htmlFor={id}>{label}</label>
    <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={!!items?.length}
      aria-controls={items?.length ? `${id}-options` : undefined}
      aria-activedescendant={items && cursor >= 0 && cursor < items.length ? `${id}-option-${cursor}` : undefined}
      autoComplete="off" required maxLength={300} placeholder="Digite um endereço ou nome de local" disabled={disabled} value={point.label}
      onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setCursor(-1); }}
      onChange={(event) => { selection.current++; setResult(undefined); setCursor(-1); setFocused(true); onChange({ id: point.id, label: event.target.value }); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && focused) { setFocused(false); setCursor(-1); return; }
        if (!items?.length) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const delta = event.key === "ArrowDown" ? 1 : -1;
          setCursor((current) => current < 0 && delta < 0 ? items.length - 1 : (current + delta + items.length) % items.length);
        } else if (event.key === "Enter" && items[cursor]) {
          event.preventDefault();
          choose(items[cursor]);
        }
      }} />
    {!!items?.length && <div className="routeSuggestions">
      <ul id={`${id}-options`} role="listbox" aria-label={`Sugestões para ${label}`}>
        {items.map((item, index) => <li key={item.placeId} id={`${id}-option-${index}`} role="option" aria-selected={cursor === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item)}>{item.text.toString()}</li>)}
      </ul>
      <div className="routeGoogleAttribution" translate="no">Google Maps</div>
    </div>}
    {visibleResult && !items?.length && <small className="muted" role="status">{visibleResult.error
      ? "Sugestões indisponíveis. Você pode informar o endereço completo."
      : "Nenhuma sugestão. Experimente incluir a cidade ou o CEP."}</small>}
  </div>;
}

export default function GoogleRoutePicker({ points, encodedPolyline, onPick }: {
  points: RoutePoint[]; encodedPolyline?: string | null; onPick: (point: MapPoint) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ maps: MapsApi; library: MapLibrary; instance: MapsInstance }>();
  const [error, setError] = useState(false);
  const pick = useEffectEvent(onPick);
  useEffect(() => {
    if (!hasGoogleMapsKey) return;
    let mounted = true;
    let listener: { remove: () => void } | undefined;
    void loadMaps().then(async (maps) => {
      const library = await maps.importLibrary("maps") as MapLibrary;
      await maps.importLibrary("marker");
      if (!mounted || !node.current) return;
      const instance = new library.Map(node.current, {
        center: { lat: -21.1775, lng: -47.8103 }, zoom: 11, mapTypeControl: false, streetViewControl: false,
      });
      listener = instance.addListener("click", ({ latLng }) => {
        if (latLng) pick({ latitude: latLng.lat(), longitude: latLng.lng() });
      });
      setMap({ maps, library, instance });
    }).catch(() => { if (mounted) setError(true); });
    return () => { mounted = false; listener?.remove(); };
  }, []);

  useEffect(() => {
    if (!map) return;
    const bounds = new map.maps.LatLngBounds();
    const positions = points.flatMap(({ coordinates, label }, index) => coordinates
      ? [{ position: { lat: coordinates.latitude, lng: coordinates.longitude }, label, index }] : []);
    const markers = positions.map(({ position, label, index }) => {
      bounds.extend(position);
      return new map.maps.Marker({ position, map: map.instance, label: String.fromCharCode(65 + index), title: label });
    });
    if (!encodedPolyline && positions.length > 1) map.instance.fitBounds(bounds, 40);
    else if (!encodedPolyline && positions.length === 1) map.instance.panTo(positions[0].position);
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, points, encodedPolyline]);

  useEffect(() => {
    if (!map || !encodedPolyline) return;
    let mounted = true;
    let line: InstanceType<MapLibrary["Polyline"]> | undefined;
    void (map.maps.importLibrary("geometry") as Promise<{ encoding: { decodePath: (value: string) => LatLng[] } }>).then(({ encoding }) => {
      if (!mounted) return;
      const path = encoding.decodePath(encodedPolyline);
      if (!path.length) return;
      line = new map.library.Polyline({ path, map: map.instance, strokeColor: "#1b5c98", strokeWeight: 5 });
      const bounds = new map.maps.LatLngBounds();
      path.forEach((point) => bounds.extend(point));
      map.instance.fitBounds(bounds, 40);
    }).catch(() => {});
    return () => { mounted = false; line?.setMap(null); };
  }, [encodedPolyline, map]);

  if (!hasGoogleMapsKey) return <p className="mileageHint" role="status">O Google Maps ainda não foi configurado. Você pode lançar o percurso manualmente.</p>;
  return <div className="googleMapPicker">
    <div ref={node} className="googleMapCanvas" role="region" aria-label="Mapa do percurso" />
    {error ? <p className="mileageHint" role="status">Não foi possível abrir o mapa. Use o modo manual ou tente novamente.</p>
      : !map && <p className="mileageHint" role="status">Carregando mapa…</p>}
  </div>;
}
