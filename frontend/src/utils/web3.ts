import { ethers } from "ethers";
import { TripStatus } from "../types/fairride";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export function shortenAddress(addr?: string | null): string {
  if (!addr || addr === ZERO_ADDRESS) return "Belum ada";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function formatEth(wei: bigint, decimals = 4): string {
  const formatted = ethers.formatEther(wei);
  const num = Number(formatted);
  if (Number.isNaN(num)) return formatted;
  return num.toFixed(decimals).replace(/\.?0+$/, "") || "0";
}

export function getStatusMeta(status: TripStatus) {
  switch (status) {
    case TripStatus.Created:
      return {
        label: "Menunggu Pengemudi",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        step: 1,
      };
    case TripStatus.Accepted:
      return {
        label: "Pengemudi Menuju Lokasi",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
        step: 2,
      };
    case TripStatus.InProgress:
      return {
        label: "Sedang Berjalan",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
        step: 3,
      };
    case TripStatus.Completed:
      return {
        label: "Selesai & Dana Cair",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        step: 4,
      };
    case TripStatus.Cancelled:
      return {
        label: "Dibatalkan (Refund)",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        step: 0,
      };
  }
}

export function parseWeb3Error(err: unknown): string {
  if (!err) return "Terjadi kesalahan yang tidak diketahui.";
  const e = err as {
    reason?: string;
    shortMessage?: string;
    message?: string;
    info?: { error?: { message?: string } };
  };

  if (e.reason) return e.reason;
  if (e.info?.error?.message) return e.info.error.message;
  if (e.shortMessage) {
    if (e.shortMessage.includes("user rejected")) {
      return "Transaksi dibatalkan oleh pengguna di MetaMask.";
    }
    return e.shortMessage;
  }
  return e.message || "Gagal memproses transaksi blockchain.";
}

export async function addOrSwitchNetwork(rpcUrl: string, chainId: number, chainName: string) {
  if (!window.ethereum) throw new Error("MetaMask belum terpasang di browser ini.");

  const hexChainId = `0x${chainId.toString(16)}`;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hexChainId }],
    });
  } catch (switchError: unknown) {
    const err = switchError as { code?: number };
    if (err.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hexChainId,
            chainName,
            rpcUrls: [rpcUrl],
            nativeCurrency: {
              name: "Ethereum",
              symbol: "ETH",
              decimals: 18,
            },
          },
        ],
      });
    } else {
      throw switchError;
    }
  }
}