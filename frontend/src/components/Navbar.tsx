import { useState } from "react";
import { CarFront, Wallet, Settings2, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { formatEth, shortenAddress } from "../utils/web3";

interface NavbarProps {
  account: string | null;
  balance: bigint;
  chainId: number | null;
  expectedChainId: number;
  rpcInput: string;
  setRpcInput: (val: string) => void;
  contractAddressInput: string;
  setContractAddressInput: (val: string) => void;
  onConnect: () => void;
  onSwitchNetwork: () => void;
  onRefresh: () => void;
  isSyncing: boolean;
}

export function Navbar({
  account,
  balance,
  chainId,
  expectedChainId,
  rpcInput,
  setRpcInput,
  contractAddressInput,
  setContractAddressInput,
  onConnect,
  onSwitchNetwork,
  onRefresh,
  isSyncing,
}: NavbarProps) {
  const [showSettings, setShowSettings] = useState(false);
  const isWrongNetwork = account !== null && chainId !== null && chainId !== expectedChainId;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-600/20">
            <CarFront className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">FairRide P2P</h1>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                0% Komisi
              </span>
            </div>
            <p className="text-xs text-slate-500">Escrow Terdesentralisasi Multi-Komputer</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {account && (
            <button
              onClick={onRefresh}
              title="Refresh Data Blockchain"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin text-emerald-600" : ""}`} />
              <span className="hidden sm:inline">Sinkron</span>
            </button>
          )}
          <button
            onClick={() => setShowSettings((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Koneksi Host</span>
          </button>

          {isWrongNetwork && (
            <button
              onClick={onSwitchNetwork}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Switch ke Chain {expectedChainId}</span>
            </button>
          )}

          {account ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5">
              <div className="text-right">
                <div className="text-xs font-bold tabular-nums text-slate-900">
                  {formatEth(balance)} ETH
                </div>
                <div className="flex items-center justify-end gap-1 text-[11px] text-slate-500">
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                  <span className="font-mono">{shortenAddress(account)}</span>
                </div>
              </div>
            </div>
          ) : (
            <button
              onClick={onConnect}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Wallet className="h-4 w-4" />
              <span>Hubungkan Wallet</span>
            </button>
          )}
        </div>
      </div>

      {showSettings && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-4 sm:px-6">
          <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                RPC URL Host (Untuk Tambah Jaringan MetaMask / Read-Only)
              </label>
              <input
                type="text"
                value={rpcInput}
                onChange={(e) => setRpcInput(e.target.value)}
                placeholder="http://192.168.1.25:8545"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contract Address (Otomatis dari Deployment)
              </label>
              <input
                type="text"
                value={contractAddressInput}
                onChange={(e) => setContractAddressInput(e.target.value)}
                placeholder="0x..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                onClick={onSwitchNetwork}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Terapkan & Tambah Jaringan ke MetaMask
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}