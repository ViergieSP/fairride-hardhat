import { useEffect, useMemo, useRef, useState } from "react";
import type { Coordinates, MapTripOverlay, TripItem } from "../types/fairride";
import { geocodeTextCached, parseLocation } from "../utils/map";
import { formatEth, shortenAddress, ZERO_ADDRESS } from "../utils/web3";

export function useResolvedTrips(trips: TripItem[]): MapTripOverlay[] {
  const [resolvedCache, setResolvedCache] = useState<Record<string, Coordinates>>({});
  const attemptedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const missingLabels = new Set<string>();

    for (const trip of trips) {
      const p = parseLocation(trip.pickupLocation);
      const d = parseLocation(trip.destination);
      if (!p.coords && p.label && !attemptedRef.current.has(p.label.toLowerCase())) {
        missingLabels.add(p.label);
      }
      if (!d.coords && d.label && !attemptedRef.current.has(d.label.toLowerCase())) {
        missingLabels.add(d.label);
      }
    }

    if (missingLabels.size === 0) return;

    const resolveAll = async () => {
      for (const label of missingLabels) {
        const key = label.toLowerCase();
        attemptedRef.current.add(key);
        const coords = await geocodeTextCached(label);
        if (!cancelled && coords) {
          setResolvedCache((prev) => ({ ...prev, [key]: coords }));
        }
      }
    };

    resolveAll();
    return () => {
      cancelled = true;
    };
  }, [trips]);

  return useMemo(() => {
    return trips.map((trip) => {
      const p = parseLocation(trip.pickupLocation);
      const d = parseLocation(trip.destination);

      const pickupCoords = p.coords ?? resolvedCache[p.label.toLowerCase()] ?? null;
      const destCoords = d.coords ?? resolvedCache[d.label.toLowerCase()] ?? null;

      return {
        tripId: trip.tripId,
        pickup: { label: p.label, coords: pickupCoords },
        destination: { label: d.label, coords: destCoords },
        status: trip.status,
        fareEth: formatEth(trip.fare),
        passengerShort: shortenAddress(trip.passenger),
        driverShort:
          trip.driver === ZERO_ADDRESS ? "Menunggu driver" : shortenAddress(trip.driver),
      };
    });
  }, [trips, resolvedCache]);
}