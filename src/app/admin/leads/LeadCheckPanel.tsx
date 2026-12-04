"use client";

import { useEffect, useState } from "react";
import { productPath } from "@/lib/catalog";
import { CONFIDENCE_LABEL, TIER_LABEL, VERIFICATION_LABEL, checkInProgress, replyAdvised, type Tier, type Verification } from "@/lib/leadCheck";
import type { ContactLead } from "@/lib/leads";

// The lead check on a contact message's card: who the sender is, how good a lead it is, and the reply Claude
// drafted. The team reads it, edits the draft and sends it themselves; nothing here emails the visitor.

const TIER_STYLE: Record<Tier, string> = {
  hot: "bg-emerald-600 text-white",
  warm: "bg-amber-100 text-amber-900",
  cold: "bg-sky-100 text-sky-900",
  disqualify: "bg-slate-200 text-slate-700",
};
const VERIFICATION_STYLE: Record<Verification, string> = {
  verified: "bg-emerald-50 text-emerald-800",
  unverified: "bg-amber-50 text-amber-900",
  suspicious: "bg-red-50 text-red-800",
  spam: "bg-red-50 text-red-800",
};
const PILL = "rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap";
const LINK = "inline-flex items-center min-h-9 px-3 rounded-full text-sm font-semibold transition-colors cursor-pointer text-teal-aa hover:bg-teal-50 disabled:opacity-50 disabled:cursor-default";
const HEADING = "text-xs font-semibold uppercase tracking-wide text-slate-500";

export default function LeadCheckPanel({ lead, available, onCheck, onRefresh }: {
  lead: ContactLead;
  /** False when the site has no ANTHROPIC_API_KEY: earlier checks still show, new ones can't be started. */
  available: boolean;
  onCheck: () => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const check = lead.check;
  const result = check?.result ?? null;
  const running = checkInProgress(check);
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);

  // A new message is checked in the background, and a missed check is made up when this page opens: look once
  // more shortly after, so the spinner appears without a reload.
  const waiting = !check && available && Date.now() - Date.parse(lead.createdAt) < 3 * 86_400_000;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(onRefresh, 6000);
    return () => clearTimeout(timer);
  }, [waiting, onRefresh]);

  // While a check runs, ask for the message again every few seconds.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(onRefresh, 5000);
    return () => clearInterval(timer);
  }, [running, onRefresh]);

  if (!check && !available) return null;

  async function start() {
    setStarting(true);
    await onCheck();
    setStarting(false);
  }

  async function copy() {
    if (!result) return;
    await navigator.clipboard.writeText(result.replyEmail).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  // A check cut off by a server restart still says "checking"; after ten minutes it can be started again.
  const stalled = check?.status === "checking" && !running;
  const reply = result && replyAdvised(result);
  const company = result && result.company && result.company !== "Unknown" ? result.company : "";

  return (
    <section aria-label="Lead check" className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className={HEADING}>Lead check</span>
        {result && (
          <>
            <span className={`${PILL} ${TIER_STYLE[result.tier]}`}>{result.score}/10 · {TIER_LABEL[result.tier]}</span>
            <span className={`${PILL} ${VERIFICATION_STYLE[result.verification]}`}>{VERIFICATION_LABEL[result.verification]}</span>
            {company && <span className="text-sm font-semibold text-slate-700">{company}</span>}
          </>
        )}
        {running && (
          <span role="status" className="inline-flex items-center gap-2 text-sm text-slate-600">
            <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border-2 border-teal-aa border-r-transparent animate-spin motion-reduce:animate-none" />
            Looking up the sender. This takes a minute or two.
          </span>
        )}
        {!check && <span className="text-sm text-slate-500">Not checked yet.</span>}
        <span className="ml-auto flex items-center">
          {result && (
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={LINK}>
              {open ? "Hide details" : "Show details"}
            </button>
          )}
          {available && !running && (
            <button type="button" onClick={start} disabled={starting} className={LINK}>
              {starting ? "Starting…" : check ? "Check again" : "Check this lead"}
            </button>
          )}
        </span>
      </div>

      {result?.nextStep && !running && (
        <p className="mt-1.5 text-[15px] leading-snug text-slate-800 break-words">
          <span className="font-bold">Next step: </span>
          {result.nextStep}
        </p>
      )}

      {(check?.status === "failed" || stalled) && (
        <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {stalled ? "The check was interrupted. Start it again." : `The check didn't finish. ${check.error}`}
        </p>
      )}

      {result && open && (
        <div className="mt-3 grid gap-4 border-t border-slate-200 pt-3 lg:grid-cols-2">
          <div className="space-y-3 min-w-0">
            <Block title="What was checked" text={result.verificationNotes} />
            <Block title="Why this score" text={result.reason} />
            {result.confidence && (
              <p className="text-sm text-slate-600">
                <span className="font-semibold">How well supported: </span>
                {CONFIDENCE_LABEL[result.confidence]}
              </p>
            )}
            <Block title="Company" text={result.companySummary} />
            <Block title="Recent news" text={result.recentNews} />
            {result.sources.length > 0 && (
              <div>
                <h4 className={HEADING}>Sources</h4>
                <ul className="mt-1 space-y-1 text-sm">
                  {result.sources.map((source) => (
                    <li key={source.url} className="break-words">
                      <a href={source.url} target="_blank" rel="noreferrer noopener" className="font-semibold text-teal-aa hover:underline">{source.title}</a>
                      <span className="text-slate-500"> · {host(source.url)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="space-y-3 min-w-0">
            {result.suggestedProducts.length > 0 && (
              <div>
                <h4 className={HEADING}>Products that fit</h4>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {result.suggestedProducts.map((name) => (
                    <li key={name}>
                      <a href={productPath(name)} target="_blank" rel="noreferrer" className="inline-block rounded-full border border-teal-aa/40 bg-white px-3 py-1 text-sm font-semibold text-teal-aa hover:bg-teal-50">
                        {name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.talkingPoints.length > 0 && (
              <div>
                <h4 className={HEADING}>Talking points</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-slate-700 break-words">
                  {result.talkingPoints.map((point, i) => <li key={i}>{point}</li>)}
                </ul>
              </div>
            )}
            <div className="rounded-xl border border-teal-aa/40 bg-white p-3">
              <h4 className={HEADING}>{reply ? "Drafted reply" : "Reply"}</h4>
              {reply && <p className="mt-1 font-bold break-words">Subject: {result.replySubject}</p>}
              <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-700">{result.replyEmail}</p>
              {reply && result.replyEnglish && (
                <details className="mt-2 rounded-lg bg-slate-50 px-3 py-2">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700">The draft in English</summary>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-700">{result.replyEnglish}</p>
                </details>
              )}
              {reply && (
                <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                  <button type="button" onClick={copy} className={LINK}>{copied ? "Copied" : "Copy reply"}</button>
                  <a
                    href={`mailto:${lead.email}?subject=${encodeURIComponent(result.replySubject)}&body=${encodeURIComponent(result.replyEmail)}`}
                    className={LINK}
                  >
                    Open in email app
                  </a>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Written by an AI model from public web pages on {new Date(check!.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
              Confirm anything important, and read the draft before sending it. Nothing has been sent to the visitor.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function Block({ title, text }: { title: string; text: string }) {
  if (!text) return null;
  return (
    <div>
      <h4 className={HEADING}>{title}</h4>
      <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-700">{text}</p>
    </div>
  );
}
