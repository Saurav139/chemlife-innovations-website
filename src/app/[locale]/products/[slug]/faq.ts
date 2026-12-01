import type { Messages } from "@/i18n/messages/en";
import { MANUFACTURER, SAFETY, qualityAssurance, type ProductData } from "@/lib/productData";

// The questions a buyer asks about any product, each answered from what the page already states: the product's
// own text, and its approved technical data where it has any. Nothing here is new information; it is the same
// facts in question form, for visitors who skim and for search and answer engines (structured data in page.tsx).

export interface Faq {
  q: string;
  a: string;
}

/** Fills {name} and other placeholders in a translated sentence. */
export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));

interface Subject {
  name: string;
  inclusionRate: string;
  packSize: string;
  variants?: string[];
  data?: ProductData;
}

export function productFaqs({ name, inclusionRate, packSize, variants, data }: Subject, t: Messages["products"]["page"]): Faq[] {
  const ask = (question: string) => fill(question, { name });
  const row = (rows: ProductData["storage"], ...labels: string[]) => rows.find(([label]) => labels.includes(label))?.[1];
  const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
  const faqs: Faq[] = [
    { q: ask(t.faqDose), a: inclusionRate },
    { q: ask(t.faqPack), a: packSize },
  ];
  if (variants?.length) faqs.push({ q: ask(t.faqVariants), a: variants.join("\n") });

  if (data) {
    const storage = row(data.storage, "Storage");
    const stability = row(data.storage, "Thermal stability", "Stability");
    faqs.push({ q: ask(t.faqShelf), a: [sentence(data.glance.shelfLife), storage].filter(Boolean).join(" ") });
    if (stability) faqs.push({ q: ask(t.faqStability), a: sentence(stability) });
    faqs.push(
      { q: ask(t.faqCompatibility), a: data.compatibility },
      { q: ask(t.faqHazard), a: `${SAFETY.classification} Transport: ${SAFETY.transport}` },
      // The first sentence of the data sheet's quality paragraph, then the manufacturer's address from the same sheet.
      { q: ask(t.faqMade), a: `${qualityAssurance(name).split(/(?<=\.)\s/)[0]} Manufacturer: ${MANUFACTURER.name}, ${MANUFACTURER.address}.` },
    );
  }

  // A product with data sheets has them behind the page's download button; the others are sent on request.
  faqs.push({ q: ask(t.faqDocuments), a: data ? t.faqDocumentsDownload : fill(t.faqDocumentsAnswer, { email: MANUFACTURER.email, phone: MANUFACTURER.phone }) });
  return faqs;
}
