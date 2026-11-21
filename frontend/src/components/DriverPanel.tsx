import { Star, Award, Wallet, Play, Handshake, ShieldAlert } from "lucide-react";
import { TripStatus, type DriverReputation, type TripItem } from "../types/fairride";
import { formatEth, getStatusMeta, shortenAddress } from "../utils/web3";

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
  const openOrders = trips.filter((t) => t.status === TripStatus.Created);
  const myDriverTrips = trips.filter(
    (t) => account && t.driver.toLowerCase() === account.toLowerCase()
  );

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

                return (
                  <div
                    key={trip.tripId.toString()}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-700">
                        Order #{trip.tripId.toString()}
                      </span>
                      <span className="font-mono text-sm font-bold text-emerald-700">
                        +{formatEth(trip.fare)} ETH
                      </span>
                    </div>

                    <div className="mt-2 text-sm font-medium text-slate-900">
                      {trip.pickupLocation} <span className="text-slate-400">→</span>{" "}
                      {trip.destination}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Penumpang: <span className="font-mono">{shortenAddress(trip.passenger)}</span>
                    </div>

                    <div className="mt-3">
                      {isSelfOrder ? (
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>Order Anda sendiri (gunakan akun/komputer lain untuk ambil)</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => onAcceptTrip(trip.tripId)}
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
                return (
                  <div
                    key={trip.tripId.toString()}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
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
                      {trip.pickupLocation} → {trip.destination}
                    </div>

                    {trip.status === TripStatus.Accepted && (
                      <button
                        onClick={() => onStartTrip(trip.tripId)}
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