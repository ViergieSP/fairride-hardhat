import { useEffect, useState } from "react";
import {
  MapPin,
  Navigation,
  Crosshair,
  LocateFixed,
  X,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import type { Coordinates, GeocodingSuggestion } from "../types/fairride";
import { LANDMARK_PRESETS, searchPlaces } from "../utils/map";

interface LocationSearchInputProps {
  label: string;
  placeholder: string;
  variant: "pickup" | "destination";
  value: string;
  coords: Coordinates | null;
  isPickingOnMap: boolean;
  onChangeText: (text: string) => void;
  onSelectSuggestion: (suggestion: GeocodingSuggestion) => void;
  onToggleMapPick: () => void;
  onRequestGps?: () => void;
  isLocating?: boolean;
}

export function LocationSearchInput({
  label,
  placeholder,
  variant,
  value,
  coords,
  isPickingOnMap,
  onChangeText,
  onSelectSuggestion,
  onToggleMapPick,
  onRequestGps,
  isLocating = false,
}: LocationSearchInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodingSuggestion[]>(LANDMARK_PRESETS);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions(LANDMARK_PRESETS);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchPlaces(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(res);
        }
      } catch {
        // Abaikan jika request dibatalkan
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, isOpen]);

  const isPickup = variant === "pickup";

  return (
    <div className="relative">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          {isPickup ? (
            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Navigation className="h-3.5 w-3.5 text-indigo-600" />
          )}
          <span>{label}</span>
        </label>

        {coords && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            Pin Peta Aktif
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            type="text"
            required
            value={value}
            onFocus={() => setIsOpen(true)}
            onBlur={() => setTimeout(() => setIsOpen(false), 150)}
            onChange={(e) => {
              onChangeText(e.target.value);
              setIsOpen(true);
            }}
            placeholder={placeholder}
            className="w-full rounded-xl border border-slate-300 py-2.5 pr-8 pl-3.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
          />

          {value && (
            <button
              type="button"
              onClick={() => onChangeText("")}
              title="Hapus"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMapPick}
          title="Klik langsung di peta"
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition ${
            isPickingOnMap
              ? isPickup
                ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                : "border-indigo-600 bg-indigo-600 text-white shadow-sm"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Peta</span>
        </button>

        {onRequestGps && (
          <button
            type="button"
            onClick={onRequestGps}
            disabled={isLocating}
            title="Gunakan Lokasi GPS Saya"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {isLocating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
            ) : (
              <LocateFixed className="h-3.5 w-3.5 text-sky-600" />
            )}
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute right-0 left-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
            <span>
              {value.trim().length < 2 ? "Lokasi Populer" : "Hasil Pencarian Peta"}
            </span>
            {isSearching && <Loader2 className="h-3 w-3 animate-spin text-emerald-600" />}
          </div>

          {suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-500">
              {isSearching
                ? "Mencari lokasi..."
                : "Tidak ditemukan. Anda tetap bisa mengetik alamat manual atau klik peta."}
            </div>
          ) : (
            suggestions.map((item) => (
              <button
                key={`${item.label}-${item.coords.lat}-${item.coords.lng}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelectSuggestion(item);
                  setIsOpen(false);
                }}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-100"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-800">
                    {item.label}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{item.sublabel}</div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}