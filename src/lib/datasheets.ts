import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { slugify } from "@/lib/catalog";
import { PRODUCT_DATA } from "@/lib/productData";

// The Technical Data Sheet and Safety Data Sheet a visitor can download from a product's page, once they have
// confirmed their email address with a code (the technical dossier's form and steps: /api/dossier).
//
// The PDFs are NOT in this repository, which is public: anyone could take them from GitHub without the form.
// They sit in a folder on the server, named in DATASHEETS_DIR (a folder outside the site's own, so a new
// deployment doesn't remove it), as <product>-tds.pdf and <product>-sds.pdf: maxdmold-tds.pdf,
// maxdmold-spray-sds.pdf. Without the setting, the project's own datasheets/ folder is used (ignored by git),
// which is where they go on a developer's machine. Server only: the browser never imports this file.

export type SheetKind = "tds" | "sds";
export const SHEET_KINDS: readonly SheetKind[] = ["tds", "sds"];

/** Products with data sheets to download: the ones with approved technical data, which was taken from them. */
export const hasDataSheets = (product: string) => Object.hasOwn(PRODUCT_DATA, product);

const TITLES: Record<SheetKind, string> = { tds: "Technical-Data-Sheet", sds: "Safety-Data-Sheet" };
const dashed = (product: string) => product.trim().replace(/\s+/g, "-");

export const sheetsDir = () => resolve(process.cwd(), process.env.DATASHEETS_DIR || "datasheets");
/** Where a product's sheet is kept on the server. */
export const sheetPath = (product: string, kind: SheetKind) => join(sheetsDir(), `${slugify(product)}-${kind}.pdf`);
/** The name a visitor's download gets: MaxDmold-Spray-Technical-Data-Sheet.pdf. */
export const sheetDownloadName = (product: string, kind: SheetKind) => `${dashed(product)}-${TITLES[kind]}.pdf`;
export const sheetsZipName = (product: string) => `${dashed(product)}-TDS-and-SDS.zip`;
/** Whether both of a product's sheets are on the server, so nobody is sent a code for files that aren't there. */
export async function sheetsAvailable(product: string): Promise<boolean> {
  if (!hasDataSheets(product)) return false;
  const found = await Promise.all(SHEET_KINDS.map((kind) => stat(sheetPath(product, kind)).then((file) => file.isFile() && file.size > 0, () => false)));
  return found.every(Boolean);
}

export const readSheet = (product: string, kind: SheetKind) => readFile(sheetPath(product, kind));
