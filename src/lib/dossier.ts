import type { ContactErrorCode } from "@/lib/contact";

// The technical dossier request: the form behind "Request a technical dossier" and /api/dossier check the same rules.
// Steps: details (and the CAPTCHA) → a 4-digit code emailed to the visitor → the code unlocks the PDF (see emailCode.ts).

/** The PDF, relative to the project folder. It is not in public/: only /api/dossier/download hands it out, to visitors
 * who entered the code emailed to them. */
export const DOSSIER_PDF_FILE = "src/assets/dossier/chemlife-technical-dossier.pdf";

/** The answers to "What are you interested in?", in order. Their labels are in the language files (dossier.interests). */
export const DOSSIER_INTERESTS = [
  "Feed hygiene",
  "Bio-trace minerals",
  "Rumen-bypass and targeted delivery",
  "Distribution partnership",
  "Research collaboration",
  "Other",
] as const;

/** Longest accepted value for each field, in characters. */
export const DOSSIER_LIMITS = { name: 100, email: 200, company: 150, role: 100, country: 80 } as const;

export interface DossierRequest {
  name: string;
  email: string;
  company: string;
  /** Optional. */
  role: string;
  country: string;
  /** Optional: one of DOSSIER_INTERESTS, or "" when not chosen. */
  interest: string;
  /**
   * Set when the same form is used on a product's page to download that product's Technical Data Sheet and
   * Safety Data Sheet instead of the dossier (src/lib/datasheets.ts). Missing or "" for the dossier.
   */
  product?: string;
}

/** How a product's data sheet download is filed in the leads dashboard, in its "Interested in" column. */
export const sheetsInterest = (product: string) => `TDS and SDS: ${product}`;

/** Why /api/dossier refused a step: the same reasons as the contact form. */
export type DossierErrorCode = ContactErrorCode;
