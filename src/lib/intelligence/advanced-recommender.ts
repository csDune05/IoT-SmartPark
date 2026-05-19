export type AdvancedPriority =
  | "balanced"
  | "near_destination"
  | "availability"
  | "price";

export type MadmCriterion = "walking" | "cost" | "availability";

export interface MadmWeights {
  walking: number;
  cost: number;
  availability: number;
}

export interface AdvancedCandidate {
  id: string;
  name: string;
  description: string;
  lat: number;
  lng: number;
  total: number;
  available: number;
  isOnline: boolean;
  driveDistanceKm: number;
  driveEtaMin: number;
  walkDistanceKm: number;
  walkEtaMin: number;
  arrivalAtLot: string;
  pickupAt: string;
  billableMinutes: number;
  billableHours: number;
  basePricePerHour: number;
  finalPricePerHour: number;
  priceMultiplier: number;
  priceEstimate: number;
  predictedOccupancyRate: number;
  predictedAvailabilityRate: number;
  predictedAvailable: number;
}

export interface MadmBreakdown {
  walking: number;
  cost: number;
  availability: number;
}

export interface AdvancedScoredLot extends AdvancedCandidate {
  score: number;
  weights: MadmWeights;
  breakdown: MadmBreakdown;
  raw: MadmBreakdown;
}

function normalize(values: number[], fallback?: number[]): number[] {
  if (values.length === 0) return values;
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max - min < 1e-9) {
    return fallback ?? values.map(() => 1);
  }
  return values.map((v) => (v - min) / (max - min));
}

export function priorityWeights(priority: AdvancedPriority): MadmWeights {
  if (priority === "near_destination") {
    return { walking: 0.6, cost: 0.2, availability: 0.2 };
  }
  if (priority === "availability") {
    return { walking: 0.2, cost: 0.2, availability: 0.6 };
  }
  if (priority === "price") {
    return { walking: 0.2, cost: 0.6, availability: 0.2 };
  }
  return { walking: 1 / 3, cost: 1 / 3, availability: 1 / 3 };
}

export function dominantCriteria(weights: MadmWeights): MadmCriterion[] {
  const entries = Object.entries(weights) as Array<[MadmCriterion, number]>;
  const max = Math.max(...entries.map(([, v]) => v));
  return entries.filter(([, v]) => Math.abs(v - max) < 1e-9).map(([k]) => k);
}

export function rankAdvancedLots(
  lots: AdvancedCandidate[],
  priority: AdvancedPriority,
): AdvancedScoredLot[] {
  if (lots.length === 0) return [];

  const weights = priorityWeights(priority);

  // MADM: lower walking distance and lower cost are better, higher expected
  // vacancy is better. Normalize all criteria to benefit scores in [0, 1].
  const walking = normalize(
    lots.map((l) => 1 / Math.max(0.05, l.walkDistanceKm)),
  );
  const cost = normalize(lots.map((l) => 1 / Math.max(1, l.priceEstimate)));
  const availability = normalize(
    lots.map((l) => l.predictedAvailabilityRate),
  );

  return lots
    .map((lot, i) => {
      const raw: MadmBreakdown = {
        walking: walking[i],
        cost: cost[i],
        availability: availability[i],
      };
      const breakdown: MadmBreakdown = {
        walking: weights.walking * raw.walking,
        cost: weights.cost * raw.cost,
        availability: weights.availability * raw.availability,
      };
      const score =
        breakdown.walking + breakdown.cost + breakdown.availability;

      return { ...lot, score, weights, breakdown, raw };
    })
    .sort((a, b) => b.score - a.score);
}
