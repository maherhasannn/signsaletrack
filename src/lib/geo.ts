/** Great-circle distance in meters. */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function distanceOrNull(
  store: { lat: number | null; lng: number | null },
  p: { lat?: number | null; lng?: number | null },
) {
  if (store.lat == null || store.lng == null || p.lat == null || p.lng == null) return null;
  return Math.round(distanceMeters({ lat: store.lat, lng: store.lng }, { lat: p.lat, lng: p.lng }));
}

// Fallback time zones by US state / CA province / MX state code when geocoding is unavailable.
const STATE_TZ: Record<string, string> = {
  // US
  AL: "America/Chicago", AK: "America/Anchorage", AZ: "America/Phoenix", AR: "America/Chicago",
  CA: "America/Los_Angeles", CO: "America/Denver", CT: "America/New_York", DE: "America/New_York",
  DC: "America/New_York", FL: "America/New_York", GA: "America/New_York", HI: "Pacific/Honolulu",
  ID: "America/Boise", IL: "America/Chicago", IN: "America/Indiana/Indianapolis", IA: "America/Chicago",
  KS: "America/Chicago", KY: "America/New_York", LA: "America/Chicago", ME: "America/New_York",
  MD: "America/New_York", MA: "America/New_York", MI: "America/Detroit", MN: "America/Chicago",
  MS: "America/Chicago", MO: "America/Chicago", MT: "America/Denver", NE: "America/Chicago",
  NV: "America/Los_Angeles", NH: "America/New_York", NJ: "America/New_York", NM: "America/Denver",
  NY: "America/New_York", NC: "America/New_York", ND: "America/Chicago", OH: "America/New_York",
  OK: "America/Chicago", OR: "America/Los_Angeles", PA: "America/New_York", RI: "America/New_York",
  SC: "America/New_York", SD: "America/Chicago", TN: "America/Chicago", TX: "America/Chicago",
  UT: "America/Denver", VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles",
  WV: "America/New_York", WI: "America/Chicago", WY: "America/Denver", PR: "America/Puerto_Rico",
  // Canada
  BC: "America/Vancouver", AB: "America/Edmonton", SK: "America/Regina", MB: "America/Winnipeg",
  ON: "America/Toronto", QC: "America/Toronto", NB: "America/Moncton", NS: "America/Halifax",
  PE: "America/Halifax", NL: "America/St_Johns", YT: "America/Whitehorse", NT: "America/Yellowknife",
  NU: "America/Iqaluit",
};

const CA_PROVINCES = new Set(["BC","AB","SK","MB","ON","QC","NB","NS","PE","NL","YT","NT","NU"]);

export function guessCountry(state: string): "US" | "CA" | "MX" {
  const s = state.trim().toUpperCase();
  if (CA_PROVINCES.has(s)) return "CA";
  if (STATE_TZ[s]) return "US";
  return "MX";
}

export function fallbackTimezone(state: string, country: string) {
  const s = state.trim().toUpperCase();
  if (STATE_TZ[s]) return STATE_TZ[s];
  if (country === "MX") return "America/Mexico_City";
  return "America/New_York";
}

/** Geocode an address with Google (lat/lng + IANA time zone). Returns null if not configured or not found. */
export async function geocode(address: string): Promise<{ lat: number; lng: number; timezone: string | null } | null> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) return null;
  try {
    const g = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${key}`,
    ).then((r) => r.json());
    const loc = g?.results?.[0]?.geometry?.location;
    if (!loc) return null;
    let timezone: string | null = null;
    const tz = await fetch(
      `https://maps.googleapis.com/maps/api/timezone/json?location=${loc.lat},${loc.lng}&timestamp=${Math.floor(Date.now() / 1000)}&key=${key}`,
    ).then((r) => r.json());
    if (tz?.status === "OK") timezone = tz.timeZoneId;
    return { lat: loc.lat, lng: loc.lng, timezone };
  } catch {
    return null;
  }
}
