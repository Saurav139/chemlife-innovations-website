// What this design shows beyond the approved text in src/lib/productData.ts. The plate photographs and trial
// figures are the product pages' own (src/lib/productEvidence.ts); the inclusion rates here are this preview's
// earlier copy, with its English wording.

export { PLATES, TRIALS, type TrialResult } from "@/lib/productEvidence";

export interface Dose {
  /** What the visitor enters: "tonnes of feed", "birds". */
  basis: string;
  /** The rate is for this many of them (10 mL per 100 birds). */
  per: number;
  /** The amount the calculator opens on. */
  start: number;
  unit: "g" | "mL";
  /** Follows the answer where the rate is a daily one. */
  suffix?: string;
  rates: { label: string; min: number; max: number }[];
}

/** Each product's inclusion rate as numbers, exactly as its page states it. */
export const DOSES: Record<string, Dose> = {
  MaxDmold: { basis: "tonnes of feed", per: 1, start: 10, unit: "g", rates: [{ label: "Complete feed", min: 25, max: 25 }] },
  "MaxDmold Spray": { basis: "tonnes of feed ingredients", per: 1, start: 10, unit: "g", rates: [{ label: "Feed ingredients", min: 250, max: 500 }] },
  MethioWiz: { basis: "tonnes of dairy feed", per: 1, start: 10, unit: "g", rates: [{ label: "Dairy feed", min: 500, max: 2000 }] },
  "MBioWiz Plus": {
    basis: "animals",
    per: 1,
    start: 100,
    unit: "g",
    suffix: "a day",
    rates: [
      { label: "Calves and heifers", min: 2.5, max: 5 },
      { label: "Lactating", min: 10, max: 20 },
      { label: "Far-off transition", min: 20, max: 20 },
    ],
  },
  CholiWiz: { basis: "tonnes of dairy feed", per: 1, start: 10, unit: "g", rates: [{ label: "Dairy cow feed", min: 750, max: 2000 }] },
  LivproGenie: {
    basis: "birds",
    per: 100,
    start: 10000,
    unit: "mL",
    rates: [
      { label: "Broilers, weeks 2–3", min: 10, max: 10 },
      { label: "Broilers, week 4 on", min: 20, max: 20 },
      { label: "Breeders and layers", min: 20, max: 20 },
    ],
  },
  EggGenie: {
    basis: "tonnes of feed",
    per: 1,
    start: 10,
    unit: "g",
    rates: [
      { label: "Standard", min: 500, max: 500 },
      { label: "Stress conditions", min: 750, max: 750 },
    ],
  },
  GutproGenie: {
    basis: "litres of drinking water",
    per: 1,
    start: 1000,
    unit: "mL",
    rates: [
      { label: "Chicks", min: 2, max: 4 },
      { label: "Broilers", min: 1, max: 2 },
      { label: "Breeders and layers", min: 1, max: 2 },
    ],
  },
};
