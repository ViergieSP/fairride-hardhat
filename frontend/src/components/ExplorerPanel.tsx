import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Search, Star, Shield, Lock, MapPin, Route, Clock } from "lucide-react";
import {
  TripStatus,
  type DriverReputation,
  type RouteSummary,
  type TripItem,
} from "../types/fairride";
import { useResolvedTrips } from "../hooks/useResolvedTrips";
import { fetchDrivingRoute, parseLocation } from "../utils/map";
import { formatEth, getStatusMeta, shortenAddress, ZERO_ADDRESS } from "../utils/web3";
import { RideMap } from "./RideMap";

interface ExplorerPanelProps {
  account: string | null;
  platformOwner: string;
  contractBalance: bigint;
  trips: TripItem[];
  onLookupDriver: (addr: string) => Promise<DriverReputation | null>;
  onWithdrawFees: () => Promise<void>;
  pendingTx: string | null;
}

export function ExplorerPanel({
  account,
  platformOwner,
  contractBalance,
  trips,
  onLookupDriver,
  onWithdrawFees,
  pendingTx,
}: ExplorerPanelProps) {
  const [filter, setFilter] = useState<"ALL" | TripStatus>("ALL");
  const [searchAddr, setSearchAddr] = useState("");
  const [lookupResult, setLookupResult] = useState<{
    address: string;
    data: DriverReputation;
  } | null>(null);

  const [selectedTripId, setSelectedTripId] = useState<bigint | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteSummary | null>(null);

  const filteredTrips = useMemo(
    () => (filter === "ALL" ? trips : trips.filter((t) => t.status === filter)),
    [filter, trips]
  );

  const resolvedTrips = useResolvedTrips(filteredTrips);

  const selectedOverlay = useMemo(
    () => resolvedTrips.find((t) => t.tripId === selectedTripId) ?? null,
    [resolvedTrips, selectedTripId]
  );

  const selectedPickupCoords = selectedOverlay?.pickup.coords ?? null;
  const selectedDestCoords = selectedOverlay?.destination.coords ?? null;

  useEffect(() => {
    if (!selectedPickupCoords || !selectedDestCoords) {
      setSelectedRoute(null);
      return;
    }

    const controller = new AbortController();
    fetchDrivingRoute(selectedPickupCoords, selectedDestCoords, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSelectedRoute(res);
        }
      })
      .catch(() => {
        // Dibatalkan saat memilih order lain
      });

    return () => controller.abort();
  }, [selectedPickupCoords, selectedDestCoords]);

  const isOwner =
    account !== null &&
    platformOwner !== "" &&
    account.toLowerCase() === platformOwner.toLowerCase();

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchAddr.trim()) return;
    const data = await onLookupDriver(searchAddr.trim());
    if (data) {
      setLookupResult({ address: searchAddr.trim(), data });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900">
            Cek Reputasi On-Chain Pengemudi
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Masukkan alamat wallet pengemudi untuk melihat riwayat bintang dan perjalanan secara transparan.
          </p>
          <form onSubmit={handleSearch} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={searchAddr}
              onChange={(e) => setSearchAddr(e.target.value)}
              placeholder="0xAlamatWalletDriver..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-xs focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Cek Reputasi</span>
            </button>
          </form>

          {lookupResult && (
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-slate-500">Rata-Rata</div>
                <div className="mt-0.5 flex items-center gap-1 text-base font-bold text-slate-900">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                  <span>{(Number(lookupResult.data.averageRating) / 100).toFixed(2)}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Ulasan</div>
                <div className="mt-0.5 text-base font-bold text-slate-900">
                  {lookupResult.data.totalReviews.toString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Trip Selesai</div>
                <div className="mt-0.5 text-base font-bold text-slate-900">
                  {lookupResult.data.completedTrips.toString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Total Hasil</div>
                <div className="mt-0.5 font-mono text-base font-bold text-emerald-700">
                  {formatEth(lookupResult.data.totalEarnings)} ETH
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">Status Kontrak Escrow</h2>
          </div>
          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Dana Terkunci di Escrow</span>
              <span className="font-mono font-bold text-slate-900">
                {formatEth(contractBalance)} ETH
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-slate-500">Platform Owner</span>
              <span className="font-mono font-medium text-slate-800">
                {shortenAddress(platformOwner)}
              </span>
            </div>
          </div>

          <div className="mt-4">
            {isOwner ? (
              <button
                onClick={onWithdrawFees}
                disabled={pendingTx !== null || contractBalance === 0n}
                className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:bg-slate-300"
              >
                Tarik Saldo Tersedia (Owner Only)
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-[11px] text-slate-500">
                <Lock className="h-3.5 w-3.5" />
                <span>
                  Model FairRide menerapkan 0% komisi; seluruh tarif langsung cair ke pengemudi.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Peta Sebaran Perjalanan On-Chain
            </h2>
            <p className="text-xs text-slate-500">
              Klik pin perjalanan atau baris pada tabel ledger untuk menyorot rute perjalanan.
            </p>
          </div>
          {selectedOverlay && (
            <button
              type="button"
              onClick={() => setSelectedTripId(null)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Tampilkan Semua Pin
            </button>
          )}
        </div>

        <RideMap
          heightClass="h-[320px]"
          trips={resolvedTrips}
          selectedTripId={selectedTripId}
          onSelectTrip={(id) =>
            setSelectedTripId((prev) => (prev === id ? null : id))
          }
          selectedTripRoute={selectedRoute ? selectedRoute.coordinates : null}
          selectedTripIsRoad={Boolean(selectedRoute?.isRoadRoute)}
        />

        {selectedOverlay && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-white">
                #{selectedOverlay.tripId.toString()}
              </span>
              <span>
                {selectedOverlay.pickup.label} → {selectedOverlay.destination.label}
              </span>
            </div>
            {selectedRoute && (
              <div className="flex items-center gap-3 text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Route className="h-3.5 w-3.5 text-indigo-600" />
                  {selectedRoute.distanceKm.toFixed(1)} km
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" />
                  ~{selectedRoute.durationMin} mnt
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Ledger Transparan Semua Perjalanan ({filteredTrips.length})
          </h2>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", "Semua"],
                [TripStatus.Created, "Tersedia"],
                [TripStatus.InProgress, "Berjalan"],
                [TripStatus.Completed, "Selesai"],
                [TripStatus.Cancelled, "Dibatalkan"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={String(val)}
                onClick={() => setFilter(val)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filter === val
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-3 pr-4 font-semibold">ID</th>
                <th className="py-3 pr-4 font-semibold">Rute</th>
                <th className="py-3 pr-4 font-semibold">Penumpang</th>
                <th className="py-3 pr-4 font-semibold">Pengemudi</th>
                <th className="py-3 pr-4 font-semibold">Tarif</th>
                <th className="py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTrips.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Tidak ada data perjalanan.
                  </td>
                </tr>
              ) : (
                filteredTrips.map((trip) => {
                  const meta = getStatusMeta(trip.status);
                  const overlay = resolvedTrips.find((r) => r.tripId === trip.tripId);
                  const pickupText =
                    overlay?.pickup.label ?? parseLocation(trip.pickupLocation).label;
                  const destText =
                    overlay?.destination.label ?? parseLocation(trip.destination).label;
                  const isSelected = selectedTripId === trip.tripId;
                  const hasCoords = Boolean(
                    overlay?.pickup.coords || overlay?.destination.coords
                  );

                  return (
                    <tr
                      key={trip.tripId.toString()}
                      onClick={() =>
                        setSelectedTripId((prev) =>
                          prev === trip.tripId ? null : trip.tripId
                        )
                      }
                      className={`cursor-pointer transition ${
                        isSelected ? "bg-indigo-50/70" : "hover:bg-slate-50/70"
                      }`}
                    >
                      <td className="py-3 pr-4 font-mono font-bold text-slate-800">
                        #{trip.tripId.toString()}
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-800">
                        <div className="flex items-center gap-1.5">
                          {hasCoords && (
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                          <span>
                            {pickupText} → {destText}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-slate-600">
                        {shortenAddress(trip.passenger)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-slate-600">
                        {trip.driver === ZERO_ADDRESS ? "-" : shortenAddress(trip.driver)}
                      </td>
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                        {formatEth(trip.fare)} ETH
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}