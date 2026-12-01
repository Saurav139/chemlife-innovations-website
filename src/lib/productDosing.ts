// Each product's inclusion rate as numbers, exactly as its page states it in words (the language files'
// `inclusionRate`), so the product page can work out a batch and show the rate at a glance. A product whose
// rate is "as recommended by the nutritionist" has no entry, and so no calculator.

/** What the visitor enters. The words are in the language files (products.page.dose.basis). */
export type DoseBasis = "feed" | "ingredients" | "dairyFeed" | "animals" | "birds" | "water";

/** A rate's name where it is one of several. The words are in the language files (products.page.dose.rates). */
export type RateKey = "calves" | "lactating" | "farOff" | "broilersEarly" | "broilersLate" | "breedersLayers" | "standard" | "stress" | "chicks" | "broilers";

export interface DoseRate {
  /** A translated name, or `name` for one that is the same in every language (a product variant). */
  key?: RateKey;
  name?: string;
  min: number;
  max: number;
}

export interface Dose {
  basis: DoseBasis;
  /** The rate is for this many of them: 10 mL per 100 birds. */
  per: number;
  /** The amount the calculator opens on. */
  start: number;
  unit: "g" | "mL";
  /** A daily amount (grams per animal per day). */
  daily?: boolean;
  rates: DoseRate[];
}

const perTonne = (basis: DoseBasis, min: number, max = min): Dose => ({ basis, per: 1, start: 10, unit: "g", rates: [{ min, max }] });

// Rumen products fed by the head: the same three groups on MBioWiz Plus and MBioWiz TS.
const RUMEN_GROUPS: Dose = {
  basis: "animals",
  per: 1,
  start: 100,
  unit: "g",
  daily: true,
  rates: [
    { key: "calves", min: 2.5, max: 5 },
    { key: "lactating", min: 10, max: 20 },
    { key: "farOff", min: 20, max: 20 },
  ],
};

export const DOSES: Record<string, Dose> = {
  MaxDmold: perTonne("feed", 25),
  "MaxDmold Spray": perTonne("ingredients", 250, 500),
  SynDmold: perTonne("feed", 50),
  "MaxDmold Plus": perTonne("feed", 250),
  MethioWiz: perTonne("dairyFeed", 500, 2000),
  "MBioWiz Plus": RUMEN_GROUPS,
  "MBioWiz TS": RUMEN_GROUPS,
  CholiWiz: perTonne("dairyFeed", 750, 2000),
  RumiWiz: perTonne("feed", 1000),
  "GroGenie (12% & 60%)": {
    basis: "feed",
    per: 1,
    start: 10,
    unit: "g",
    rates: [
      { name: "GroGenie 12%", min: 500, max: 500 },
      { name: "GroGenie 60%", min: 100, max: 100 },
    ],
  },
  LivproGenie: {
    basis: "birds",
    per: 100,
    start: 10000,
    unit: "mL",
    rates: [
      { key: "broilersEarly", min: 10, max: 10 },
      { key: "broilersLate", min: 20, max: 20 },
      { key: "breedersLayers", min: 20, max: 20 },
    ],
  },
  EggGenie: {
    basis: "feed",
    per: 1,
    start: 10,
    unit: "g",
    rates: [
      { key: "standard", min: 500, max: 500 },
      { key: "stress", min: 750, max: 750 },
    ],
  },
  GutproGenie: {
    basis: "water",
    per: 1,
    start: 1000,
    unit: "mL",
    rates: [
      { key: "chicks", min: 2, max: 4 },
      { key: "broilers", min: 1, max: 2 },
      { key: "breedersLayers", min: 1, max: 2 },
    ],
  },
  AflaMlock: perTonne("feed", 1000),
  "FeedGenie Forte": perTonne("feed", 1000, 2000),
  "DDGS-Dtox": perTonne("feed", 1000, 2000),
  "FeedGenie Prime": perTonne("feed", 1000, 2000),
};

const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** "250 g", "2.5–5 kg": grams and millilitres until the larger figure reaches a thousand. */
export function amount(min: number, max: number, unit: Dose["unit"]) {
  const large = max >= 1000;
  const shown = (value: number) => number(large ? value / 1000 : value);
  const label = large ? (unit === "g" ? "kg" : "L") : unit;
  return `${min === max ? shown(min) : `${shown(min)}–${shown(max)}`} ${label}`;
}

/** The whole span of a product's rates as one figure, "25 g" or "0.5–2 kg"; the page adds "per tonne of feed". */
export function rateSpan(dose: Dose) {
  return amount(Math.min(...dose.rates.map((rate) => rate.min)), Math.max(...dose.rates.map((rate) => rate.max)), dose.unit);
}

export type DoseLine = { kind: "lead" | "head" | "note"; text: string } | { kind: "row"; label: string; value: string };

/**
 * The inclusion rate is written as lines of text ("Broilers: 1-2 mL/L of water"). This reads them as a table:
 * "who: how much" rows, headings that end in a colon, and the "or as recommended" line as a note. It goes by
 * the lines' shape, not their words, so it reads every language's text the same way.
 */
export function doseLines(text: string): DoseLine[] {
  const sentence = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line, i): DoseLine[] => {
      // A closing aside in brackets: "25 g/MT of feed (or as recommended by the Nutritionist)".
      const aside = line.match(/^(.*?)\s*\(([^)]*)\)$/);
      if (aside && aside[1] && !aside[1].includes(":")) return [{ kind: "lead", text: aside[1] }, { kind: "note", text: sentence(aside[2]) }];
      if (line.endsWith(":")) return [{ kind: "head", text: line.slice(0, -1) }];
      const pair = line.match(/^([^:]+):\s+(.+)$/);
      if (pair) return [{ kind: "row", label: pair[1].trim(), value: pair[2] }];
      // A later line with no figure in it is the "or as recommended" line.
      return [{ kind: i > 0 && !/\d/.test(line) ? "note" : "lead", text: line }];
    });
}
