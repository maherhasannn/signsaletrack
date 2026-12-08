"use client";
import { APIProvider, Map, AdvancedMarker, Pin, InfoWindow } from "@vis.gl/react-google-maps";
import { useState } from "react";

export type MapPoint = { lat: number; lng: number; label: string; kind: "store" | "checkin" | "photo" | "ping" | "clockout"; far?: boolean };

const COLORS: Record<MapPoint["kind"], string> = {
  store: "#0f172a",
  checkin: "#16a34a",
  photo: "#2563eb",
  ping: "#f59e0b",
  clockout: "#7c3aed",
};

export function ShiftMap({ points, height = 360 }: { points: MapPoint[]; height?: number }) {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
  const [open, setOpen] = useState<number | null>(null);
  if (!points.length) return <div className="flex items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-500" style={{ height }}>No location data</div>;

  const lats = points.map((p) => p.lat), lngs = points.map((p) => p.lng);
  const bounds = { north: Math.max(...lats), south: Math.min(...lats), east: Math.max(...lngs), west: Math.min(...lngs) };

  if (!key) {
    const pad = 0.004;
    const c = points[0];
    const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bounds.west - pad},${bounds.south - pad},${bounds.east + pad},${bounds.north + pad}&layer=mapnik&marker=${c.lat},${c.lng}`;
    return <iframe title="map" src={src} className="w-full rounded-lg border-0" style={{ height }} />;
  }

  return (
    <APIProvider apiKey={key}>
      <div style={{ height }} className="overflow-hidden rounded-lg">
        <Map
          defaultBounds={{ ...bounds, padding: 60 }}
          mapId="DEMO_MAP_ID"
          gestureHandling="cooperative"
          disableDefaultUI={false}
          style={{ width: "100%", height: "100%" }}
        >
          {points.map((p, i) => (
            <AdvancedMarker key={i} position={{ lat: p.lat, lng: p.lng }} onClick={() => setOpen(i)} title={p.label}>
              <Pin background={p.far ? "#dc2626" : COLORS[p.kind]} borderColor="#fff" glyphColor="#fff" scale={p.kind === "store" ? 1.2 : 0.9} />
            </AdvancedMarker>
          ))}
          {open != null && (
            <InfoWindow position={{ lat: points[open].lat, lng: points[open].lng }} onCloseClick={() => setOpen(null)}>
              <div className="text-xs">{points[open].label}</div>
            </InfoWindow>
          )}
        </Map>
      </div>
    </APIProvider>
  );
}

export function MapLegend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-slate-600">
      {Object.entries(COLORS).map(([k, c]) => (
        <span key={k} className="flex items-center gap-1"><span className="h-3 w-3 rounded-full" style={{ background: c }} />{k === "ping" ? "hourly ping" : k}</span>
      ))}
      <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-red-600" />outside geofence</span>
    </div>
  );
}
