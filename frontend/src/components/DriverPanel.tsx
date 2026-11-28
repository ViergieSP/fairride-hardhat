import { useEffect, useMemo, useState } from "react";
import {
  Star,
  Award,
  Wallet,
  Play,
  Handshake,
  ShieldAlert,
  LocateFixed,
  MapPin,
  Route,
  Clock,
  Loader2,
} from "lucide-react";
import {
  TripStatus,
  type Coordinates,
  type DriverReputation,
  type RouteSummary,
  type TripItem,
} from "../types/fairride";
import { useResolvedTrips } from "../hooks/useResolvedTrips";
import {
  calculateHaversineKm,
  fetchDrivingRoute,
  parseLocation,
} from "../utils/map";
import { formatEth, getStatusMeta, shortenAddress } from "../utils/web3";
import { RideMap } from "./RideMap";

interface DriverPanelProps {
  account: string | null;
  trips: TripItem[];
  myReputation: DriverReputation | null;
  pendingTx: string | null;
  onAcceptTrip: (tripId: bigint) => Promise<void>;
  onStartTrip: (tripId: bigint) => Promise<void>;
}

export function DriverPanel({
  account,
  trips,
  myReputation,
  pendingTx,
  onAcceptTrip,
  onStartTrip,
}: DriverPanelProps) {
  const openOrders = useMemo(
    () => trips.filter((t) => t.status === TripStatus.Created),
    [trips]
  );

  const myDriverTrips = useMemo(
    () =>
      trips.filter(
        (t) => account && t.driver.toLowerCase() === account.toLowerCase()
      ),
    [trips, account]
  );

  const mapSourceTrips = useMemo(() => {
    const seen = new Set<string>();
    const combined: TripItem[] = [];
    for (const t of [...myDriverTrips, ...openOrders]) {
      const k = t.tripId.toString();
      if (!seen.has(k)) {
        seen.add(k);
        combined.push(t);
      }
    }
    return combined;
  }, [myDriverTrips, openOrders]);

  const resolvedMapTrips = useResolvedTrips(mapSourceTrips);

  const [selectedTripId, setSelectedTripId] = useState<bigint | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteSummary | null>(null);
  const [isRouting, setIsRouting] = useState(false);
  const [driverLocation, setDriverLocation] = useState<Coordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  useEffect(() => {
    if (resolvedMapTrips.length === 0) {
      setSelectedTripId(null);
      return;
    }

    const stillExists =
      selectedTripId !== null &&
      resolvedMapTrips.some((t) => t.tripId === selectedTripId);

    if (!stillExists) {
      const priority =
        resolvedMapTrips.find(
          (t) =>
            t.status === TripStatus.InProgress || t.status === TripStatus.Accepted
        ) ??
        resolvedMapTrips.find((t) => t.status === TripStatus.Created) ??
        resolvedMapTrips[0];
      setSelectedTripId(priority.tripId);
    }
  }, [resolvedMapTrips, selectedTripId]);

  const selectedOverlay = useMemo(
    () => resolvedMapTrips.find((t) => t.tripId === selectedTripId) ?? null,
    [resolvedMapTrips, selectedTripId]
  );

  const selectedPickupCoords = selectedOverlay?.pickup.coords ?? null;
  const selectedDestCoords = selectedOverlay?.destination.coords ?? null;

  useEffect(() => {
    if (!selectedPickupCoords || !selectedDestCoords) {
      setSelectedRoute(null);
      setIsRouting(false);
      return;
    }

    const controller = new AbortController();
    setIsRouting(true);

    fetchDrivingRoute(selectedPickupCoords, selectedDestCoords, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSelectedRoute(res);
        }
      })
      .catch(() => {
        // Dibatalkan saat ganti order
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsRouting(false);
        }
      });

    return () => controller.abort();
  }, [selectedPickupCoords, selectedDestCoords]);

  const handleLocateDriver = () => {
    if (!navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDriverLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const distanceToPickupKm =
    driverLocation && selectedOverlay?.pickup.coords
      ? calculateHaversineKm(driverLocation, selectedOverlay.pickup.coords)
      : null;

  const avgStars = myReputation
    ? (Number(myReputation.averageRating) / 100).toFixed(2)
    : "0.00";

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Rating Rata-Rata</span>
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{avgStars} / 5.00</div>
          <div className="mt-1 text-xs text-slate-500">
            Dari {myReputation ? myReputation.totalReviews.toString() : "0"} ulasan terverifikasi
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Trip Selesai</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {myReputation ? myReputation.completedTrips.toString() : "0"}
          </div>
          <div className="mt-1 text-xs text-slate-500">Tercatat permanen on-chain</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Pendapatan (100%)</span>
            <Wallet className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900">
            {myReputation ? formatEth(myReputation.totalEarnings) : "0"} ETH
          </div>
          <div className="mt-1 text-xs text-emerald-600">0% potongan komisi platform</div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm">
          <div className="text-xs font-semibold text-emerald-800">Status Akun Pengemudi</div>
          <div className="mt-2 font-mono text-sm font-bold text-emerald-950">
            {account ? shortenAddress(account) : "Belum Terhubung"}
          </div>
          <div className="mt-1 text-xs text-emerald-700">
            Siap menerima order dari komputer lain
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Peta Bursa Order & Navigasi Pengemudi
            </h2>
            <p className="text-xs text-slate-500">
              Klik pin order di peta atau kartu di bawah untuk melihat rute jemput dan tujuan.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLocateDriver}
            disabled={isLocating}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            {isLocating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5 text-sky-600" />
            )}
            <span>{driverLocation ? "Perbarui GPS Saya" : "Aktifkan GPS Saya"}</span>
          </button>
        </div>

        <RideMap
          heightClass="h-[340px]"
          userLocation={driverLocation}
          trips={resolvedMapTrips}
          selectedTripId={selectedTripId}
          onSelectTrip={(id) => setSelectedTripId(id)}
          selectedTripRoute={selectedRoute ? selectedRoute.coordinates : null}
          selectedTripIsRoad={Boolean(selectedRoute?.isRoadRoute)}
        />

        {selectedOverlay && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono font-bold text-white">
                #{selectedOverlay.tripId.toString()}
              </span>
              <span className="font-semibold text-slate-800">
                {selectedOverlay.pickup.label} → {selectedOverlay.destination.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 font-medium text-slate-700">
              {distanceToPickupKm !== null && (
                <span className="text-sky-700">
                  Jarak ke jemput: <strong>{distanceToPickupKm.toFixed(1)} km</strong>
                </span>
              )}
              {isRouting ? (
                <span className="inline-flex items-center gap-1 text-indigo-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Hitung rute...
                </span>
              ) : selectedRoute ? (
                <>
                  <span className="inline-flex items-center gap-1">
                    <Route className="h-3.5 w-3.5 text-indigo-600" />
                    {selectedRoute.distanceKm.toFixed(1)} km
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    ~{selectedRoute.durationMin} mnt
                  </span>
                </>
              ) : null}
              <span className="font-mono font-bold text-emerald-700">
                +{selectedOverlay.fareEth} ETH
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Bursa Order Tersedia ({openOrders.length})
            </h2>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
              Menunggu Driver
            </span>
          </div>

          {openOrders.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada order baru saat ini. Order dari komputer penumpang akan muncul otomatis di sini.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {openOrders.map((trip) => {
                const isSelfOrder =
                  account !== null && trip.passenger.toLowerCase() === account.toLowerCase();
                const overlay = resolvedMapTrips.find((r) => r.tripId === trip.tripId);
                const isSelected = selectedTripId === trip.tripId;
                const pickupText =
                  overlay?.pickup.label ?? parseLocation(trip.pickupLocation).label;
                const destText =
                  overlay?.destination.label ?? parseLocation(trip.destination).label;

                return (
                  <div
                    key={trip.tripId.toString()}
                    onClick={() => setSelectedTripId(trip.tripId)}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      isSelected
                        ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
                        : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700">
                          Order #{trip.tripId.toString()}
                        </span>
                        {(overlay?.pickup.coords || overlay?.destination.coords) && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <MapPin className="h-2.5 w-2.5" />
                            Peta
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-sm font-bold text-emerald-700">
                        +{formatEth(trip.fare)} ETH
                      </span>
                    </div>

                    <div className="mt-2 text-sm font-medium text-slate-900">
                      {pickupText} <span className="text-slate-400">→</span> {destText}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Penumpang: <span className="font-mono">{shortenAddress(trip.passenger)}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {isSelfOrder ? (
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Order Anda sendiri (gunakan akun/komputer lain untuk ambil)</span>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTripId(trip.tripId);
                            onAcceptTrip(trip.tripId);
                          }}
                          disabled={!account || pendingTx !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:bg-slate-300"
                        >
                          <Handshake className="h-3.5 w-3.5" />
                          <span>Ambil Order Ini</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Orderan Saya sebagai Pengemudi ({myDriverTrips.length})
          </h2>

          {!account ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Hubungkan MetaMask untuk melihat riwayat tugas pengemudi.
            </div>
          ) : myDriverTrips.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Anda belum mengambil order apa pun.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {myDriverTrips.map((trip) => {
                const meta = getStatusMeta(trip.status);
                const overlay = resolvedMapTrips.find((r) => r.tripId === trip.tripId);
                const isSelected = selectedTripId === trip.tripId;
                const pickupText =
                  overlay?.pickup.label ?? parseLocation(trip.pickupLocation).label;
                const destText =
                  overlay?.destination.label ?? parseLocation(trip.destination).label;

                return (
                  <div
                    key={trip.tripId.toString()}
                    onClick={() => setSelectedTripId(trip.tripId)}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      isSelected
                        ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
                        : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-800">
                          #{trip.tripId.toString()}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {formatEth(trip.fare)} ETH
                      </span>
                    </div>

                    <div className="mt-2 text-sm text-slate-800">
                      {pickupText} → {destText}
                    </div>

                    {trip.status === TripStatus.Accepted && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTripId(trip.tripId);
                          onStartTrip(trip.tripId);
                        }}
                        disabled={pendingTx !== null}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Penumpang Naik — Mulai Perjalanan</span>
                      </button>
                    )}

                    {trip.status === TripStatus.InProgress && (
                      <p className="mt-3 text-xs font-medium text-indigo-700">
                        Menunggu Penumpang menekan tombol selesai untuk pencairan dana escrow.
                      </p>
                    )}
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