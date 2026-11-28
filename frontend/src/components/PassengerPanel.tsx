import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Coins,
  ShieldCheck,
  Star,
  XCircle,
  CheckCircle2,
  Loader2,
  ArrowUpDown,
  MapPin,
  Clock,
  Route,
  Eye,
  LocateFixed,
} from "lucide-react";
import {
  TripStatus,
  type Coordinates,
  type GeocodingSuggestion,
  type RouteSummary,
  type TripItem,
} from "../types/fairride";
import { useResolvedTrips } from "../hooks/useResolvedTrips";
import {
  encodeLocation,
  estimateFareEth,
  fetchDrivingRoute,
  parseLocation,
  reverseGeocode,
} from "../utils/map";
import { formatEth, getStatusMeta, shortenAddress, ZERO_ADDRESS } from "../utils/web3";
import { LocationSearchInput } from "./LocationSearchInput";
import { RideMap } from "./RideMap";

interface PassengerPanelProps {
  account: string | null;
  trips: TripItem[];
  pendingTx: string | null;
  onRequestTrip: (pickup: string, destination: string, fareEth: string) => Promise<boolean>;
  onCancelTrip: (tripId: bigint) => Promise<void>;
  onCompleteTrip: (tripId: bigint) => Promise<void>;
  onRateDriver: (tripId: bigint, rating: number) => Promise<void>;
}

const FARE_PRESETS = ["0.01", "0.05", "0.1", "0.25"];

export function PassengerPanel({
  account,
  trips,
  pendingTx,
  onRequestTrip,
  onCancelTrip,
  onCompleteTrip,
  onRateDriver,
}: PassengerPanelProps) {
  const [pickupLabel, setPickupLabel] = useState("");
  const [pickupCoords, setPickupCoords] = useState<Coordinates | null>(null);
  const [destinationLabel, setDestinationLabel] = useState("");
  const [destinationCoords, setDestinationCoords] = useState<Coordinates | null>(null);

  const [selectionMode, setSelectionMode] = useState<"pickup" | "destination">("pickup");
  const [fareEth, setFareEth] = useState("0.05");
  const [route, setRoute] = useState<RouteSummary | null>(null);
  const [isRouting, setIsRouting] = useState(false);

  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [previewTripId, setPreviewTripId] = useState<bigint | null>(null);
  const [selectedRatings, setSelectedRatings] = useState<Record<string, number>>({});

  const reverseAbortRef = useRef<AbortController | null>(null);

  const myTrips = trips.filter(
    (t) => account && t.passenger.toLowerCase() === account.toLowerCase()
  );
  const resolvedMyTrips = useResolvedTrips(myTrips);

  const previewOverlay =
    previewTripId !== null
      ? resolvedMyTrips.find((t) => t.tripId === previewTripId) ?? null
      : null;

  const activeFrom = previewOverlay ? previewOverlay.pickup.coords : pickupCoords;
  const activeTo = previewOverlay ? previewOverlay.destination.coords : destinationCoords;

  useEffect(() => {
    if (!activeFrom || !activeTo) {
      setRoute(null);
      setIsRouting(false);
      return;
    }

    const controller = new AbortController();
    setIsRouting(true);

    fetchDrivingRoute(activeFrom, activeTo, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setRoute(res);
        }
      })
      .catch(() => {
        // Dibatalkan saat koordinat berubah
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsRouting(false);
        }
      });

    return () => controller.abort();
  }, [activeFrom, activeTo]);

  const applyMapCoordinates = async (
    mode: "pickup" | "destination",
    coords: Coordinates,
    autoAdvance: boolean
  ) => {
    setPreviewTripId(null);
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    if (mode === "pickup") {
      setPickupCoords(coords);
      setPickupLabel(`Memuat alamat (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})...`);
      if (autoAdvance && !destinationCoords) {
        setSelectionMode("destination");
      }
      try {
        const name = await reverseGeocode(coords, controller.signal);
        if (!controller.signal.aborted) setPickupLabel(name);
      } catch {
        // Dibatalkan oleh klik berikutnya
      }
    } else {
      setDestinationCoords(coords);
      setDestinationLabel(`Memuat alamat (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})...`);
      try {
        const name = await reverseGeocode(coords, controller.signal);
        if (!controller.signal.aborted) setDestinationLabel(name);
      } catch {
        // Dibatalkan oleh klik berikutnya
      }
    }
  };

  const handleSelectSuggestion = (
    mode: "pickup" | "destination",
    suggestion: GeocodingSuggestion
  ) => {
    setPreviewTripId(null);
    if (mode === "pickup") {
      setPickupLabel(suggestion.label);
      setPickupCoords(suggestion.coords);
      if (!destinationCoords) setSelectionMode("destination");
    } else {
      setDestinationLabel(suggestion.label);
      setDestinationCoords(suggestion.coords);
    }
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGpsError("Browser Anda tidak mendukung GPS Geolocation.");
      return;
    }

    setIsLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: Coordinates = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setIsLocating(false);
        applyMapCoordinates("pickup", coords, true);
      },
      () => {
        setIsLocating(false);
        setGpsError("Izin lokasi GPS ditolak atau tidak tersedia.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSwapLocations = () => {
    setPreviewTripId(null);
    setPickupLabel(destinationLabel);
    setPickupCoords(destinationCoords);
    setDestinationLabel(pickupLabel);
    setDestinationCoords(pickupCoords);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pickupLabel.trim() || !destinationLabel.trim() || Number(fareEth) <= 0) return;

    const encodedPickup = encodeLocation(pickupLabel, pickupCoords);
    const encodedDestination = encodeLocation(destinationLabel, destinationCoords);

    const ok = await onRequestTrip(encodedPickup, encodedDestination, fareEth);
    if (ok) {
      setPickupLabel("");
      setPickupCoords(null);
      setDestinationLabel("");
      setDestinationCoords(null);
      setRoute(null);
      setPreviewTripId(null);
      setSelectionMode("pickup");
    }
  };

  const suggestedFare =
    !previewOverlay && route ? estimateFareEth(route.distanceKm) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Pesan Perjalanan Baru</h2>
          <p className="mt-1 text-xs text-slate-500">
            Ketik alamat, pilih preset, atau klik langsung pada peta untuk menentukan rute.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <LocationSearchInput
              label="Lokasi Jemput"
              placeholder="Contoh: Stasiun Gambir"
              variant="pickup"
              value={pickupLabel}
              coords={pickupCoords}
              isPickingOnMap={previewTripId === null && selectionMode === "pickup"}
              onChangeText={(text) => {
                setPreviewTripId(null);
                setPickupLabel(text);
                if (!text.trim()) setPickupCoords(null);
                else {
                  const parsed = parseLocation(text);
                  setPickupCoords(parsed.coords);
                }
              }}
              onSelectSuggestion={(item) => handleSelectSuggestion("pickup", item)}
              onToggleMapPick={() => {
                setPreviewTripId(null);
                setSelectionMode("pickup");
              }}
              onRequestGps={handleUseMyGps}
              isLocating={isLocating}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSwapLocations}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <ArrowUpDown className="h-3 w-3" />
                <span>Tukar Jemput & Tujuan</span>
              </button>
            </div>

            <LocationSearchInput
              label="Tujuan"
              placeholder="Contoh: Bandara Soekarno-Hatta"
              variant="destination"
              value={destinationLabel}
              coords={destinationCoords}
              isPickingOnMap={previewTripId === null && selectionMode === "destination"}
              onChangeText={(text) => {
                setPreviewTripId(null);
                setDestinationLabel(text);
                if (!text.trim()) setDestinationCoords(null);
                else {
                  const parsed = parseLocation(text);
                  setDestinationCoords(parsed.coords);
                }
              }}
              onSelectSuggestion={(item) => handleSelectSuggestion("destination", item)}
              onToggleMapPick={() => {
                setPreviewTripId(null);
                setSelectionMode("destination");
              }}
            />

            {gpsError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                {gpsError}
              </div>
            )}

            {!previewOverlay && (isRouting || route) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs">
                {isRouting ? (
                  <span className="inline-flex items-center gap-1.5 text-indigo-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menghitung rute perjalanan...
                  </span>
                ) : route ? (
                  <>
                    <div className="flex items-center gap-3 font-semibold text-indigo-950">
                      <span className="inline-flex items-center gap-1">
                        <Route className="h-3.5 w-3.5 text-indigo-600" />
                        {route.distanceKm.toFixed(1)} km
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-indigo-600" />
                        ~{route.durationMin} mnt
                      </span>
                    </div>
                    {suggestedFare && (
                      <button
                        type="button"
                        onClick={() => setFareEth(suggestedFare)}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700"
                      >
                        Pakai ~{suggestedFare} ETH
                      </button>
                    )}
                  </>
                ) : null}
              </div>
            )}

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                Tarif Perjalanan (ETH)
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                required
                value={fareEth}
                onChange={(e) => setFareEth(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {FARE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFareEth(preset)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      fareEth === preset
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {preset} ETH
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>Potongan Komisi Platform</span>
                <span className="font-bold text-emerald-700">0% (0 ETH)</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-slate-600">
                <span>Penalti Pembatalan</span>
                <span className="font-bold text-emerald-700">0% (Refund Penuh)</span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-emerald-200/70 pt-2 font-semibold text-slate-900">
                <span>100% Diterima Pengemudi</span>
                <span className="font-mono text-emerald-700">{fareEth || "0"} ETH</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={!account || pendingTx !== null}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {pendingTx === "request" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mengunci Dana di Escrow...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {account ? "Pesan & Kunci Escrow" : "Hubungkan Wallet Terlebih Dahulu"}
                  </span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <div className="space-y-6 lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {previewOverlay
                  ? `Pratinjau Rute Order #${previewOverlay.tripId.toString()}`
                  : "Peta Rute Interaktif"}
              </h2>
              <p className="text-[11px] text-slate-500">
                {previewOverlay
                  ? `${previewOverlay.pickup.label} → ${previewOverlay.destination.label}`
                  : "Klik pada peta untuk memilih titik, atau seret pin (J)/(T) untuk presisi."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {previewOverlay ? (
                <button
                  type="button"
                  onClick={() => setPreviewTripId(null)}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  Kembali ke Mode Pesan
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectionMode("pickup")}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      selectionMode === "pickup"
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Set Jemput (J)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectionMode("destination")}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      selectionMode === "destination"
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Set Tujuan (T)
                  </button>
                  <button
                    type="button"
                    onClick={handleUseMyGps}
                    disabled={isLocating}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    <span>GPS</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <RideMap
            heightClass="h-[340px]"
            interactive={!previewOverlay}
            selectionMode={selectionMode}
            pickupCoords={previewOverlay ? null : pickupCoords}
            destinationCoords={previewOverlay ? null : destinationCoords}
            routeCoords={!previewOverlay && route ? route.coordinates : null}
            isRoadRoute={!previewOverlay && Boolean(route?.isRoadRoute)}
            onSelectPoint={(mode, coords) => applyMapCoordinates(mode, coords, true)}
            onDragPoint={(mode, coords) => applyMapCoordinates(mode, coords, false)}
            userLocation={userLocation}
            trips={previewOverlay ? [previewOverlay] : []}
            selectedTripId={previewOverlay ? previewOverlay.tripId : null}
            selectedTripRoute={previewOverlay && route ? route.coordinates : null}
            selectedTripIsRoad={Boolean(previewOverlay && route?.isRoadRoute)}
          />

          {previewOverlay && route && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
              <span>
                Jarak rute: <strong>{route.distanceKm.toFixed(1)} km</strong> • Estimasi:{" "}
                <strong>~{route.durationMin} menit</strong>
              </span>
              <span className="font-mono font-bold text-emerald-700">
                {previewOverlay.fareEth} ETH
              </span>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Pesanan Saya ({myTrips.length})
            </h2>
            <span className="text-xs text-slate-500">Auto-update real-time</span>
          </div>

          {!account ? (
            <div className="mt-8 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Hubungkan MetaMask untuk membuat dan memantau pesanan Anda.
            </div>
          ) : myTrips.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Anda belum memiliki pesanan perjalanan. Buat pesanan pertama di panel sebelah kiri.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {myTrips.map((trip) => {
                const meta = getStatusMeta(trip.status);
                const tripKey = trip.tripId.toString();
                const currentStar = selectedRatings[tripKey] ?? 5;
                const overlay = resolvedMyTrips.find((r) => r.tripId === trip.tripId);
                const isPreviewed = previewTripId === trip.tripId;
                const hasMapCoords = Boolean(
                  overlay?.pickup.coords || overlay?.destination.coords
                );

                return (
                  <div
                    key={tripKey}
                    className={`rounded-xl border p-4 transition ${
                      isPreviewed
                        ? "border-indigo-400 bg-indigo-50/30 ring-1 ring-indigo-200"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                          #{tripKey}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {hasMapCoords && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewTripId(isPreviewed ? null : trip.tripId)
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                              isPreviewed
                                ? "bg-indigo-600 text-white"
                                : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            <Eye className="h-3 w-3" />
                            <span>{isPreviewed ? "Ditampilkan" : "Lihat di Peta"}</span>
                          </button>
                        )}
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {formatEth(trip.fare)} ETH
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                        <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          <MapPin className="h-3 w-3 text-emerald-600" />
                          JEMPUT
                        </span>
                        <span className="font-medium text-slate-800">
                          {overlay?.pickup.label ?? parseLocation(trip.pickupLocation).label}
                        </span>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                        <span className="block text-[11px] font-medium text-slate-400">
                          TUJUAN
                        </span>
                        <span className="font-medium text-slate-800">
                          {overlay?.destination.label ??
                            parseLocation(trip.destination).label}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 text-xs text-slate-500">
                      Pengemudi:{" "}
                      <span className="font-mono font-medium text-slate-700">
                        {trip.driver === ZERO_ADDRESS
                          ? "Menunggu diambil..."
                          : shortenAddress(trip.driver)}
                      </span>
                    </div>

                    {trip.status !== TripStatus.Cancelled && (
                      <div className="mt-3 grid grid-cols-4 gap-1.5">
                        {["Dipesan", "Diterima", "Berjalan", "Selesai"].map(
                          (stepLabel, idx) => {
                            const active = meta.step >= idx + 1;
                            return (
                              <div key={stepLabel} className="text-center">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    active ? "bg-emerald-500" : "bg-slate-200"
                                  }`}
                                />
                                <span
                                  className={`mt-1 block text-[10px] font-medium ${
                                    active ? "text-emerald-700" : "text-slate-400"
                                  }`}
                                >
                                  {stepLabel}
                                </span>
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {(trip.status === TripStatus.Created ||
                        trip.status === TripStatus.Accepted) && (
                        <button
                          onClick={() => onCancelTrip(trip.tripId)}
                          disabled={pendingTx !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Batalkan & Refund 100%</span>
                        </button>
                      )}

                      {trip.status === TripStatus.InProgress && (
                        <button
                          onClick={() => onCompleteTrip(trip.tripId)}
                          disabled={pendingTx !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Tiba di Tujuan & Cairkan Dana</span>
                        </button>
                      )}

                      {trip.status === TripStatus.Completed && !trip.isRated && (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
                          <div className="flex items-center gap-1">
                            <span className="mr-1 text-xs font-semibold text-amber-900">
                              Beri Rating Driver:
                            </span>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() =>
                                  setSelectedRatings((prev) => ({ ...prev, [tripKey]: star }))
                                }
                                className="p-0.5 transition hover:scale-110"
                              >
                                <Star
                                  className={`h-4 w-4 ${
                                    star <= currentStar
                                      ? "fill-amber-400 text-amber-500"
                                      : "text-slate-300"
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          <button
                            onClick={() => onRateDriver(trip.tripId, currentStar)}
                            disabled={pendingTx !== null}
                            className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                          >
                            Kirim Rating ({currentStar}★)
                          </button>
                        </div>
                      )}

                      {trip.status === TripStatus.Completed && trip.isRated && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                          <Star className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />
                          Rating On-Chain Tersimpan
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}