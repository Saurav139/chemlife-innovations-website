"use client";

import { useId, useState } from "react";
import { amount, type Dose } from "@/lib/productDosing";

// How much of the product a batch needs, from the inclusion rate on the page: a feed mill enters its tonnes,
// a farm its birds or litres of water. It only multiplies the page's own rate; it gives no advice of its own.

export interface CalculatorLabels {
  title: string;
  help: string;
  needs: string;
  ofProduct: string;
  perDay: string;
  basis: string;
  /** The rates' names, in the order of `dose.rates`. */
  rates: string[];
}

/** `wide` sets the answer beside the question on a desktop, for a calculator that has a row to itself. */
export default function DoseCalculator({ dose, labels, wide = false }: { dose: Dose; labels: CalculatorLabels; wide?: boolean }) {
  const id = useId();
  const [quantity, setQuantity] = useState(String(dose.start));
  const [chosen, setChosen] = useState(0);
  const rate = dose.rates[chosen];
  const batches = Number(quantity) / dose.per;
  const valid = quantity.trim() !== "" && Number.isFinite(batches) && batches > 0;

  return (
    <div className={`rounded-3xl bg-cl-blue-tint p-6 md:p-8 ${wide ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-center lg:gap-x-12 lg:px-10" : ""}`}>
      <div>
        <h3 className="font-display text-xl font-bold tracking-[-0.01em] text-cl-blue">{labels.title}</h3>
        <p className="mt-1.5 text-cl-charcoal/80">{labels.help}</p>

        {dose.rates.length > 1 && (
          <div role="group" aria-label={labels.title} className="mt-5 flex flex-wrap gap-2">
            {dose.rates.map((option, i) => (
              <button
                key={labels.rates[i]}
                type="button"
                aria-pressed={chosen === i}
                onClick={() => setChosen(i)}
                className={`min-h-11 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors ${
                  chosen === i ? "bg-cl-blue text-white" : "bg-white text-cl-blue ring-1 ring-inset ring-cl-blue/25 hover:ring-cl-blue"
                }`}
              >
                {labels.rates[i]}
              </button>
            ))}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="min-h-12 w-32 rounded-xl border border-cl-blue/30 bg-white px-4 font-display text-xl font-bold text-cl-blue tabular-nums focus-visible:border-cl-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cl-blue"
          />
          <label htmlFor={id} className="font-semibold text-cl-charcoal">
            {labels.basis}
          </label>
        </div>
      </div>

      <p aria-live="polite" className={`mt-6 border-t border-cl-blue/15 pt-5 ${wide ? "lg:mt-0 lg:border-l lg:border-t-0 lg:py-2 lg:pl-12" : ""}`}>
        <span className="block text-sm font-semibold text-cl-charcoal/75">{labels.needs}</span>
        <span className="block font-display text-[2.5rem] font-bold leading-[1.1] tracking-[-0.02em] text-cl-orange-aa tabular-nums md:text-5xl">
          {valid ? amount(batches * rate.min, batches * rate.max, dose.unit) : "—"}
        </span>
        <span className="mt-1 block text-cl-charcoal/85">
          {labels.ofProduct}
          {dose.daily ? ` ${labels.perDay}` : ""}
        </span>
      </p>
    </div>
  );
}
