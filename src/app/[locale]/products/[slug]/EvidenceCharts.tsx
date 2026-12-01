"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { TrialResult } from "@/lib/productEvidence";

// The two figures in the Evidence section, both drawn from the data sheet's own numbers: the in-vitro zones of
// inhibition against a millimetre ruler, beside the photographs of the plates they were measured on, and the
// in-vivo results as control against product. They sit on the dark blue band, in the brand's colours only:
// orange for the product, white for everything else.

type Row = readonly [string, string];

/**
 * The server draws every bar at full length. Bars still below the screen when the script runs start empty and
 * grow as they scroll into view; ones already on screen, and all of them for visitors who prefer less motion,
 * stay as they are.
 */
function useGrow<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    setEmpty(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setEmpty(false);
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, empty] as const;
}

const grow = "transition-[width] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]";

/**
 * Zones of inhibition against a ruler marked every 10 mm, with each organism's test plate beside it.
 * `plateAlt` describes a plate's photograph, with {organism} where the organism's name goes.
 */
export function ZoneChart({ rows, plates = {}, plateAlt }: { rows: readonly Row[]; plates?: Record<string, string>; plateAlt: string }) {
  const [ref, empty] = useGrow<HTMLDivElement>();
  // Pointing at a plate or its bar picks out the pair.
  const [hot, setHot] = useState<string | null>(null);
  const end = Math.ceil(Math.max(...rows.map(([, mm]) => Number(mm))) / 10) * 10;
  const ticks = Array.from({ length: end / 10 + 1 }, (_, i) => i * 10);
  const every10mm = (colour: string) => `repeating-linear-gradient(to right, ${colour} 0, ${colour} 1px, transparent 1px, transparent ${1000 / end}%)`;
  const photographed = rows.filter(([organism]) => plates[organism]);
  const columns = "grid grid-cols-[minmax(0,6.5rem)_1fr_3.25rem] sm:grid-cols-[8rem_1fr_3.75rem] items-center gap-x-4";
  const dim = (organism: string) => (hot && hot !== organism ? "opacity-35" : "");

  return (
    <div ref={ref} className="grid items-center gap-x-14 gap-y-10 lg:grid-cols-12">
      {photographed.length > 0 && (
        <ul className={`grid gap-x-5 gap-y-6 lg:col-span-5 ${photographed.length > 2 ? "grid-cols-3" : "max-w-md grid-cols-2"}`}>
          {photographed.map(([organism, mm]) => (
            <li key={organism} onMouseEnter={() => setHot(organism)} onMouseLeave={() => setHot(null)} className={`transition-opacity duration-300 ${dim(organism)}`}>
              <figure>
                <div className={`relative aspect-square overflow-hidden rounded-full ring-2 transition-shadow duration-300 ${hot === organism ? "ring-cl-orange" : "ring-white/25"}`}>
                  <Image src={plates[organism]} alt={plateAlt.replace("{organism}", organism)} fill sizes="(min-width: 1024px) 200px, 33vw" className="scale-[1.03] object-cover" />
                </div>
                <figcaption className="mt-3 text-center leading-tight">
                  <i className="whitespace-nowrap text-sm text-white/85 sm:text-base">{organism}</i>
                  <span className="mt-1 block font-display font-bold text-white tabular-nums">{mm} mm</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}

      <div className={photographed.length > 0 ? "lg:col-span-7" : "max-w-3xl lg:col-span-12"}>
        <ul role="list">
          {rows.map(([organism, mm], i) => (
            <li key={organism} onMouseEnter={() => setHot(organism)} onMouseLeave={() => setHot(null)} className={`${columns} py-2.5 transition-opacity duration-300 ${dim(organism)}`}>
              <i className="text-white/90">{organism}</i>
              <div className="relative h-4 overflow-hidden rounded-[3px] bg-white/10" style={{ backgroundImage: every10mm("rgb(255 255 255 / 0.3)") }}>
                <div className={`absolute inset-y-0 left-0 bg-cl-orange ${grow}`} style={{ width: empty ? 0 : `${(Number(mm) / end) * 100}%`, transitionDelay: `${i * 70}ms` }} />
                <div aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: every10mm("rgb(10 39 72 / 0.45)") }} />
              </div>
              <span className="text-right font-display font-bold tabular-nums">
                {mm}
                <span className="font-sans text-sm font-medium text-white/70"> mm</span>
              </span>
            </li>
          ))}
        </ul>
        {/* The ruler's numbers, under the bars */}
        <div aria-hidden="true" className={`${columns} mt-1 text-xs text-white/70 tabular-nums`}>
          <span />
          <div className="relative h-4">
            {ticks.map((tick) => (
              <span key={tick} className={`absolute top-0 ${tick === 0 ? "" : tick === end ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${(tick / end) * 100}%` }}>
                {tick}
              </span>
            ))}
          </div>
          <span className="text-right">mm</span>
        </div>
      </div>
    </div>
  );
}

const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Control against product for each measure, as bars drawn from zero. */
export function TrialCharts({ results, name, control, note }: { results: TrialResult[]; name: string; control: string; note: string }) {
  const [ref, empty] = useGrow<HTMLDivElement>();
  return (
    <div ref={ref}>
      <ul className="grid gap-5 md:grid-cols-3">
        {results.map((result, i) => {
          const top = Math.max(result.control, result.treated);
          return (
            <li key={result.measure} className="flex flex-col rounded-2xl bg-white/[0.06] p-6 ring-1 ring-white/15">
              <p className="font-display text-[2.5rem] font-bold leading-none tracking-[-0.02em] text-white tabular-nums">{result.change}</p>
              <h4 className="mt-3 font-semibold leading-snug text-white">
                {result.measure} <span className="font-normal text-white/70">({result.unit})</span>
              </h4>
              {/* One grid for both rows, so the bars start together however long the labels are in a language. */}
              <dl className="mt-6 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3">
                {(
                  [
                    [control, result.control, "bg-white/50"],
                    [name, result.treated, "bg-cl-orange"],
                  ] as const
                ).map(([label, value, colour]) => (
                  <div key={label} className="contents">
                    <dt className="max-w-[8.5rem] truncate text-sm text-white/85">{label}</dt>
                    <dd className="contents">
                      <span aria-hidden="true" className="h-3 overflow-hidden rounded-[3px] bg-white/10">
                        <span className={`block h-full ${colour} ${grow}`} style={{ width: empty ? 0 : `${(value / top) * 100}%`, transitionDelay: `${i * 120}ms` }} />
                      </span>
                      <span className="min-w-[2.75rem] text-right font-bold tabular-nums">{number(value)}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-auto pt-5 text-sm text-white/70 tabular-nums">{result.p ?? " "}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-white/70">{note}</p>
    </div>
  );
}
