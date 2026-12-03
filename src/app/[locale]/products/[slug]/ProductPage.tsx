import type { ReactNode } from "react";
import { preload } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import DossierRequest from "@/components/DossierRequest";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import Reveal from "@/components/Reveal";
import SiteSearch from "@/components/SiteSearch";
import { VariantProvider } from "@/context/VariantContext";
import { DEFAULT_LOCALE, localizePath, type Locale } from "@/i18n/config";
import type { Messages } from "@/i18n/messages/en";
import { Images } from "@/lib/assets";
import { PRODUCTS, RESEARCH_TOPICS, productPath, researchAnchor } from "@/lib/catalog";
import { FACILITY, MANUFACTURER, PRODUCT_DATA, PURITY_LIMITS, SAFETY, qualityAssurance } from "@/lib/productData";
import { DOSES, doseLines, rateSpan } from "@/lib/productDosing";
import { RELATED_RESEARCH, TRIALS } from "@/lib/productEvidence";
import DoseCalculator from "./DoseCalculator";
import { TrialCharts, ZoneChart } from "./EvidenceCharts";
import { fill, type Faq } from "./faq";
import { Glyph } from "./glyphs";
import { Icon, type IconName } from "./icons";
import SectionNav from "./SectionNav";

// One product's page, built to the ChemLife Innovations Brand Guidelines 1.0: blue leads, orange is the accent
// (the enquiry buttons, the key figure, the product's bars), green marks certification only, headings are in
// Montserrat and text in Maven Pro. It is written in the guidelines' practitioner register, so every section
// leads with the figure and names its source.
//
// It answers a buyer's questions in the order they ask them: what is it, what is it for, how does it work,
// where is the proof, how do I dose it, what are the figures, is it safe. A product with approved technical
// data (src/lib/productData.ts) gets every section; one without gets what its own text can fill.
//
// Rendered on the server: the page reads without JavaScript. The bar that follows the visitor, the batch
// calculator and the charts' animation are the only parts that run in the browser.

type Row = readonly [string, string];

const wrap = "mx-auto max-w-[1200px] px-6";
const pad = "py-16 md:py-24";
// A link to a section stops below the 112px header, and below the 56px bar that follows from tablet width up.
const anchor = "scroll-mt-32 md:scroll-mt-44";
const eyebrow = "font-display text-xs font-bold uppercase tracking-[0.16em]";
const h2 = "font-display text-[clamp(1.75rem,3.4vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.02em]";
const h3 = "font-display text-xl font-bold leading-snug tracking-[-0.01em] text-cl-blue md:text-2xl";
const prose = "text-[1.0625rem] leading-[1.65] text-cl-charcoal/85 md:text-lg";
const card = "rounded-2xl bg-white ring-1 ring-cl-charcoal/10";
const button = "group inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full px-7 font-semibold transition-colors";
const primary = `${button} bg-cl-orange-aa text-white hover:bg-cl-orange-aa-hover`;

// The site's header, search and chat buttons take their colours from these variables. On a product page they
// follow the guidelines' blue and orange too, so the whole screen is in one palette. The last one is the
// keyboard focus outline: blue here, and white on the blue bands (`onDark`).
const BRAND_CHROME = `:root{--color-brand-navy:#13447c;--color-brand-green:#13447c;--color-muted:#13447c;--color-near-black:#13447c;--color-deep-blue:#13447c;--color-process-bg:#13447c;--color-brand-orange:#e65300;--color-warm-orange:#e65300;--color-brand-orange-aa:#c44700;--color-brand-orange-aa-hover:#a63c00;--color-teal-aa:#13447c}`;

const onDark = "[&_:focus-visible]:outline-white";

const mail = (subject: string, body: string) => `mailto:${MANUFACTURER.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/** A section's small numbered label and its heading. `light` is for the dark bands. */
function Head({ n, kicker, children, light = false }: { n: number; kicker: string; children: ReactNode; light?: boolean }) {
  return (
    <div>
      <p className={`${eyebrow} flex items-center gap-3 ${light ? "text-white/80" : "text-cl-charcoal/70"}`}>
        <span className={light ? "text-white" : "text-cl-orange-aa"}>{String(n).padStart(2, "0")}</span>
        <span aria-hidden="true" className={`h-px w-8 ${light ? "bg-white/40" : "bg-cl-charcoal/25"}`} />
        {kicker}
      </p>
      <h2 className={`${h2} mt-4 ${light ? "text-white" : "text-cl-blue"}`}>{children}</h2>
    </div>
  );
}

/** A table of parameter and value, as on the data sheet. */
function SpecTable({ title, icon, head, rows }: { title: string; icon: IconName; head: Row; rows: readonly Row[] }) {
  return (
    <div className={`${card} p-6 md:p-7`}>
      <table className="w-full text-left">
        <caption className="mb-1 text-left">
          <span className="flex items-center gap-3 font-display text-lg font-bold text-cl-blue">
            <Icon name={icon} className="h-6 w-6" />
            {title}
          </span>
        </caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">{head[0]}</th>
            <th scope="col">{head[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-cl-charcoal/10 last:border-b-0">
              <th scope="row" className="w-[46%] py-3 pr-5 align-top font-normal text-cl-charcoal/75">{label}</th>
              <td className="py-3 align-top font-semibold text-cl-charcoal tabular-nums">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Prose({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[2.75rem_1fr] gap-x-5">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-cl-blue-tint text-cl-blue">
        <Icon name={icon} />
      </span>
      <div>
        <h3 className={`${h3} pt-1.5`}>{title}</h3>
        <div className={`${prose} mt-3 max-w-[65ch] space-y-4`}>{children}</div>
      </div>
    </div>
  );
}

/** "Broad-Spectrum Adsorption: Effectively binds diverse mycotoxins" is a feature's name and what it means. */
function splitFeature(feature: string): [title: string, detail?: string] {
  const parts = feature.match(/^(.{3,48}?)(?:\s[-–]\s|:\s)(.+)$/);
  return parts ? [parts[1], parts[2]] : [feature];
}

export default function ProductPage({ locale, messages, index, faqs }: { locale: Locale; messages: Messages; index: number; faqs: Faq[] }) {
  // The heading font's Latin letters: the product's name is set in it at the top of the page.
  preload("/fonts/google/montserrat-v31-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  const t = messages.products;
  const p = t.page;
  const d = t.data;
  const href = (path: string) => localizePath(path, locale);
  const categoryOf = (category: string) => t.categories[category as keyof typeof t.categories];

  const product = PRODUCTS[index];
  const text = t.items[index];
  const { name } = product;
  const named = (template: string) => fill(template, { name });
  const data = PRODUCT_DATA[name];
  const efficacy = data?.efficacy;
  const trials = TRIALS[name];
  const dose = DOSES[name];
  const lines = doseLines(text.inclusionRate);
  const topic = RESEARCH_TOPICS.findIndex((item) => item.id === RELATED_RESEARCH[name]);
  const related = PRODUCTS.map((item, i) => ({ ...item, tagline: t.items[i].tagline }))
    .filter((item) => item.category === product.category && item.id !== product.id)
    .slice(0, 4);

  const enquiryHref = mail(
    `Product Inquiry: ${name}`,
    `Hi ChemLife Innovations team,\n\nI am writing to inquire about ${name}. Please share technical datasheets, pricing, and packaging options.\n\nBest regards,\n[Your Name]\n[Your Company]`,
  );
  const sheetHref = mail(
    `TDS and SDS request: ${name}`,
    `Hi ChemLife Innovations team,\n\nPlease share the Technical Data Sheet and Safety Data Sheet for ${name}.\n\nBest regards,\n[Your Name]\n[Your Company]`,
  );
  // The data sheets: a product that has them opens the download form (details, then a code by email, then the
  // PDFs); the others can only ask for theirs by email.
  const sheetsButton = (className: string, where: string, icon?: ReactNode) =>
    data ? (
      <DossierRequest product={name} analytics={`product_sheets_${where}`} className={`${className} cursor-pointer`}>
        {icon}
        {p.download}
      </DossierRequest>
    ) : (
      <a href={sheetHref} className={className}>
        {icon}
        {p.requestSheet}
      </a>
    );
  const formHref = href(`/contact?message=${encodeURIComponent(named(p.formMessage))}`);
  const enquire = `${t.enquire} ${name}`;

  // The first sentence of "Intended use" says what the product is for; it is set larger than the rest.
  const [purpose, ...purposeRest] = data ? data.intendedUse.split(/(?<=\.)\s+/) : [];

  // The four facts a buyer checks first. The inclusion rate is the page's one orange figure.
  const facts: { icon: ReactNode; label: string; value: string; note?: string; accent?: boolean }[] = [
    {
      icon: <Icon name={data?.route ?? "feed"} />,
      label: t.inclusionRate,
      value: dose ? rateSpan(dose) : (lines[0] && "text" in lines[0] ? lines[0].text : text.inclusionRate),
      note: dose ? p.dose.per[dose.basis] : undefined,
      accent: Boolean(dose),
    },
    ...(data
      ? [
          { icon: <Icon name="active" />, label: d.active, value: data.glance.active },
          { icon: <Icon name="shelfLife" />, label: d.shelfLife, value: data.glance.shelfLife },
        ]
      : []),
    { icon: <Glyph name="pack" />, label: t.packSize, value: text.packSize },
    ...(data ? [] : [{ icon: <Glyph name="category" />, label: p.category, value: categoryOf(product.category) }]),
  ];

  // The page's parts, in order. Each is numbered as it appears, so a page with fewer parts still counts 01, 02, 03.
  const sections = [
    { id: "overview", label: p.overview },
    ...(data ? [{ id: "how-it-works", label: d.mechanism }] : []),
    ...(efficacy ? [{ id: "evidence", label: p.evidence }] : []),
    { id: "dosing", label: p.dosing },
    ...(data ? [{ id: "specifications", label: d.specs }, { id: "quality", label: d.quality }] : []),
    { id: "faq", label: p.faq },
  ];
  const n = (id: string) => sections.findIndex((section) => section.id === id) + 1;

  const researchCard = topic >= 0 && (
    <Link
      href={href(`/research#${researchAnchor(RESEARCH_TOPICS[topic].englishTitle)}`)}
      className={`${card} group mt-8 flex gap-4 p-5 transition-shadow hover:shadow-[0_4px_12px_rgb(0_0_0/0.08)] hover:ring-cl-blue/40`}
    >
      <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-cl-blue-tint text-cl-blue">
        <Icon name="form" />
      </span>
      <span>
        <span className={`${eyebrow} block text-cl-charcoal/70`}>{p.relatedResearch}</span>
        <span className="mt-1.5 block font-display font-bold leading-snug text-cl-blue">{messages.research.topics[topic].title}</span>
        <span className="mt-1 block text-[0.9375rem] leading-snug text-cl-charcoal/75">{messages.research.topics[topic].tagline}</span>
        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-cl-orange-aa">
          {p.readResearch}
          <Glyph name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </span>
      </span>
    </Link>
  );

  const calculator = dose && (
    <DoseCalculator
      dose={dose}
      wide={Boolean(data)}
      labels={{
        title: p.calculator,
        help: named(p.calculatorHelp),
        needs: p.needs,
        ofProduct: named(p.ofProduct),
        perDay: p.perDay,
        basis: p.dose.basis[dose.basis],
        rates: dose.rates.map((rate) => (rate.key ? p.dose.rates[rate.key] : (rate.name ?? ""))),
      }}
    />
  );

  // A product with neither technical data nor a calculator has the dosing section to itself: its panel runs wide.
  const wide = !data && !calculator;

  const features = (
    <ul className={data ? "mt-4" : "grid gap-4 sm:grid-cols-2"}>
      {text.features.map((feature, i) => {
        const [title, detail] = splitFeature(feature);
        return data ? (
          <li key={feature} className="flex gap-4 border-b border-cl-charcoal/10 py-4 last:border-b-0">
            <span aria-hidden="true" className="w-6 flex-none pt-0.5 font-display text-sm font-bold text-cl-orange-aa tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <span>
              <span className="block font-semibold leading-snug text-cl-blue">{title}</span>
              {detail && <span className="mt-1 block leading-snug text-cl-charcoal/80">{detail}</span>}
            </span>
          </li>
        ) : (
          <li key={feature} className={`${card} p-6`}>
            <span aria-hidden="true" className="font-display text-sm font-bold text-cl-orange-aa tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <span className="mt-3 block font-display text-lg font-bold leading-snug text-cl-blue">{title}</span>
            {detail && <span className="mt-2 block leading-relaxed text-cl-charcoal/80">{detail}</span>}
          </li>
        );
      })}
    </ul>
  );

  return (
    <VariantProvider>
      <style>{BRAND_CHROME}</style>
      <Header over="band" />

      <main id="main" tabIndex={-1} className="bg-white text-cl-charcoal">
        {/* The product at a glance. Shown at once (no fade-in): its picture is the page's largest paint. Its top
            padding leaves room for the header: the blue band runs up behind it while it is see-through. */}
        <div className={`relative isolate overflow-hidden bg-cl-blue text-white ${onDark}`}>
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(70%_110%_at_92%_0%,#215f9f_0%,rgb(19_68_124/0)_62%)]" />
          {/* Rings like the clear zones on a test plate, behind the picture. */}
          <svg aria-hidden="true" viewBox="0 0 800 800" fill="none" stroke="currentColor" className="absolute -right-56 top-1/2 -z-10 hidden h-[62rem] -translate-y-1/2 text-white/[0.07] lg:block">
            {[150, 215, 280, 345, 399].map((r) => (
              <circle key={r} cx="400" cy="400" r={r} strokeWidth="1.5" />
            ))}
          </svg>

          <div className={`${wrap} grid items-center gap-x-14 gap-y-10 pb-28 pt-41 md:pb-36 md:pt-44 lg:grid-cols-12`}>
            <div className="lg:col-span-7">
              <nav aria-label="Breadcrumb" className="text-sm text-white/80">
                <Link href={href("/products")} className="tap-target underline-offset-4 hover:text-white hover:underline">
                  {messages.nav.products}
                </Link>
                <span aria-hidden="true" className="mx-2 text-white/60">/</span>
                <span aria-current="page" className="text-white">{name}</span>
              </nav>
              <p className={`${eyebrow} mt-7 inline-flex rounded-full bg-white/[0.12] px-3.5 py-1.5 text-white ring-1 ring-inset ring-white/20`}>{categoryOf(product.category)}</p>
              <h1 className="mt-4 font-display text-[clamp(2.5rem,6.4vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-white">{name}</h1>
              {text.tagline && (
                <p className="mt-5 flex gap-4 font-display text-xl font-semibold leading-snug text-white md:text-2xl">
                  <span aria-hidden="true" className="mt-1 w-1 flex-none rounded-full bg-cl-orange" />
                  {text.tagline}
                </p>
              )}
              <p className="mt-6 max-w-[58ch] whitespace-pre-line text-[1.0625rem] leading-[1.65] text-white/85 md:text-lg">{text.about}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={enquiryHref} className={primary}>
                  {enquire}
                  <Glyph name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                {sheetsButton(`${button} border-2 border-white/70 text-white hover:border-white hover:bg-white hover:text-cl-blue`, "hero")}
              </div>
            </div>

            <div className="relative lg:col-span-5">
              <div className="relative aspect-[16/10] overflow-hidden rounded-[1.75rem] bg-white shadow-[0_40px_80px_-36px_rgb(3_18_38/0.9)] ring-1 ring-white/25 lg:aspect-[5/4]">
                {product.banner ? (
                  <Image src={product.banner} alt={`${name} ${t.bannerAlt}`} fill priority sizes="(min-width: 1200px) 460px, (min-width: 1024px) 40vw, 100vw" className="object-cover" />
                ) : (
                  <Image src={product.icon} alt={`${name} ${t.iconAlt}`} fill priority sizes="200px" className="object-contain p-12" />
                )}
              </div>
              {/* The certification mark, top right as the guidelines place it, on its own white panel. */}
              <p className="absolute -top-4 right-5 flex items-center gap-2.5 rounded-full bg-white py-2 pl-3.5 pr-4 shadow-[0_8px_24px_rgb(3_18_38/0.3)]">
                <Image src={Images.awards.famiQs} alt="" width={493} height={228} className="h-[1.125rem] w-auto" />
                <span className="flex items-center gap-1 text-[0.8125rem] font-bold leading-none text-cl-green">
                  <Glyph name="check" className="h-3.5 w-3.5" />
                  {messages.home.whoWeAre.famiQs}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className={`${wrap} relative z-10 -mt-16 md:-mt-20`}>
          {/* Two by two on a phone, so the four facts fit one screen; an odd third fact takes the full row. */}
          <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-cl-charcoal/10 shadow-[0_28px_60px_-30px_rgb(10_39_72/0.5)] ring-1 ring-cl-charcoal/10 ${facts.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {facts.map((fact, i) => (
              <div key={fact.label} className={`flex flex-col gap-3 bg-white p-4 sm:flex-row sm:gap-4 sm:p-5 md:p-6 ${facts.length === 3 && i === 0 ? "max-lg:col-span-2" : ""}`}>
                <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-cl-blue-tint text-cl-blue">{fact.icon}</span>
                <div className="min-w-0">
                  <dt className={`${eyebrow} text-cl-charcoal/70`}>{fact.label}</dt>
                  <dd className="mt-1.5">
                    <span className={`block font-display font-bold leading-tight tracking-[-0.01em] ${fact.accent ? "text-2xl text-cl-orange-aa" : "text-lg text-cl-blue"}`}>{fact.value}</span>
                    {fact.note && <span className="mt-0.5 block text-sm leading-snug text-cl-charcoal/75">{fact.note}</span>}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        {/* A direct child of <main>, so it can follow the visitor all the way down. */}
        <div aria-hidden="true" className="h-10 md:h-14" />
        <SectionNav label={d.onThisPage} sections={sections} cta={{ href: enquiryHref, label: enquire }} />

        {/* Overview: what it is for, what sets it apart, what it gives, what is in it */}
        <section id="overview" aria-labelledby="overview-title" className={`${anchor} ${pad}`}>
          <div className={wrap}>
            {data ? (
              <>
                <div className="grid gap-x-16 gap-y-12 lg:grid-cols-12">
                  <Reveal className="lg:col-span-7">
                    <Head n={n("overview")} kicker={p.overview}>
                      <span id="overview-title">{named(p.purposeTitle)}</span>
                    </Head>
                    {locale !== DEFAULT_LOCALE && <p className="mt-4 text-[0.9375rem] text-cl-charcoal/75">{d.englishNote}</p>}
                    <p className="mt-6 text-xl font-medium leading-[1.45] text-cl-blue md:text-[1.375rem]">{purpose}</p>
                    {purposeRest.length > 0 && <p className={`${prose} mt-5 max-w-[65ch]`}>{purposeRest.join(" ")}</p>}
                  </Reveal>
                  <Reveal className="lg:col-span-5" delay={0.1}>
                    <h3 className={`${eyebrow} border-b-2 border-cl-blue pb-3 text-cl-charcoal/70`}>{p.keyFeatures}</h3>
                    {features}
                  </Reveal>
                </div>

                {data.benefits && (
                  <Reveal className="mt-14 md:mt-20">
                    <h3 className={h3}>{d.benefits}</h3>
                    <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {data.benefits.map((benefit) => (
                        <li key={benefit} className="flex items-start gap-3.5 rounded-2xl bg-cl-neutral p-5 font-semibold leading-snug text-cl-charcoal">
                          <span className="mt-px grid h-6 w-6 flex-none place-items-center rounded-full bg-cl-blue text-white">
                            <Glyph name="check" className="h-3 w-3" />
                          </span>
                          {benefit}
                        </li>
                      ))}
                    </ul>
                  </Reveal>
                )}

                <Reveal className="mt-14 grid gap-x-16 gap-y-6 border-t border-cl-charcoal/10 pt-12 md:mt-20 md:pt-14 lg:grid-cols-12">
                  <div className="lg:col-span-4">
                    <h3 className={h3}>{p.inside}</h3>
                    {data.composition.note && <p className="mt-3 leading-relaxed text-cl-charcoal/80">{data.composition.note}</p>}
                  </div>
                  <div className="lg:col-span-8">
                    {data.composition.items && (
                      <ul className={`grid gap-3 ${data.composition.items.length > 1 ? "sm:grid-cols-2" : ""}`}>
                        {data.composition.items.map((item) => (
                          <li key={item} className="flex items-center gap-4 rounded-xl bg-cl-blue-tint px-5 py-4 text-lg font-semibold leading-snug text-cl-blue">
                            <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rotate-45 bg-cl-orange" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    )}
                    {/* A liquid's contents, set like the panel on its label */}
                    {data.composition.table && (
                      <div className="rounded-2xl border-2 border-cl-blue px-6 pb-3 pt-5 md:px-8">
                        <p className="border-b-4 border-cl-blue pb-3 font-display text-xl font-bold text-cl-blue">{data.composition.per}</p>
                        <dl className="gap-x-12 sm:columns-2">
                          {data.composition.table.map(([label, value]) => (
                            <div key={label} className="flex break-inside-avoid items-baseline justify-between gap-4 border-b border-cl-blue/15 py-2.5">
                              <dt className="text-cl-charcoal/85">{label}</dt>
                              <dd className="whitespace-nowrap font-bold text-cl-blue tabular-nums">{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                  </div>
                </Reveal>
              </>
            ) : (
              <>
                <div className="grid gap-x-16 gap-y-10 lg:grid-cols-12">
                  <Reveal className="lg:col-span-4">
                    <Head n={n("overview")} kicker={p.overview}>
                      <span id="overview-title">{p.keyFeatures}</span>
                    </Head>
                    {researchCard}
                  </Reveal>
                  <Reveal className="lg:col-span-8" delay={0.1}>
                    {features}
                  </Reveal>
                </div>
                {text.variants && text.variants.length > 0 && (
                  <Reveal className="mt-14 grid gap-x-16 gap-y-6 border-t border-cl-charcoal/10 pt-12 md:mt-20 md:pt-14 lg:grid-cols-12">
                    <h3 className={`${h3} lg:col-span-4`}>{p.variants}</h3>
                    <ul className="grid gap-3 sm:grid-cols-2 lg:col-span-8">
                      {text.variants.map((variant) => {
                        const [title, detail] = splitFeature(variant);
                        return (
                          <li key={variant} className={`flex items-center gap-4 rounded-xl bg-cl-blue-tint px-5 py-4 leading-snug ${detail ? "" : "sm:col-span-2"}`}>
                            <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rotate-45 bg-cl-orange" />
                            <span className="font-semibold text-cl-blue">{title}</span>
                            {detail && <span className="ml-auto whitespace-nowrap font-display font-bold text-cl-blue tabular-nums">{detail}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  </Reveal>
                )}
              </>
            )}
          </div>
        </section>

        {/* How it works: the mode of action, in the data sheet's order */}
        {data && (
          <section id="how-it-works" aria-labelledby="how-it-works-title" className={`${anchor} ${pad} bg-cl-neutral`}>
            <div className={`${wrap} grid gap-x-16 gap-y-10 lg:grid-cols-12`}>
              <div className="lg:col-span-4">
                <div className="lg:sticky lg:top-52">
                  <Head n={n("how-it-works")} kicker={p.modeOfAction}>
                    <span id="how-it-works-title">{d.mechanism}</span>
                  </Head>
                  <p className={`${prose} mt-4`}>{fill(p.mechanismLead, { name, count: data.mechanism.length })}</p>
                  {researchCard}
                </div>
              </div>
              <ol className="lg:col-span-8">
                {data.mechanism.map(([step, detail], i) => (
                  <Reveal as="li" key={step} delay={i * 0.06} className="relative grid grid-cols-[3rem_1fr] gap-x-5 pb-9 last:pb-0 md:gap-x-7">
                    {i < data.mechanism.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-6 top-12 w-px bg-cl-blue/20" />}
                    <span aria-hidden="true" className="relative grid h-12 w-12 place-items-center rounded-full bg-cl-blue font-display text-lg font-bold text-white tabular-nums">{i + 1}</span>
                    <div className="pt-2">
                      <h3 className={h3}>{step}</h3>
                      <p className={`${prose} mt-2 max-w-[60ch]`}>{detail}</p>
                    </div>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>
        )}

        {/* Evidence: the lab results and the trial, on the dark band */}
        {efficacy && (
          <section id="evidence" aria-labelledby="evidence-title" className={`${anchor} ${pad} bg-cl-blue-deep text-white ${onDark}`}>
            <div className={wrap}>
              <Reveal>
                <Head n={n("evidence")} kicker={p.evidence} light>
                  <span id="evidence-title">{p.evidenceTitle}</span>
                </Head>
              </Reveal>

              {/* In vitro: what the data sheet concludes, beside the measurements it rests on */}
              <div className="mt-12 grid gap-x-16 gap-y-10 md:mt-14 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <h3 className="font-display text-xl font-bold text-white md:text-2xl">{p.zoneTitle}</h3>
                  <p className="mt-4 text-[1.0625rem] leading-[1.65] text-white/85 md:text-lg">{efficacy.inVitroNote}</p>
                </div>
                <div className="lg:col-span-7">
                  <ZoneChart rows={efficacy.inVitro} organism={d.organism} zone={d.zone} />
                  <p className="mt-5 text-sm leading-relaxed text-white/70">{p.zoneHelp}</p>
                </div>
              </div>

              {efficacy.inVivo && (
                <Reveal className="mt-14 border-t border-white/15 pt-12 md:mt-16 md:pt-14">
                  <div className="grid gap-x-16 gap-y-4 lg:grid-cols-12">
                    <h3 className="font-display text-xl font-bold text-white md:text-2xl lg:col-span-5">{p.inVivoTitle}</h3>
                    <p className="flex gap-3 text-white/80 lg:col-span-7">
                      <Icon name="trial" className="mt-0.5 h-6 w-6 text-white" />
                      {efficacy.inVivo.source}
                    </p>
                  </div>
                  {trials && (
                    <div className="mt-8">
                      <TrialCharts results={trials} name={name} control={p.control} note={p.barsFromZero} />
                    </div>
                  )}
                  <p className="mt-9 max-w-[75ch] text-[1.0625rem] leading-[1.65] text-white/85 md:text-lg">{efficacy.inVivo.text}</p>
                </Reveal>
              )}
            </div>
          </section>
        )}

        {/* Dosing: the inclusion rate on the blue panel, the batch calculator, then how to apply it */}
        <section id="dosing" aria-labelledby="dosing-title" className={`${anchor} ${pad} ${data ? "" : "bg-cl-neutral"}`}>
          <div className={wrap}>
            <Reveal>
              <Head n={n("dosing")} kicker={p.dosing}>
                <span id="dosing-title">{data ? p.dosingTitle : p.dosingTitleShort}</span>
              </Head>
            </Reveal>
            <div className="mt-10 grid items-start gap-x-12 gap-y-8 md:mt-12 lg:grid-cols-12">
              <Reveal className={data ? "lg:col-span-5" : calculator ? "lg:col-span-6" : "lg:col-span-12"}>
                <div className={`rounded-3xl bg-cl-blue p-7 text-white md:p-9 ${wide ? "grid gap-x-16 gap-y-6 lg:grid-cols-2 lg:items-center" : ""}`}>
                  <div>
                    <h3 className={`${eyebrow} text-white/80`}>{t.inclusionRate}</h3>
                    <div className="mt-3">
                      {lines.map((line) =>
                        line.kind === "row" ? (
                          <p key={line.label + line.value} className="flex items-baseline justify-between gap-5 border-b border-white/20 py-2.5">
                            <span className="text-white/90">{line.label}</span>
                            <span className="max-w-[58%] text-right font-bold tabular-nums">{line.value}</span>
                          </p>
                        ) : line.kind === "lead" ? (
                          <p key={line.text} className={`font-display font-bold leading-tight tracking-[-0.01em] ${line.text.length < 40 ? "text-3xl md:text-4xl" : "text-xl md:text-2xl"}`}>{line.text}</p>
                        ) : line.kind === "head" ? (
                          <p key={line.text} className={`${eyebrow} pt-6 text-white/80`}>{line.text}</p>
                        ) : (
                          <p key={line.text} className="pt-3 text-[0.9375rem] text-white/85">{line.text}</p>
                        ),
                      )}
                    </div>
                  </div>
                  <dl className={`space-y-4 ${wide ? "border-t border-white/25 pt-6 lg:border-l lg:border-t-0 lg:pl-16 lg:pt-0" : "mt-6 border-t border-white/25 pt-5"}`}>
                    <div className="flex items-baseline justify-between gap-5">
                      <dt className={`${eyebrow} text-white/80`}>{t.packSize}</dt>
                      <dd className="text-right font-display text-xl font-bold">{text.packSize}</dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-5">
                      <dt className={`${eyebrow} flex-none text-white/80`}>{data ? d.usedIn : p.category}</dt>
                      <dd className="text-right font-semibold">{data ? data.glance.usedIn : categoryOf(product.category)}</dd>
                    </div>
                  </dl>
                </div>
              </Reveal>

              {data ? (
                <Reveal className="space-y-10 lg:col-span-7 lg:pl-4" delay={0.1}>
                  <Prose icon="apply" title={d.application}>
                    <p>{data.application}</p>
                  </Prose>
                  <Prose icon="compatibility" title={d.compatibility}>
                    <p>{data.compatibility}</p>
                  </Prose>
                </Reveal>
              ) : (
                calculator && (
                  <Reveal className="lg:col-span-6" delay={0.1}>
                    {calculator}
                  </Reveal>
                )
              )}
            </div>
            {/* With the application notes beside the rate, the calculator takes a row of its own. */}
            {data && calculator && <Reveal className="mt-8 md:mt-10">{calculator}</Reveal>}
          </div>
        </section>

        {/* Specifications: the data sheet's tables, with its document numbers */}
        {data && (
          <section id="specifications" aria-labelledby="specifications-title" className={`${anchor} ${pad} bg-cl-neutral`}>
            <div className={wrap}>
              <Reveal className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
                <Head n={n("specifications")} kicker={d.heading}>
                  <span id="specifications-title">{d.specs}</span>
                </Head>
                <div className={`${card} flex flex-wrap items-center gap-x-8 gap-y-4 p-4 pl-5`}>
                  <dl className="flex gap-x-8 text-sm">
                    {(
                      [
                        [d.tds, data.documents.tds],
                        [d.sds, data.documents.sds],
                      ] as const
                    ).map(([title, reference]) => (
                      <div key={title}>
                        <dt className="text-cl-charcoal/75">{title}</dt>
                        <dd className="font-bold text-cl-blue tabular-nums">{reference}</dd>
                      </div>
                    ))}
                  </dl>
                  {sheetsButton(
                    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-cl-blue px-5 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-cl-blue-deep",
                    "specifications",
                    <Glyph name="document" className="h-5 w-5" />,
                  )}
                </div>
              </Reveal>
              <Reveal className="mt-10 grid items-start gap-6 md:mt-12 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  <SpecTable title={p.technicalSpecs} icon="specs" head={[d.parameter, d.specification]} rows={data.specs} />
                  <SpecTable title={d.storage} icon="storage" head={[d.parameter, d.specification]} rows={data.storage} />
                </div>
                <div className="lg:col-span-5">
                  <SpecTable title={d.limits} icon="limits" head={[d.parameter, d.limit]} rows={PURITY_LIMITS} />
                </div>
              </Reveal>
            </div>
          </section>
        )}

        {/* Quality and safety */}
        {data && (
          <section id="quality" aria-labelledby="quality-title" className={`${anchor} ${pad}`}>
            <div className={wrap}>
              <Reveal>
                <Head n={n("quality")} kicker={p.assurance}>
                  <span id="quality-title">{d.quality}</span>
                </Head>
              </Reveal>
              <Reveal className="mt-10 grid gap-px overflow-hidden rounded-2xl bg-cl-charcoal/10 ring-1 ring-cl-charcoal/10 md:mt-12 md:grid-cols-3">
                {/* Certification is the one place the guidelines' green is used. */}
                <div className="bg-white p-6 md:p-7">
                  <div className="flex items-center justify-between gap-4">
                    <Icon name="facility" className="h-9 w-9 text-cl-green" />
                    <Image src={Images.awards.famiQs} alt="FAMI-QS" width={493} height={228} className="h-6 w-auto" />
                  </div>
                  <p className={`${eyebrow} mt-4 text-cl-green`}>{d.manufacturing}</p>
                  <p className="mt-1.5 font-display text-lg font-bold leading-snug text-cl-blue">{FACILITY}</p>
                </div>
                {(
                  [
                    ["shield", d.classification, SAFETY.classification],
                    ["transport", d.transport, SAFETY.transport],
                  ] as const
                ).map(([icon, title, value]) => (
                  <div key={title} className="bg-white p-6 md:p-7">
                    <Icon name={icon} className="h-9 w-9 text-cl-blue" />
                    <p className={`${eyebrow} mt-4 text-cl-charcoal/70`}>{title}</p>
                    <p className="mt-1.5 font-display text-lg font-bold leading-snug text-cl-blue">{value}</p>
                  </div>
                ))}
              </Reveal>

              <div className="mt-12 grid gap-x-12 gap-y-12 md:mt-14 lg:grid-cols-12">
                <Reveal className="space-y-10 lg:col-span-7">
                  <Prose icon="limits" title={p.qualityAssurance}>
                    <p>{qualityAssurance(name)}</p>
                  </Prose>
                  <Prose icon="safety" title={d.safety}>
                    {data.handling.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </Prose>
                </Reveal>
                <Reveal className="lg:col-span-5" delay={0.1}>
                  <dl className="rounded-2xl bg-cl-neutral p-6 md:p-7">
                    {(
                      [
                        [d.protection, `${SAFETY.protection}${data.dry ? ` ${SAFETY.dustMask}` : ""}`],
                        [d.disposal, SAFETY.disposal],
                        [p.restrictions, SAFETY.restriction],
                      ] as const
                    ).map(([title, value]) => (
                      <div key={title} className="border-b border-cl-charcoal/10 py-4 first:pt-0 last:border-b-0 last:pb-0">
                        <dt className="font-display font-bold text-cl-blue">{title}</dt>
                        <dd className="mt-1 leading-relaxed text-cl-charcoal/85">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <details className={`${card} group mt-4`}>
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-6 font-display font-bold text-cl-blue [&::-webkit-details-marker]:hidden">
                      {d.firstAid}
                      <Glyph name="caret" className="h-4 w-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <dl className="space-y-4 px-6 pb-6">
                      {SAFETY.firstAid.map(([route, advice]) => (
                        <div key={route}>
                          <dt className="font-semibold text-cl-charcoal">{route}</dt>
                          <dd className="mt-0.5 leading-relaxed text-cl-charcoal/85">{advice}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </Reveal>
              </div>
            </div>
          </section>
        )}

        {/* Questions, answered from the page's own facts */}
        <section id="faq" aria-labelledby="faq-title" className={`${anchor} ${pad} ${data ? "bg-cl-neutral" : ""}`}>
          <div className={`${wrap} grid gap-x-16 gap-y-10 lg:grid-cols-12`}>
            <Reveal className="lg:col-span-4">
              <Head n={n("faq")} kicker={p.faq}>
                <span id="faq-title">{named(p.faqTitle)}</span>
              </Head>
              <p className={`${prose} mt-4`}>{p.faqHelp}</p>
              <a href={enquiryHref} className="group mt-5 inline-flex min-h-11 items-center gap-2 font-bold text-cl-orange-aa underline-offset-4 hover:underline">
                {t.askAbout}
                <Glyph name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </Reveal>
            <Reveal className="lg:col-span-8" delay={0.1}>
              <ul className="space-y-3">
                {faqs.map((faq, i) => (
                  <li key={faq.q}>
                    <details open={i === 0} className={`${card} group open:ring-cl-blue/35`}>
                      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 px-5 py-4 md:px-6 [&::-webkit-details-marker]:hidden">
                        <h3 className="font-display text-[1.0625rem] font-bold leading-snug text-cl-blue">{faq.q}</h3>
                        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-cl-blue-tint text-cl-blue transition-colors group-open:bg-cl-blue group-open:text-white">
                          <Glyph name="caret" className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                        </span>
                      </summary>
                      <p className="max-w-[70ch] whitespace-pre-line px-5 pb-5 leading-relaxed text-cl-charcoal/85 md:px-6 md:pb-6">{faq.a}</p>
                    </details>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        {/* The ask: a direct line to the technical team */}
        <section aria-labelledby="contact-title" className={`relative isolate overflow-hidden bg-cl-blue text-white ${onDark}`}>
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(60%_120%_at_0%_100%,#215f9f_0%,rgb(19_68_124/0)_60%)]" />
          <div className={`${wrap} grid items-center gap-x-16 gap-y-10 py-16 md:py-20 lg:grid-cols-12`}>
            <div className="lg:col-span-7">
              <h2 id="contact-title" className={`${h2} text-white`}>{named(p.ctaTitle)}</h2>
              <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-white/85">{p.ctaText}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={enquiryHref} className={primary}>
                  {enquire}
                  <Glyph name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
                {sheetsButton(`${button} border-2 border-white/70 text-white hover:border-white hover:bg-white hover:text-cl-blue`, "contact")}
              </div>
            </div>
            <ul className="divide-y divide-white/15 overflow-hidden rounded-2xl bg-white/[0.07] ring-1 ring-white/15 lg:col-span-5">
              {(
                [
                  ["mail", p.email, MANUFACTURER.email, `mailto:${MANUFACTURER.email}`],
                  ["phone", p.call, MANUFACTURER.phone, `tel:${MANUFACTURER.tel}`],
                ] as const
              ).map(([glyph, title, value, link]) => (
                <li key={title}>
                  <a href={link} className="group flex min-h-[4.5rem] items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.08]">
                    <Glyph name={glyph} className="h-7 w-7 text-white" />
                    <span className="min-w-0">
                      <span className={`${eyebrow} block text-white/75`}>{title}</span>
                      <span className="mt-0.5 block break-words font-semibold text-white">{value}</span>
                    </span>
                  </a>
                </li>
              ))}
              <li>
                <Link href={formHref} className="group flex min-h-[4.5rem] items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.08]">
                  <Glyph name="form" className="h-7 w-7 text-white" />
                  <span className="font-semibold text-white">{p.contactForm}</span>
                  <Glyph name="arrow" className="ml-auto h-4 w-4 text-white/80 transition-transform group-hover:translate-x-1" />
                </Link>
              </li>
            </ul>
          </div>
        </section>

        {/* Other products for the same animals */}
        {related.length > 0 && (
          <section aria-labelledby="related-title" className="py-16 md:py-20">
            <div className={wrap}>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 id="related-title" className="font-display text-2xl font-bold tracking-[-0.02em] text-cl-blue md:text-3xl">{t.related}</h2>
                <Link href={href("/products")} className="group tap-target inline-flex items-center gap-2 font-bold text-cl-orange-aa underline-offset-4 hover:underline">
                  {t.allProducts}
                  <Glyph name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
              <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-4">
                {related.map((item) => (
                  <li key={item.id}>
                    <Link href={href(productPath(item.name))} className="group block">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-cl-neutral ring-1 ring-cl-charcoal/10">
                        {item.banner ? (
                          <Image src={item.banner} alt="" fill sizes="(min-width: 1024px) 282px, 50vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                        ) : (
                          <Image src={item.icon} alt="" fill sizes="120px" className="object-contain p-8" />
                        )}
                      </div>
                      <p className="mt-4 font-display text-lg font-bold leading-snug text-cl-blue transition-colors group-hover:text-cl-orange-aa">{item.name}</p>
                      {item.tagline && <p className="mt-1 text-[0.9375rem] leading-snug text-cl-charcoal/75">{item.tagline}</p>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </main>

      <Footer />
      <SiteSearch />
    </VariantProvider>
  );
}
