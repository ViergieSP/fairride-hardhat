import type { Eip1193Provider } from "ethers";

export enum TripStatus {
  Created = 0,
  Accepted = 1,
  InProgress = 2,
  Completed = 3,
  Cancelled = 4,
}

export interface TripItem {
  tripId: bigint;
  passenger: string;
  driver: string;
  fare: bigint;
  pickupLocation: string;
  destination: string;
  status: TripStatus;
  isRated: boolean;
}

export interface DriverReputation {
  averageRating: bigint;
  completedTrips: bigint;
  totalEarnings: bigint;
  totalReviews: bigint;
}

export interface ToastMessage {
  id: number;
  type: "success" | "error" | "info";
  title: string;
  detail?: string;
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface MapLocation {
  label: string;
  coords: Coordinates | null;
}

export interface RouteSummary {
  distanceKm: number;
  durationMin: number;
  coordinates: [number, number][]; // [lat, lng][]
  isRoadRoute: boolean;
}

export interface GeocodingSuggestion {
  label: string;
  sublabel: string;
  coords: Coordinates;
}

export interface MapTripOverlay {
  tripId: bigint;
  pickup: MapLocation;
  destination: MapLocation;
  status: TripStatus;
  fareEth: string;
  passengerShort: string;
  driverShort: string;
}

interface EthereumProvider extends Eip1193Provider {
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}