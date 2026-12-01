import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { slugify } from "@/lib/catalog";
import { MANUFACTURER, PRODUCT_DATA } from "@/lib/productData";
import { isLiveHost } from "@/lib/seo";
import { simplePdf } from "@/lib/simplePdf";

// The Technical Data Sheet and Safety Data Sheet a visitor can download from a product's page, once they have
// confirmed their email address with a code (the technical dossier's form and steps: /api/dossier).
//
// The PDFs are NOT in this repository, which is public: anyone could take them from GitHub without the form.
// They sit in a folder on the server, named in DATASHEETS_DIR (a folder outside the site's own, so a new
// deployment doesn't remove it), as <product>-tds.pdf and <product>-sds.pdf: maxdmold-tds.pdf,
// maxdmold-spray-sds.pdf. Without the setting, the project's own datasheets/ folder is used (ignored by git),
// which is where they go on a developer's machine. Server only: the browser never imports this file.
//
// Until a sheet is on the server, the staging site and a developer's machine hand out a one-page stand-in that
// says so, so the form, the code and the download can be tried from end to end. The live site never does: there
// a product whose sheets are missing sends no code and says the download isn't available.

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
const onServer = (product: string, kind: SheetKind) => stat(sheetPath(product, kind)).then((file) => file.isFile() && file.size > 0, () => false);

/** Whether a stand-in may be handed out for a missing sheet: anywhere but the live site. `host` is the request's. */
export const standInsAllowed = (host: string) => !isLiveHost(host);

/** The one-page PDF that stands in for a sheet that isn't on the server yet. */
export function standInSheet(product: string, kind: SheetKind): Buffer {
  const title = TITLES[kind].replaceAll("-", " ");
  return simplePdf([
    { text: "ChemLife Innovations", size: 22, bold: true, gap: 50 },
    { text: `${product}: ${title}`, size: 16, gap: 28 },
    { text: `PLACEHOLDER - this file stands in for the ${product} ${title},`, size: 12, gap: 52 },
    { text: "which has not been added to the website yet.", size: 12 },
    { text: `For the document, email ${MANUFACTURER.email}`, size: 12, gap: 36 },
  ]);
}

/**
 * Whether a product's sheets can be downloaded, so nobody is sent a code for files that aren't there: both are
 * on the server, or stand-ins are allowed.
 */
export async function sheetsAvailable(product: string, standIns = false): Promise<boolean> {
  if (!hasDataSheets(product)) return false;
  return standIns || (await Promise.all(SHEET_KINDS.map((kind) => onServer(product, kind)))).every(Boolean);
}

/** A product's sheet: the file on the server or, where allowed, its stand-in. Throws when there is neither. */
export async function readSheet(product: string, kind: SheetKind, standIns = false): Promise<Buffer> {
  try {
    return await readFile(sheetPath(product, kind));
  } catch (error) {
    if (!standIns) throw error;
    console.warn(`[datasheets] ${sheetPath(product, kind)} is missing: handing out the stand-in.`);
    return standInSheet(product, kind);
  }
}
