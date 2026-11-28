import { useCallback, useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed } from "lucide-react";
import { TripStatus, type Coordinates, type MapTripOverlay } from "../types/fairride";
import { DEFAULT_MAP_CENTER } from "../utils/map";
import { getStatusMeta } from "../utils/web3";

interface RideMapProps {
  heightClass?: string;
  interactive?: boolean;
  selectionMode?: "pickup" | "destination";
  pickupCoords?: Coordinates | null;
  destinationCoords?: Coordinates | null;
  routeCoords?: [number, number][] | null;
  isRoadRoute?: boolean;
  onSelectPoint?: (mode: "pickup" | "destination", coords: Coordinates) => void;
  onDragPoint?: (mode: "pickup" | "destination", coords: Coordinates) => void;
  userLocation?: Coordinates | null;
  trips?: MapTripOverlay[];
  selectedTripId?: bigint | null;
  onSelectTrip?: (tripId: bigint) => void;
  selectedTripRoute?: [number, number][] | null;
  selectedTripIsRoad?: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function createPinIcon(kind: "pickup" | "destination"): L.DivIcon {
  const isPickup = kind === "pickup";
  const bg = isPickup ? "#059669" : "#4f46e5";
  const ring = isPickup ? "rgba(5,150,105,0.22)" : "rgba(79,70,229,0.22)";
  const badge = isPickup ? "J" : "T";

  return L.divIcon({
    className: "",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
    html: `
      <div style="
        width:34px;height:34px;border-radius:9999px;
        background:${ring};display:flex;align-items:center;justify-content:center;
      ">
        <div style="
          width:24px;height:24px;border-radius:9999px;
          background:${bg};color:#fff;font-weight:700;font-size:11px;
          border:2.5px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.3);
          display:flex;align-items:center;justify-content:center;
        ">${badge}</div>
      </div>
    `,
  });
}

function createUserGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `
      <div class="fairride-gps-dot" style="
        width:18px;height:18px;margin:2px;border-radius:9999px;
        background:#0284c7;border:3px solid #fff;
        box-shadow:0 2px 8px rgba(2,132,199,0.5);
      "></div>
    `,
  });
}

function getStatusColors(status: TripStatus) {
  switch (status) {
    case TripStatus.Created:
      return { bg: "#f59e0b", border: "#fef3c7", text: "#ffffff" };
    case TripStatus.Accepted:
      return { bg: "#0284c7", border: "#e0f2fe", text: "#ffffff" };
    case TripStatus.InProgress:
      return { bg: "#4f46e5", border: "#e0e7ff", text: "#ffffff" };
    case TripStatus.Completed:
      return { bg: "#059669", border: "#d1fae5", text: "#ffffff" };
    case TripStatus.Cancelled:
      return { bg: "#e11d48", border: "#ffe4e6", text: "#ffffff" };
  }
}

function createOrderChipIcon(
  tripId: bigint,
  status: TripStatus,
  isSelected: boolean
): L.DivIcon {
  const colors = getStatusColors(status);
  const scale = isSelected ? "transform:scale(1.12);" : "";
  const shadow = isSelected
    ? "0 6px 16px rgba(15,23,42,0.35)"
    : "0 2px 8px rgba(15,23,42,0.22)";

  return L.divIcon({
    className: "",
    iconSize: [48, 28],
    iconAnchor: [24, 14],
    popupAnchor: [0, -14],
    html: `
      <div style="
        display:inline-flex;align-items:center;justify-content:center;
        min-width:44px;height:26px;padding:0 8px;border-radius:9999px;
        background:${colors.bg};color:${colors.text};
        border:2px solid #ffffff;box-shadow:${shadow};
        font-family:ui-monospace,monospace;font-weight:700;font-size:11px;
        ${scale}
      ">#${tripId.toString()}</div>
    `,
  });
}

export function RideMap({
  heightClass = "h-[380px]",
  interactive = false,
  selectionMode = "pickup",
  pickupCoords = null,
  destinationCoords = null,
  routeCoords = null,
  isRoadRoute = false,
  onSelectPoint,
  onDragPoint,
  userLocation = null,
  trips = [],
  selectedTripId = null,
  onSelectTrip,
  selectedTripRoute = null,
  selectedTripIsRoad = false,
}: RideMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const interactiveLayerRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);

  const interactiveRef = useRef(interactive);
  const selectionModeRef = useRef(selectionMode);
  const onSelectPointRef = useRef(onSelectPoint);
  const onDragPointRef = useRef(onDragPoint);
  const onSelectTripRef = useRef(onSelectTrip);
  const lastBoundsKeyRef = useRef<string>("");

  interactiveRef.current = interactive;
  selectionModeRef.current = selectionMode;
  onSelectPointRef.current = onSelectPoint;
  onDragPointRef.current = onDragPoint;
  onSelectTripRef.current = onSelectTrip;

  const collectBoundsPoints = useCallback((): [number, number][] => {
    const pts: [number, number][] = [];

    if (pickupCoords) pts.push([pickupCoords.lat, pickupCoords.lng]);
    if (destinationCoords) pts.push([destinationCoords.lat, destinationCoords.lng]);
    if (routeCoords && routeCoords.length > 0) {
      pts.push(...routeCoords);
    }

    if (selectedTripId !== null) {
      const selected = trips.find((t) => t.tripId === selectedTripId);
      if (selected?.pickup.coords) {
        pts.push([selected.pickup.coords.lat, selected.pickup.coords.lng]);
      }
      if (selected?.destination.coords) {
        pts.push([selected.destination.coords.lat, selected.destination.coords.lng]);
      }
      if (selectedTripRoute && selectedTripRoute.length > 0) {
        pts.push(...selectedTripRoute);
      }
    } else if (pts.length === 0) {
      for (const trip of trips) {
        if (trip.pickup.coords) pts.push([trip.pickup.coords.lat, trip.pickup.coords.lng]);
        if (trip.destination.coords) {
          pts.push([trip.destination.coords.lat, trip.destination.coords.lng]);
        }
      }
    }

    if (pts.length === 0 && userLocation) {
      pts.push([userLocation.lat, userLocation.lng]);
    }
    return pts;
  }, [
    pickupCoords,
    destinationCoords,
    routeCoords,
    trips,
    selectedTripId,
    selectedTripRoute,
    userLocation,
  ]);

  const handleRecenter = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const pts = collectBoundsPoints();
    if (pts.length === 1) {
      map.flyTo(pts[0], 15, { duration: 0.6 });
    } else if (pts.length > 1) {
      map.flyToBounds(L.latLngBounds(pts), {
        padding: [42, 42],
        maxZoom: 15,
        duration: 0.6,
      });
    } else {
      map.flyTo([DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng], 13, { duration: 0.6 });
    }
  }, [collectBoundsPoints]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);
    const interactiveGroup = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (!interactiveRef.current || !onSelectPointRef.current) return;
      onSelectPointRef.current(selectionModeRef.current, {
        lat: e.latlng.lat,
        lng: e.latlng.lng,
      });
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);

    mapRef.current = map;
    overlayLayerRef.current = overlayGroup;
    interactiveLayerRef.current = interactiveGroup;

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      overlayLayerRef.current = null;
      interactiveLayerRef.current = null;
      lastBoundsKeyRef.current = "";
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getContainer().style.cursor = interactive ? "crosshair" : "grab";
  }, [interactive]);

  useEffect(() => {
    const group = interactiveLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (userLocation) {
      L.marker([userLocation.lat, userLocation.lng], {
        icon: createUserGpsIcon(),
        interactive: false,
      }).addTo(group);
    }

    if (routeCoords && routeCoords.length >= 2) {
      L.polyline(routeCoords, {
        color: "#059669",
        weight: 5,
        opacity: 0.85,
        dashArray: isRoadRoute ? undefined : "8 8",
      }).addTo(group);
    }

    if (pickupCoords) {
      const marker = L.marker([pickupCoords.lat, pickupCoords.lng], {
        icon: createPinIcon("pickup"),
        draggable: interactive && Boolean(onDragPointRef.current),
      }).addTo(group);

      marker.bindTooltip("Jemput (J)", { direction: "top", offset: [0, -14] });
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onDragPointRef.current?.("pickup", { lat: pos.lat, lng: pos.lng });
      });
    }

    if (destinationCoords) {
      const marker = L.marker([destinationCoords.lat, destinationCoords.lng], {
        icon: createPinIcon("destination"),
        draggable: interactive && Boolean(onDragPointRef.current),
      }).addTo(group);

      marker.bindTooltip("Tujuan (T)", { direction: "top", offset: [0, -14] });
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onDragPointRef.current?.("destination", { lat: pos.lat, lng: pos.lng });
      });
    }
  }, [
    interactive,
    pickupCoords,
    destinationCoords,
    routeCoords,
    isRoadRoute,
    userLocation,
  ]);

  useEffect(() => {
    const group = overlayLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const selectedTrip =
      selectedTripId !== null
        ? trips.find((t) => t.tripId === selectedTripId) ?? null
        : null;

    if (selectedTrip) {
      const pCoords = selectedTrip.pickup.coords;
      const dCoords = selectedTrip.destination.coords;

      if (selectedTripRoute && selectedTripRoute.length >= 2) {
        L.polyline(selectedTripRoute, {
          color: "#4f46e5",
          weight: 5,
          opacity: 0.9,
          dashArray: selectedTripIsRoad ? undefined : "8 8",
        }).addTo(group);
      } else if (pCoords && dCoords) {
        L.polyline(
          [
            [pCoords.lat, pCoords.lng],
            [dCoords.lat, dCoords.lng],
          ],
          {
            color: "#4f46e5",
            weight: 4,
            opacity: 0.75,
            dashArray: "8 8",
          }
        ).addTo(group);
      }

      if (pCoords) {
        const meta = getStatusMeta(selectedTrip.status);
        L.marker([pCoords.lat, pCoords.lng], {
          icon: createPinIcon("pickup"),
        })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45">
              <strong>Order #${selectedTrip.tripId.toString()}</strong> (${escapeHtml(meta.label)})<br/>
              <span style="color:#059669;font-weight:600">Jemput:</span> ${escapeHtml(selectedTrip.pickup.label)}<br/>
              <span style="color:#4f46e5;font-weight:600">Tujuan:</span> ${escapeHtml(selectedTrip.destination.label)}<br/>
              <span>Tarif: <strong>${escapeHtml(selectedTrip.fareEth)} ETH</strong></span>
            </div>`
          )
          .addTo(group);
      }

      if (dCoords) {
        L.marker([dCoords.lat, dCoords.lng], {
          icon: createPinIcon("destination"),
        })
          .bindTooltip(`Tujuan #${selectedTrip.tripId.toString()}`, {
            direction: "top",
            offset: [0, -14],
          })
          .addTo(group);
      }
    }

    for (const trip of trips) {
      if (selectedTrip && trip.tripId === selectedTrip.tripId) continue;
      const anchor = trip.pickup.coords ?? trip.destination.coords;
      if (!anchor) continue;

      const meta = getStatusMeta(trip.status);
      const chip = L.marker([anchor.lat, anchor.lng], {
        icon: createOrderChipIcon(trip.tripId, trip.status, false),
      }).addTo(group);

      chip.bindTooltip(
        `#${trip.tripId.toString()} • ${trip.pickup.label} → ${trip.destination.label} (${meta.label})`,
        { direction: "top", offset: [0, -12] }
      );

      chip.on("click", () => {
        onSelectTripRef.current?.(trip.tripId);
      });
    }
  }, [trips, selectedTripId, selectedTripRoute, selectedTripIsRoad]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const keyParts: string[] = [];
    if (pickupCoords) {
      keyParts.push(`p:${pickupCoords.lat.toFixed(4)},${pickupCoords.lng.toFixed(4)}`);
    }
    if (destinationCoords) {
      keyParts.push(`d:${destinationCoords.lat.toFixed(4)},${destinationCoords.lng.toFixed(4)}`);
    }
    if (selectedTripId !== null) {
      keyParts.push(`s:${selectedTripId.toString()}`);
      if (selectedTripRoute?.length) {
        keyParts.push(`r:${selectedTripRoute.length}`);
      }
    } else if (!pickupCoords && !destinationCoords && trips.length > 0) {
      keyParts.push(`all:${trips.filter((t) => t.pickup.coords || t.destination.coords).length}`);
    } else if (!pickupCoords && !destinationCoords && userLocation) {
      keyParts.push(`u:${userLocation.lat.toFixed(3)},${userLocation.lng.toFixed(3)}`);
    }

    const nextKey = keyParts.join("|");
    if (!nextKey || nextKey === lastBoundsKeyRef.current) return;
    lastBoundsKeyRef.current = nextKey;

    const pts = collectBoundsPoints();
    if (pts.length === 1) {
      map.flyTo(pts[0], 15, { duration: 0.5 });
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), {
        padding: [42, 42],
        maxZoom: 15,
        animate: true,
      });
    }
  }, [
    pickupCoords,
    destinationCoords,
    selectedTripId,
    selectedTripRoute,
    trips,
    userLocation,
    collectBoundsPoints,
  ]);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />

      <button
        type="button"
        onClick={handleRecenter}
        title="Pusatkan Peta"
        className="absolute right-3 bottom-6 z-[450] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur-sm transition hover:bg-white"
      >
        <LocateFixed className="h-3.5 w-3.5 text-emerald-600" />
        <span>Pusatkan</span>
      </button>
    </div>
  );
}