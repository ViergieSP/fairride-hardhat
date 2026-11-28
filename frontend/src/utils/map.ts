import type {
  Coordinates,
  GeocodingSuggestion,
  MapLocation,
  RouteSummary,
} from "../types/fairride";

export const DEFAULT_MAP_CENTER: Coordinates = {
  lat: -6.17539,
  lng: 106.82715,
};

export const LANDMARK_PRESETS: GeocodingSuggestion[] = [
  {
    label: "Stasiun Gambir",
    sublabel: "Gambir, Jakarta Pusat",
    coords: { lat: -6.17665, lng: 106.83058 },
  },
  {
    label: "Monas (Monumen Nasional)",
    sublabel: "Gambir, Jakarta Pusat",
    coords: { lat: -6.17539, lng: 106.82715 },
  },
  {
    label: "Bundaran HI",
    sublabel: "Menteng, Jakarta Pusat",
    coords: { lat: -6.19496, lng: 106.82304 },
  },
  {
    label: "Stasiun Sudirman",
    sublabel: "Tanah Abang, Jakarta Pusat",
    coords: { lat: -6.20238, lng: 106.82348 },
  },
  {
    label: "Blok M Plaza",
    sublabel: "Kebayoran Baru, Jakarta Selatan",
    coords: { lat: -6.24424, lng: 106.79805 },
  },
  {
    label: "Bandara Soekarno-Hatta",
    sublabel: "Tangerang, Banten",
    coords: { lat: -6.12556, lng: 106.6559 },
  },
];

const COORD_TAG_REGEX = /^(.*?)\s*\[(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\]\s*$/;

const searchCache = new Map<string, GeocodingSuggestion[]>();
const reverseCache = new Map<string, string>();
const geocodeCache = new Map<string, Coordinates | null>();
const inFlightGeocode = new Map<string, Promise<Coordinates | null>>();
const routeCache = new Map<string, RouteSummary>();

export function stripCoordTag(raw: string): string {
  const match = raw.trim().match(COORD_TAG_REGEX);
  return match ? match[1].trim() : raw.trim();
}

export function encodeLocation(label: string, coords: Coordinates | null): string {
  const cleanLabel = stripCoordTag(label);
  if (!coords) return cleanLabel;
  return `${cleanLabel} [${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}]`;
}

export function parseLocation(raw: string): MapLocation {
  const trimmed = raw.trim();
  const match = trimmed.match(COORD_TAG_REGEX);
  if (match) {
    const label = match[1].trim() || "Titik Peta";
    const lat = Number(match[2]);
    const lng = Number(match[3]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return { label, coords: { lat, lng } };
    }
  }

  const normalized = trimmed.toLowerCase();
  const preset = LANDMARK_PRESETS.find(
    (p) =>
      p.label.toLowerCase() === normalized ||
      (normalized === "monas" && p.label.toLowerCase().includes("monas"))
  );

  return {
    label: trimmed,
    coords: preset ? preset.coords : null,
  };
}

export function calculateHaversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function estimateFareEth(distanceKm: number): string {
  const baseFare = 0.004;
  const perKmRate = 0.002;
  const raw = Math.max(0.005, baseFare + distanceKm * perKmRate);
  return Number(raw.toFixed(3)).toString();
}

export async function searchPlaces(
  query: string,
  signal?: AbortSignal
): Promise<GeocodingSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return LANDMARK_PRESETS;

  const lower = trimmed.toLowerCase();
  const presetMatches = LANDMARK_PRESETS.filter(
    (p) =>
      p.label.toLowerCase().includes(lower) ||
      p.sublabel.toLowerCase().includes(lower)
  );

  const cached = searchCache.get(lower);
  if (cached) return cached;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", trimmed);
    url.searchParams.set("limit", "5");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "id");

    const res = await fetch(url.toString(), { signal });
    if (!res.ok) return presetMatches;

    const data = (await res.json()) as Array<{
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
    }>;

    const remoteSuggestions: GeocodingSuggestion[] = data
      .map((item) => {
        const parts = item.display_name.split(",").map((s) => s.trim());
        const label = item.name?.trim() || parts[0] || trimmed;
        const sublabel = parts.slice(1, 4).join(", ") || item.display_name;
        return {
          label,
          sublabel,
          coords: { lat: Number(item.lat), lng: Number(item.lon) },
        };
      })
      .filter((s) => Number.isFinite(s.coords.lat) && Number.isFinite(s.coords.lng));

    const merged = [...presetMatches];
    for (const item of remoteSuggestions) {
      const duplicate = merged.some(
        (m) => m.label.toLowerCase() === item.label.toLowerCase()
      );
      if (!duplicate) merged.push(item);
    }

    const finalList = merged.slice(0, 6);
    searchCache.set(lower, finalList);
    return finalList;
  } catch (err) {
    if ((err as { name?: string }).name === "AbortError") throw err;
    return presetMatches;
  }
}

export async function reverseGeocode(
  coords: Coordinates,
  signal?: AbortSignal
): Promise<string> {
  const key = `${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}`;
  const cached = reverseCache.get(key);
  if (cached) return cached;

  const fallback = `Titik Peta (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", coords.lat.toString());
    url.searchParams.set("lon", coords.lng.toString());
    url.searchParams.set("zoom", "17");
    url.searchParams.set("accept-language", "id");

    const res = await fetch(url.toString(), { signal });
    if (!res.ok) return fallback;

    const data = (await res.json()) as {
      name?: string;
      display_name?: string;
      address?: {
        road?: string;
        suburb?: string;
        village?: string;
        city_district?: string;
        city?: string;
        town?: string;
      };
    };

    const addr = data.address;
    const primary = data.name?.trim() || addr?.road;
    const area = addr?.suburb || addr?.village || addr?.city_district || addr?.city || addr?.town;

    const label =
      primary && area && primary !== area
        ? `${primary}, ${area}`
        : primary ||
          data.display_name?.split(",").slice(0, 2).join(", ").trim() ||
          fallback;

    reverseCache.set(key, label);
    return label;
  } catch (err) {
    if ((err as { name?: string }).name === "AbortError") throw err;
    return fallback;
  }
}

export async function geocodeTextCached(text: string): Promise<Coordinates | null> {
  const clean = stripCoordTag(text);
  if (!clean) return null;

  const key = clean.toLowerCase();
  if (geocodeCache.has(key)) {
    return geocodeCache.get(key) ?? null;
  }

  const existingPromise = inFlightGeocode.get(key);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("q", clean);
      url.searchParams.set("limit", "1");
      url.searchParams.set("accept-language", "id");

      const res = await fetch(url.toString());
      if (!res.ok) {
        geocodeCache.set(key, null);
        return null;
      }

      const data = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (data[0]) {
        const lat = Number(data[0].lat);
        const lng = Number(data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const coords = { lat, lng };
          geocodeCache.set(key, coords);
          return coords;
        }
      }

      geocodeCache.set(key, null);
      return null;
    } catch {
      geocodeCache.set(key, null);
      return null;
    } finally {
      inFlightGeocode.delete(key);
    }
  })();

  inFlightGeocode.set(key, promise);
  return promise;
}

export async function fetchDrivingRoute(
  from: Coordinates,
  to: Coordinates,
  signal?: AbortSignal
): Promise<RouteSummary> {
  const cacheKey = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const fallbackDistance = calculateHaversineKm(from, to);
  const fallbackSummary: RouteSummary = {
    distanceKm: fallbackDistance,
    durationMin: Math.max(1, Math.round((fallbackDistance / 30) * 60)),
    coordinates: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    isRoadRoute: false,
  };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal });
    if (!res.ok) return fallbackSummary;

    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates: [number, number][] };
      }>;
    };

    const route = data.routes?.[0];
    if (!route || !route.geometry?.coordinates?.length) {
      return fallbackSummary;
    }

    const summary: RouteSummary = {
      distanceKm: route.distance / 1000,
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      isRoadRoute: true,
    };

    routeCache.set(cacheKey, summary);
    return summary;
  } catch (err) {
    if ((err as { name?: string }).name === "AbortError") throw err;
    return fallbackSummary;
  }
}