// What the product pages show beside the approved text in productData.ts, taken from the same documents:
// the photographs and the charts' figures in each Technical Data Sheet, and which research topic a product's
// page points to.

/** A test plate's photograph, from the product's Technical Data Sheet. Keyed by the organism's name in productData. */
export const PLATES: Record<string, Record<string, string>> = {
  MaxDmold: {
    "A. niger": "/images/products/trials/maxdmold-plate-a-niger.jpg",
    "C. albicans": "/images/products/trials/maxdmold-plate-c-albicans.jpg",
  },
  "MaxDmold Spray": {
    "A. niger": "/images/products/trials/maxdmold-spray-plate-a-niger.jpg",
    "C. albicans": "/images/products/trials/maxdmold-spray-plate-c-albicans.jpg",
    "C. sporogenes": "/images/products/trials/maxdmold-spray-plate-c-sporogenes.jpg",
    "E. coli": "/images/products/trials/maxdmold-spray-plate-e-coli.jpg",
    "P. aeruginosa": "/images/products/trials/maxdmold-spray-plate-p-aeruginosa.jpg",
    "S. typhi": "/images/products/trials/maxdmold-spray-plate-s-typhi.jpg",
  },
};

export interface TrialResult {
  measure: string;
  unit: string;
  control: number;
  treated: number;
  /** The difference as the data sheet's chart states it. */
  change: string;
  p?: string;
}

/** The figures on the in-vivo charts in the Technical Data Sheet (the text beside them is in productData). */
export const TRIALS: Record<string, TrialResult[]> = {
  MaxDmold: [
    { measure: "Ileal villus height", unit: "µm", control: 713.1, treated: 776.1, change: "+8.8%", p: "P < 0.001" },
    { measure: "Villus height to crypt depth", unit: "ratio", control: 5.63, treated: 6.13, change: "+8.9%", p: "P = 0.001" },
    { measure: "Final body weight", unit: "g", control: 2439, treated: 2507, change: "+68 g" },
  ],
};

/**
 * The research topic (its id in catalog.ts) a product's page links to as related reading, where the product's
 * data sheet or description names the technology: chelated minerals, PhytoNovaCoat encapsulation, ANBioT.
 */
export const RELATED_RESEARCH: Record<string, number> = {
  MaxDmold: 2,
  "MaxDmold Spray": 2,
  EggGenie: 2,
  MinBioZen: 2,
  MethioWiz: 3,
  CholiWiz: 3,
  GutproGenie: 1,
};
