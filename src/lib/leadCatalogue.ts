import { DEFAULT_LOCALE } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { PRODUCTS, productPath } from "@/lib/catalog";
import { PRODUCT_DATA } from "@/lib/productData";

// The product catalogue the lead check reads (src/lib/leadCheckRun.ts), built from the same data as the product
// pages: the list in catalog.ts, its English text in the language file, and the approved technical data. Built on
// each check, so a product added to or changed on the site is known to the check at once.

const SITE = "https://chemlifeinnovations.com";

/** One block of plain text per product. */
export async function productCatalogue(): Promise<string> {
  const { products } = await getMessages(DEFAULT_LOCALE);
  return PRODUCTS.map((product, i) => {
    const text = products.items[i];
    const data = PRODUCT_DATA[product.name];
    const lines = [
      `${product.name} (${product.category})${text?.tagline ? `: ${text.tagline}` : ""}`,
      text?.about,
      // The approved data sheet says which animals and feeds it is for, and how it is used.
      data && `Intended use: ${data.intendedUse}`,
      data && `Form: ${data.glance.form}. Active: ${data.glance.active}. Used in: ${data.glance.usedIn}. Shelf life: ${data.glance.shelfLife}.`,
      text?.features?.length ? `Key features: ${text.features.join("; ")}.` : "",
      text?.inclusionRate && `Inclusion rate: ${text.inclusionRate}`,
      text?.packSize && `Pack size: ${text.packSize}`,
      `Page: ${SITE}${productPath(product.name)}${data ? " (technical and safety data sheets can be requested there)" : ""}`,
    ];
    return lines.filter(Boolean).join("\n");
  }).join("\n\n");
}

/** A product's name as the catalogue spells it, whatever the capitals or spacing, or null if there's no such product. */
export function knownProduct(name: string): string | null {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = plain(name);
  // "GroGenie" also finds "GroGenie (12% & 60%)".
  return PRODUCTS.find((p) => plain(p.name) === wanted)?.name ?? PRODUCTS.find((p) => wanted !== "" && plain(p.name.replace(/\(.*\)/, "")) === wanted)?.name ?? null;
}
