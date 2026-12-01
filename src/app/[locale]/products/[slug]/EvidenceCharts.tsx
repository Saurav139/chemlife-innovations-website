"use client";

import { useEffect, useRef, useState } from "react";
import type { TrialResult } from "@/lib/productEvidence";

// The two figures in the Evidence section, both drawn from the data sheet's own numbers: the in-vitro zones of
// inhibition on a millimetre scale, and the in-vivo results as control against product. They sit on the dark
// blue band, in the brand's colours only: orange for the product, white for everything else.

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
const label = "font-display text-xs font-bold uppercase tracking-[0.16em] text-white/70";

/**
 * Zones of inhibition as a ruled table: each organism, a fine line drawn to its zone on a scale marked every
 * 10 mm, and the figure. The line ends in a dot, so the eye lands on the measurement, not on a block of colour.
 */
export function ZoneChart({ rows, organism, zone }: { rows: readonly Row[]; organism: string; zone: string }) {
  const [ref, empty] = useGrow<HTMLTableElement>();
  const end = Math.ceil(Math.max(...rows.map(([, mm]) => Number(mm))) / 10) * 10;
  const ticks = Array.from({ length: end / 10 + 1 }, (_, i) => i * 10);

  return (
    <table ref={ref} className="w-full border-collapse text-left">
      <thead>
        <tr>
          <th scope="col" className={`${label} pb-4 pr-6`}>{organism}</th>
          <th scope="col" colSpan={2} className={`${label} pb-4 text-right`}>{zone}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, mm], i) => (
          <tr key={name} className="border-t border-white/[0.12]">
            <th scope="row" className="w-px whitespace-nowrap py-5 pr-5 text-[1.0625rem] font-normal italic text-white/90 sm:pr-8">{name}</th>
            <td className="py-5">
              <div aria-hidden="true" className="relative h-[3px] rounded-full bg-white/[0.14]">
                <div className={`absolute inset-y-0 left-0 rounded-full bg-cl-orange ${grow}`} style={{ width: empty ? 0 : `${(Number(mm) / end) * 100}%`, transitionDelay: `${i * 70}ms` }}>
                  <span className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full bg-cl-orange ring-4 ring-cl-blue-deep" />
                </div>
              </div>
            </td>
            <td className="w-px whitespace-nowrap py-5 pl-5 text-right font-display text-2xl font-bold leading-none text-white tabular-nums sm:pl-8">
              {mm}
              <span className="ml-1 font-sans text-sm font-medium text-white/70">mm</span>
            </td>
          </tr>
        ))}
      </tbody>
      {/* The scale's numbers, under the lines */}
      <tfoot aria-hidden="true">
        <tr className="border-t border-white/[0.12]">
          <td />
          <td className="pt-3">
            <div className="relative h-4 text-xs text-white/65 tabular-nums">
              {/* On a phone the scale is short: only its two ends are numbered. */}
              {ticks.map((tick) => (
                <span key={tick} className={`absolute top-0 ${tick === 0 ? "" : tick === end ? "-translate-x-full" : "hidden -translate-x-1/2 sm:block"}`} style={{ left: `${(tick / end) * 100}%` }}>
                  {tick}
                </span>
              ))}
            </div>
          </td>
          <td />
        </tr>
      </tfoot>
    </table>
  );
}

const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Control against product for each measure, as fine bars drawn from zero. */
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
                ).map(([title, value, colour]) => (
                  <div key={title} className="contents">
                    <dt className="max-w-[8.5rem] truncate text-sm text-white/85">{title}</dt>
                    <dd className="contents">
                      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/[0.14]">
                        <span className={`block h-full rounded-full ${colour} ${grow}`} style={{ width: empty ? 0 : `${(value / top) * 100}%`, transitionDelay: `${i * 120}ms` }} />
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
