import type { DeliveryAssignment, DeliveryLocation, DeliveryPartner, Restaurant } from '../types/database.ts';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

export interface DispatchCandidate {
  partner: DeliveryPartner;
  distanceToRestaurantKm: number;
  score: number;
}

export function selectDispatchCandidate(params: {
  restaurant: Pick<Restaurant, 'latitude' | 'longitude'>;
  partners: DeliveryPartner[];
  latestLocations: Map<string, DeliveryLocation>;
  priorAssignments: DeliveryAssignment[];
  maxRadiusKm: number;
  freshMinutes: number;
}): DispatchCandidate | null {
  const excluded = new Set(
    params.priorAssignments
      .filter((a) => ['rejected', 'timed_out', 'offered'].includes(a.status))
      .map((a) => a.partner_id)
  );

  const nowMs = Date.now();
  const maxAgeMs = params.freshMinutes * 60 * 1000;
  const candidates: DispatchCandidate[] = [];

  for (const partner of params.partners) {
    if (!partner.is_online || partner.is_suspended || partner.verification_status !== 'approved') continue;
    if (partner.active_orders_count >= partner.max_concurrent_orders) continue;
    if (excluded.has(partner.id)) continue;

    const loc = params.latestLocations.get(partner.id);
    if (!loc) continue;
    if (nowMs - new Date(loc.recorded_at).getTime() > maxAgeMs) continue;

    const dist = Number(
      haversineKm(loc.latitude, loc.longitude, params.restaurant.latitude, params.restaurant.longitude).toFixed(2)
    );
    if (dist > params.maxRadiusKm) continue;

    const score = dist * 2 + partner.active_orders_count * 3 - partner.rating_avg * 0.5;
    candidates.push({ partner, distanceToRestaurantKm: dist, score });
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0] ?? null;
}
