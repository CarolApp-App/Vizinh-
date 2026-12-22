export interface LatLngPoint {
  lat: number;
  lng: number;
}

/** Default fallback center (Vila Madalena, São Paulo) when GPS is unavailable or denied. */
export const DEFAULT_CENTER: LatLngPoint = {
  lat: -23.5558,
  lng: -46.692,
};

/**
 * Computes great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/**
 * Offsets a coordinate by north/east meters relative to an origin point.
 */
export function offsetLatLng(
  origin: LatLngPoint,
  northMeters: number,
  eastMeters: number
): LatLngPoint {
  const dLat = northMeters / 111320;
  const dLng = eastMeters / (111320 * Math.max(0.15, Math.cos((origin.lat * Math.PI) / 180)));
  return {
    lat: Number((origin.lat + dLat).toFixed(6)),
    lng: Number((origin.lng + dLng).toFixed(6)),
  };
}

/**
 * Rounds coordinates slightly (~110m grid) so public alerts never reveal an exact house address.
 */
export function fuzzPublicLocation(point: LatLngPoint): LatLngPoint {
  return {
    lat: Number(point.lat.toFixed(3)),
    lng: Number(point.lng.toFixed(3)),
  };
}

/**
 * Builds an approximate LatLngBounds enclosing a center and radius in meters
 * without depending on the geometry library.
 */
export function getRadiusBoundsLiteral(
  center: LatLngPoint,
  radiusMeters: number
): { north: number; south: number; east: number; west: number } {
  // Add modest breathing room so the circle edge sits comfortably inside the viewport
  const padRadius = radiusMeters * 1.12;
  const latDelta = padRadius / 111320;
  const lngDelta =
    padRadius / (111320 * Math.max(0.15, Math.cos((center.lat * Math.PI) / 180)));
  return {
    north: center.lat + latDelta,
    south: center.lat - latDelta,
    east: center.lng + lngDelta,
    west: center.lng - lngDelta,
  };
}
