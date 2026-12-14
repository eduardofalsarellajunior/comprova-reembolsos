"use client";

import { useEffect, useRef, useState } from "react";

export type MapPoint = { latitude: number; longitude: number };

type MapsApi = {
  Map: new (node: HTMLElement, options: Record<string, unknown>) => { addListener: (name: string, listener: (event: { latLng?: { lat: () => number; lng: () => number } }) => void) => { remove: () => void } };
  Marker: new (options: Record<string, unknown>) => { setMap: (map: null) => void };
};

declare global {
  interface Window { google?: { maps?: MapsApi } }
}

export default function GoogleRoutePicker({ onOrigin, onDestination }: { onOrigin: (point: MapPoint) => void; onDestination: (point: MapPoint) => void }) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<InstanceType<MapsApi["Map"]> | null>(null);
  const markersRef = useRef<InstanceType<MapsApi["Marker"]>[]>([]);
  const nextPointRef = useRef<"origin" | "destination">("origin");
  const [message, setMessage] = useState("Clique no mapa para marcar a origem.");
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;

  useEffect(() => {
    if (!key || !nodeRef.current) return;
    let cancelled = false;
    const initialize = () => {
      if (cancelled || !nodeRef.current || !window.google?.maps || mapRef.current) return;
      const map = new window.google.maps.Map(nodeRef.current, { center: { lat: -21.1775, lng: -47.8103 }, zoom: 11, mapTypeControl: false, streetViewControl: false });
      mapRef.current = map;
      map.addListener("click", (event) => {
        if (!event.latLng || !window.google?.maps) return;
        const point = { latitude: event.latLng.lat(), longitude: event.latLng.lng() };
        if (nextPointRef.current === "origin") {
          markersRef.current.forEach((marker) => marker.setMap(null)); markersRef.current = [];
          markersRef.current.push(new window.google.maps.Marker({ position: { lat: point.latitude, lng: point.longitude }, map, label: "A", title: "Origem" }));
          nextPointRef.current = "destination"; onOrigin(point); setMessage("Agora clique no mapa para marcar o destino.");
        } else {
          if (markersRef.current[1]) markersRef.current[1].setMap(null);
          markersRef.current[1] = new window.google.maps.Marker({ position: { lat: point.latitude, lng: point.longitude }, map, label: "B", title: "Destino" });
          onDestination(point); setMessage("Origem e destino selecionados. Calcule a distância abaixo.");
        }
      });
    };
    if (window.google?.maps) initialize();
    else {
      const id = "inepad-google-maps";
      const existing = document.getElementById(id) as HTMLScriptElement | null;
      if (existing) existing.addEventListener("load", initialize, { once: true });
      else {
        const script = document.createElement("script"); script.id = id; script.async = true; script.defer = true;
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&language=pt-BR&region=BR`;
        script.addEventListener("load", initialize, { once: true }); document.head.appendChild(script);
      }
    }
    return () => { cancelled = true; };
  }, [key, onDestination, onOrigin]);

  if (!key) return <p className="muted">A seleção visual no mapa será liberada quando o administrador configurar a chave de navegador do Google Maps.</p>;
  return <div className="googleMapPicker"><div ref={nodeRef} className="googleMapCanvas" aria-label="Mapa para selecionar origem e destino" /><p>{message}</p><button type="button" onClick={() => { markersRef.current.forEach((marker) => marker.setMap(null)); markersRef.current = []; nextPointRef.current = "origin"; setMessage("Clique no mapa para marcar a origem."); }}>Limpar pontos</button></div>;
}
