import { useState, type FormEvent } from "react";
import {
  MapPin,
  Navigation,
  Coins,
  ShieldCheck,
  Star,
  XCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { TripStatus, type TripItem } from "../types/fairride";
import { formatEth, getStatusMeta, shortenAddress, ZERO_ADDRESS } from "../utils/web3";

interface PassengerPanelProps {
  account: string | null;
  trips: TripItem[];
  pendingTx: string | null;
  onRequestTrip: (pickup: string, destination: string, fareEth: string) => Promise<void>;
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
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [fareEth, setFareEth] = useState("0.05");
  const [selectedRatings, setSelectedRatings] = useState<Record<string, number>>({});

  const myTrips = trips.filter(
    (t) => account && t.passenger.toLowerCase() === account.toLowerCase()
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pickup.trim() || !destination.trim() || Number(fareEth) <= 0) return;
    await onRequestTrip(pickup.trim(), destination.trim(), fareEth);
    setPickup("");
    setDestination("");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Pesan Perjalanan Baru</h2>
          <p className="mt-1 text-xs text-slate-500">
            Dana dikunci di Smart Contract Escrow sampai Anda mengonfirmasi tiba di tujuan.
          </p>
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                Lokasi Jemput
              </label>
              <input
                type="text"
                required
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                placeholder="Contoh: Stasiun Gambir"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Navigation className="h-3.5 w-3.5 text-indigo-600" />
                Tujuan
              </label>
              <input
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Contoh: Bandara Soekarno-Hatta"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                Tarif Perjalanan (ETH)
              </label>
              <input
                type="number"
                step="0.001"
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
                  <span>{account ? "Pesan & Kunci Escrow" : "Hubungkan Wallet Terlebih Dahulu"}</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
      <div className="lg:col-span-7">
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

                return (
                  <div
                    key={tripKey}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-slate-300"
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
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {formatEth(trip.fare)} ETH
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                        <span className="block text-[11px] font-medium text-slate-400">JEMPUT</span>
                        <span className="font-medium text-slate-800">{trip.pickupLocation}</span>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                        <span className="block text-[11px] font-medium text-slate-400">TUJUAN</span>
                        <span className="font-medium text-slate-800">{trip.destination}</span>
                      </div>
                    </div>

                    <div className="mt-2.5 text-xs text-slate-500">
                      Pengemudi:{" "}
                      <span className="font-mono font-medium text-slate-700">
                        {trip.driver === ZERO_ADDRESS ? "Menunggu diambil..." : shortenAddress(trip.driver)}
                      </span>
                    </div>
                    {trip.status !== TripStatus.Cancelled && (
                      <div className="mt-3 grid grid-cols-4 gap-1.5">
                        {["Dipesan", "Diterima", "Berjalan", "Selesai"].map((stepLabel, idx) => {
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
                        })}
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