export const PLACES = {
  "VIT Vellore": { city: "Vellore", lat: 12.9692, lng: 79.1559 },
  "VIT Chennai": { city: "Chennai", lat: 12.8406, lng: 80.1534 },
  "VIT-AP": { city: "Amaravati", lat: 16.4963, lng: 80.4999 },
  "VIT Bhopal": { city: "Bhopal", lat: 23.0776, lng: 76.8513 },
  Chennai: { city: "Chennai", lat: 13.0827, lng: 80.2707 },
  Bengaluru: { city: "Bengaluru", lat: 12.9716, lng: 77.5946 },
  Hyderabad: { city: "Hyderabad", lat: 17.385, lng: 78.4867 },
  Pune: { city: "Pune", lat: 18.5204, lng: 73.8567 },
  Delhi: { city: "Delhi", lat: 28.6139, lng: 77.209 },
  Coimbatore: { city: "Coimbatore", lat: 11.0168, lng: 76.9558 },
} as const;
export type PlaceName = keyof typeof PLACES;
export const PLACE_NAMES = Object.keys(PLACES) as PlaceName[];
export const isPlace = (s: string): s is PlaceName => s in PLACES;
