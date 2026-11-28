import { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { User, Car, Globe, Sparkles, CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import contractMeta from "./contracts/FairRidePlatform.json";
import {
  type DriverReputation,
  type ToastMessage,
  type TripItem,
  TripStatus,
} from "./types/fairride";
import { addOrSwitchNetwork, parseWeb3Error } from "./utils/web3";
import { Navbar } from "./components/Navbar";
import { PassengerPanel } from "./components/PassengerPanel";
import { DriverPanel } from "./components/DriverPanel";
import { ExplorerPanel } from "./components/ExplorerPanel";

type ActiveTab = "passenger" | "driver" | "explorer";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("passenger");
  const [account, setAccount] = useState<string | null>(null);
  const [balance, setBalance] = useState<bigint>(0n);
  const [chainId, setChainId] = useState<number | null>(null);

  const [rpcInput, setRpcInput] = useState<string>(
    import.meta.env.VITE_RPC_URL || `${window.location.origin}/rpc`
  );
  const [contractAddress, setContractAddress] = useState<string>(contractMeta.address || "");

  const [policy, setPolicy] = useState<string>(
    "Sistem Cerdas P2P: 0% Komisi Platform, 100% Hak Milik Pengemudi, Escrow Otomatis Terdesentralisasi!"
  );
  const [platformOwner, setPlatformOwner] = useState<string>("");
  const [contractBalance, setContractBalance] = useState<bigint>(0n);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [myReputation, setMyReputation] = useState<DriverReputation | null>(null);

  const [pendingTx, setPendingTx] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage["type"], title: string, detail?: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const getReadProvider = useCallback(async (): Promise<ethers.Provider | null> => {
    if (window.ethereum) {
      return new ethers.BrowserProvider(window.ethereum);
    }
    if (rpcInput) {
      return new ethers.JsonRpcProvider(rpcInput);
    }
    return null;
  }, [rpcInput]);

  const getWriteContract = useCallback(async () => {
    if (!window.ethereum) throw new Error("Silakan pasang MetaMask terlebih dahulu.");
    if (!ethers.isAddress(contractAddress)) {
      throw new Error("Alamat kontrak belum valid. Pastikan deploy.ts sudah dijalankan.");
    }
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    return new ethers.Contract(contractAddress, contractMeta.abi, signer);
  }, [contractAddress]);
  const syncBlockchainData = useCallback(async () => {
    if (!ethers.isAddress(contractAddress) || contractMeta.abi.length === 0) return;
    setIsSyncing(true);
    try {
      const provider = await getReadProvider();
      if (!provider) return;

      const net = await provider.getNetwork();
      setChainId(Number(net.chainId));

      if (account) {
        setBalance(await provider.getBalance(account));
      }

      const contract = new ethers.Contract(contractAddress, contractMeta.abi, provider);

      const [policyText, ownerAddr, escBalance, counter] = await Promise.all([
        contract.getPlatformPolicy(),
        contract.platformOwner(),
        provider.getBalance(contractAddress),
        contract.tripCounter(),
      ]);

      setPolicy(policyText);
      setPlatformOwner(ownerAddr);
      setContractBalance(escBalance);

      const total = Number(counter);
      if (total > 0) {
        const ids = Array.from({ length: total }, (_, idx) => BigInt(total - idx));
        const rows = await Promise.all(
          ids.map(async (id) => {
            const [t, rated] = await Promise.all([contract.trips(id), contract.isTripRated(id)]);
            return {
              tripId: t.tripId,
              passenger: t.passenger,
              driver: t.driver,
              fare: t.fare,
              pickupLocation: t.pickupLocation,
              destination: t.destination,
              status: Number(t.status) as TripStatus,
              isRated: Boolean(rated),
            } satisfies TripItem;
          })
        );
        setTrips(rows);
      } else {
        setTrips([]);
      }

      if (account) {
        const rep = await contract.getDriverReputation(account);
        setMyReputation({
          averageRating: rep.averageRating,
          completedTrips: rep.completedTrips,
          totalEarnings: rep.totalEarnings,
          totalReviews: rep.totalReviews,
        });
      }
    } catch {
      // Abaikan sementara jika provider belum mengarah ke jaringan kontrak yang benar
    } finally {
      setIsSyncing(false);
    }
  }, [account, contractAddress, getReadProvider]);

  const handleConnect = async () => {
    try {
      if (!window.ethereum) {
        pushToast("error", "MetaMask Tidak Ditemukan", "Pasang ekstensi MetaMask di browser Anda.");
        return;
      }
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = (await provider.send("eth_requestAccounts", [])) as string[];
      if (accounts[0]) {
        setAccount(accounts[0]);
        pushToast("success", "Wallet Terhubung", accounts[0]);
      }
    } catch (err) {
      pushToast("error", "Gagal Menghubungkan Wallet", parseWeb3Error(err));
    }
  };

  const handleSwitchNetwork = async () => {
    try {
      await addOrSwitchNetwork(
        rpcInput,
        contractMeta.chainId || 31337,
        `FairRide (${contractMeta.network || "Remote Node"})`
      );
      pushToast("success", "Jaringan Diterapkan", `Aktif di Chain ID ${contractMeta.chainId}`);
      await syncBlockchainData();
    } catch (err) {
      pushToast("error", "Gagal Berpindah Jaringan", parseWeb3Error(err));
    }
  };
  useEffect(() => {
    if (!window.ethereum) return;
    const provider = new ethers.BrowserProvider(window.ethereum);
    provider.send("eth_accounts", []).then((accs: string[]) => {
      if (accs[0]) setAccount(accs[0]);
    });

    const onAccountsChanged = (accs: unknown) => {
      const list = accs as string[];
      setAccount(list[0] || null);
    };
    const onChainChanged = () => {
      syncBlockchainData();
    };

    window.ethereum.on?.("accountsChanged", onAccountsChanged);
    window.ethereum.on?.("chainChanged", onChainChanged);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", onAccountsChanged);
      window.ethereum?.removeListener?.("chainChanged", onChainChanged);
    };
  }, [syncBlockchainData]);

  useEffect(() => {
    syncBlockchainData();
    const interval = setInterval(syncBlockchainData, 4000);
    return () => clearInterval(interval);
  }, [syncBlockchainData]);

  const runTransaction = async (
    actionKey: string,
    successTitle: string,
    fn: (contract: ethers.Contract) => Promise<ethers.TransactionResponse>
  ): Promise<boolean> => {
    setPendingTx(actionKey);
    try {
      const contract = await getWriteContract();
      const tx = await fn(contract);
      pushToast("info", "Menunggu Konfirmasi Blok...", `Hash: ${tx.hash.slice(0, 14)}...`);
      await tx.wait();
      pushToast("success", successTitle);
      await syncBlockchainData();
      return true;
    } catch (err) {
      pushToast("error", "Transaksi Ditolak / Gagal", parseWeb3Error(err));
      return false;
    } finally {
      setPendingTx(null);
    }
  };

  const handleRequestTrip = async (
    pickup: string,
    destination: string,
    fareEth: string
  ): Promise<boolean> => {
    return runTransaction("request", "Order Dibuat & Dana Escrow Terkunci!", (c) =>
      c.requestTrip(pickup, destination, { value: ethers.parseEther(fareEth) })
    );
  };

  const handleAcceptTrip = async (tripId: bigint) => {
    await runTransaction(`accept-${tripId}`, `Order #${tripId} Berhasil Diambil!`, (c) =>
      c.acceptTrip(tripId)
    );
  };

  const handleStartTrip = async (tripId: bigint) => {
    await runTransaction(`start-${tripId}`, `Perjalanan #${tripId} Dimulai!`, (c) =>
      c.startTrip(tripId)
    );
  };

  const handleCompleteTrip = async (tripId: bigint) => {
    await runTransaction(
      `complete-${tripId}`,
      `Order #${tripId} Selesai! 100% Dana Diterima Pengemudi.`,
      (c) => c.completeTrip(tripId)
    );
  };

  const handleCancelTrip = async (tripId: bigint) => {
    await runTransaction(
      `cancel-${tripId}`,
      `Order #${tripId} Dibatalkan & Dana 100% Dikembalikan.`,
      (c) => c.cancelTrip(tripId)
    );
  };

  const handleRateDriver = async (tripId: bigint, rating: number) => {
    await runTransaction(`rate-${tripId}`, `Rating ${rating}★ Tersimpan On-Chain!`, (c) =>
      c.rateDriver(tripId, rating)
    );
  };

  const handleWithdrawFees = async () => {
    await runTransaction("withdraw", "Penarikan Saldo Berhasil!", (c) =>
      c.withdrawPlatformFees()
    );
  };

  const handleLookupDriver = async (addr: string): Promise<DriverReputation | null> => {
    try {
      if (!ethers.isAddress(addr)) throw new Error("Format alamat Ethereum tidak valid.");
      const provider = await getReadProvider();
      if (!provider) throw new Error("Provider belum siap.");
      const contract = new ethers.Contract(contractAddress, contractMeta.abi, provider);
      const rep = await contract.getDriverReputation(addr);
      return {
        averageRating: rep.averageRating,
        completedTrips: rep.completedTrips,
        totalEarnings: rep.totalEarnings,
        totalReviews: rep.totalReviews,
      };
    } catch (err) {
      pushToast("error", "Gagal Cek Reputasi", parseWeb3Error(err));
      return null;
    }
  };
  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Navbar
        account={account}
        balance={balance}
        chainId={chainId}
        expectedChainId={contractMeta.chainId || 31337}
        rpcInput={rpcInput}
        setRpcInput={setRpcInput}
        contractAddressInput={contractAddress}
        setContractAddressInput={setContractAddress}
        onConnect={handleConnect}
        onSwitchNetwork={handleSwitchNetwork}
        onRefresh={syncBlockchainData}
        isSyncing={isSyncing}
      />

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 p-5 text-white shadow-md">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <div className="text-xs font-semibold tracking-wide text-emerald-300 uppercase">
                Smart Contract Policy
              </div>
              <p className="mt-0.5 text-sm font-medium text-slate-100">{policy}</p>
            </div>
          </div>

          {!ethers.isAddress(contractAddress) && (
            <span className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 ring-1 ring-rose-400/40">
              Kontrak belum terdeteksi — jalankan deploy.ts terlebih dahulu
            </span>
          )}
        </div>

        <div className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:inline-flex">
          <button
            onClick={() => setActiveTab("passenger")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "passenger"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <User className="h-4 w-4" />
            <span>Mode Penumpang</span>
          </button>

          <button
            onClick={() => setActiveTab("driver")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "driver"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Car className="h-4 w-4" />
            <span>Mode Pengemudi</span>
          </button>

          <button
            onClick={() => setActiveTab("explorer")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "explorer"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>Eksplorasi & Reputasi</span>
          </button>
        </div>

        {activeTab === "passenger" && (
          <PassengerPanel
            account={account}
            trips={trips}
            pendingTx={pendingTx}
            onRequestTrip={handleRequestTrip}
            onCancelTrip={handleCancelTrip}
            onCompleteTrip={handleCompleteTrip}
            onRateDriver={handleRateDriver}
          />
        )}

        {activeTab === "driver" && (
          <DriverPanel
            account={account}
            trips={trips}
            myReputation={myReputation}
            pendingTx={pendingTx}
            onAcceptTrip={handleAcceptTrip}
            onStartTrip={handleStartTrip}
          />
        )}

        {activeTab === "explorer" && (
          <ExplorerPanel
            account={account}
            platformOwner={platformOwner}
            contractBalance={contractBalance}
            trips={trips}
            onLookupDriver={handleLookupDriver}
            onWithdrawFees={handleWithdrawFees}
            pendingTx={pendingTx}
          />
        )}
      </main>

      <div className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 shadow-lg backdrop-blur-md ${
              toast.type === "success"
                ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                : toast.type === "error"
                  ? "border-rose-200 bg-rose-50/95 text-rose-900"
                  : "border-sky-200 bg-sky-50/95 text-sky-900"
            }`}
          >
            {toast.type === "success" && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
            {toast.type === "error" && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}
            {toast.type === "info" && <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />}

            <div className="flex-1 text-xs">
              <div className="font-bold">{toast.title}</div>
              {toast.detail && <div className="mt-0.5 break-all opacity-80">{toast.detail}</div>}
            </div>

            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="opacity-60 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}