"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { VariantProvider } from "@/context/VariantContext";
import SiteSearch from "@/components/SiteSearch";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { APPLICATION_EMAIL_PATTERN, APPLICATION_LIMITS, RESUME_ACCEPT, RESUME_MAX_BYTES, hasResumeExtension, type ApplicationErrorCode } from "@/lib/careers";
import { CONTACT_EMAIL } from "@/lib/contact";
import { useHref, useLocale, useT } from "@/i18n/LocaleProvider";
import { fill, useOpenRoles, type CareersProps } from "../../roles";

// The application form for one internship, in three steps: the form (with the résumé and the CAPTCHA), then the
// 4-digit code emailed to the applicant, then "sent". /api/careers keeps the application for the dashboard
// (/admin/careers) once the code is right; nothing opens on the visitor's side.

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

type SubmitError = ApplicationErrorCode | "network";
type Step = "form" | "code" | "sent";
const CODE_LENGTH = 4;
/** How long a half-finished application is remembered in this browser tab: as long as a new code can be asked for. */
const REMEMBER_MS = 30 * 60_000;

/** Posts one step to /api/careers. Returns the response body, or the reason it failed. */
async function post(fields: Record<string, string | File>): Promise<{ data?: Record<string, unknown>; error?: SubmitError; left?: number }> {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  try {
    const res = await fetch("/api/careers", { method: "POST", body, signal: AbortSignal.timeout(180_000) });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { data };
    // A server in front of the site may refuse a large file before the site sees it.
    return { error: typeof data?.error === "string" ? data.error : res.status === 413 ? "resume_size" : "send_failed", left: data?.left };
  } catch {
    return { error: "network" };
  }
}
interface FieldErrors {
  name?: string;
  email?: string;
  resume?: string;
}

const fieldLabel = "block text-xs font-bold text-brand-navy uppercase tracking-wider mb-2";
const fieldBox = (invalid?: string) =>
  `w-full bg-white border ${invalid ? "border-red-600" : "border-gray-250"} rounded-xl px-4 py-3 text-base text-brand-navy placeholder:text-gray-400 focus:outline-none focus:border-teal-aa transition-colors`;
const fieldError = "text-red-600 text-xs mt-1.5 font-medium";
const optional = "font-medium normal-case tracking-normal text-gray-500";

export default function ApplyView({ roleId, ...careers }: CareersProps & { roleId: string }) {
  const messages = useT();
  const t = messages.careers;
  const shared = messages.contact;
  const locale = useLocale();
  const href = useHref();
  // Undefined when the internship is closed: the page then says so instead of showing the form.
  const role = useOpenRoles(careers).find((item) => item.id === roleId);
  const backToRoles = `${href("/careers")}#open-internships`;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [resume, setResume] = useState<File | null>(null);
  // Goes up after each application that's sent, which gives the form a new, empty file picker.
  const [pickerKey, setPickerKey] = useState(0);
  const [reference, setReference] = useState(""); // Spam trap: people never see it, bots fill it in.
  const [errors, setErrors] = useState<FieldErrors>({});
  const [step, setStep] = useState<Step>("form");
  const [busy, setBusy] = useState<"submit" | "resend" | null>(null);
  const [submitError, setSubmitError] = useState<{ code: SubmitError; left?: number } | null>(null);
  // The signed challenge from /api/careers and the code the applicant types.
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [codeMissing, setCodeMissing] = useState(false);
  const [resent, setResent] = useState(false);
  const codeField = useRef<HTMLInputElement>(null);
  // The application that went through, for the thank-you.
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captcha = useRef<TurnstileHandle>(null);
  const form = useRef<HTMLFormElement>(null);
  const sentCard = useRef<HTMLDivElement>(null);

  // Fetching the code means leaving for the mail app, and a phone may reload this tab meanwhile. What was typed, and
  // the code step, are remembered in the tab until the application is sent; only the résumé has to be chosen again.
  const storageKey = `careers-application:${roleId}`;
  const [restored, setRestored] = useState(false);
  // True when the tab came back at the code step without its résumé, which then has to be chosen again.
  const [askResume, setAskResume] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      if (saved && typeof saved === "object" && Date.now() - saved.at < REMEMBER_MS) {
        setName(String(saved.name ?? ""));
        setEmail(String(saved.email ?? ""));
        setPhone(String(saved.phone ?? ""));
        setMessage(String(saved.message ?? ""));
        if (saved.step === "code" && typeof saved.challenge === "string" && saved.challenge) {
          setChallenge(saved.challenge);
          setStep("code");
          setAskResume(true);
        }
      }
    } catch {
      // Private browsing can refuse storage: the form simply starts empty.
    }
    setRestored(true);
  }, [storageKey]);
  useEffect(() => {
    if (!restored) return;
    try {
      if (step === "sent") sessionStorage.removeItem(storageKey);
      else sessionStorage.setItem(storageKey, JSON.stringify({ name, email, phone, message, step, challenge: step === "code" ? challenge : "", at: Date.now() }));
    } catch {
      // Nothing is remembered; the form still works.
    }
  }, [restored, storageKey, name, email, phone, message, step, challenge]);

  // Each step replaces the last: take the keyboard (and a screen reader) to the new one.
  const lastStep = useRef<Step>("form");
  useEffect(() => {
    if (step === "sent") sentCard.current?.focus({ preventScroll: true });
    if (step === "code") codeField.current?.focus({ preventScroll: true });
    if (step === "form" && lastStep.current === "code") document.getElementById("apply-name")?.focus();
    lastStep.current = step;
  }, [step]);

  const resumeProblem = (file: File | null) =>
    !file ? t.errors.resume
    : !hasResumeExtension(file.name) ? t.errors.resumeType
    : file.size > RESUME_MAX_BYTES ? t.errors.resumeSize
    : undefined;

  const chooseResume = (file: File | null) => {
    setResume(file);
    setErrors((prev) => ({ ...prev, resume: file ? resumeProblem(file) : undefined }));
  };

  // Step 1: the form and the résumé go to /api/careers, which checks them and emails the applicant a code.
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const found: FieldErrors = {
      name: name.trim() ? undefined : shared.errors.name,
      email: !email.trim() ? shared.errors.email : APPLICATION_EMAIL_PATTERN.test(email.trim()) ? undefined : shared.errors.emailInvalid,
      resume: resumeProblem(resume),
    };
    setErrors(found);
    const firstWrong = (["name", "email", "resume"] as const).find((key) => found[key]);
    if (firstWrong) {
      form.current?.querySelector<HTMLElement>(`#apply-${firstWrong}`)?.focus();
      return;
    }
    if (!captchaToken || !resume) return;

    setBusy("submit");
    setSubmitError(null);
    const { data, error } = await post({ action: "start", role: roleId, name, email, phone, message, reference, locale, turnstileToken: captchaToken, resume });
    setBusy(null);
    // CAPTCHA tokens work once, so ask for a new one whatever happened.
    captcha.current?.reset();
    if (error) return setSubmitError({ code: error });
    // The widget leaves the page with the form, and makes a new token if the applicant comes back to it.
    setCaptchaToken(null);
    setChallenge(String(data?.challenge ?? ""));
    setCode("");
    setCodeMissing(false);
    setResent(false);
    setStep("code");
    window.scrollTo({ top: 0 });
  };

  // Step 2: the right code, with the same résumé again, saves the application.
  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (code.length !== CODE_LENGTH) {
      setCodeMissing(true);
      return codeField.current?.focus();
    }
    // After the tab was reloaded the résumé has to be chosen again; it must be the same file.
    const problem = resumeProblem(resume);
    if (problem || !resume) {
      setErrors((prev) => ({ ...prev, resume: problem }));
      return document.getElementById("apply-resume")?.focus();
    }
    setBusy("submit");
    setSubmitError(null);
    setResent(false);
    const { error, left } = await post({ action: "verify", challenge, code, resume });
    setBusy(null);
    if (error) {
      setSubmitError({ code: error, left });
      return codeField.current?.select();
    }
    setSent({ name: name.trim(), email: email.trim() });
    setMessage("");
    setResume(null);
    setPickerKey((key) => key + 1);
    setStep("sent");
    window.scrollTo({ top: 0 });
  };

  const resendCode = async () => {
    setBusy("resend");
    setSubmitError(null);
    setResent(false);
    const { data, error } = await post({ action: "resend", challenge });
    setBusy(null);
    if (error) {
      // Too long since the form was sent for another code: back to the form, which sends a fresh one.
      if (error === "code_expired") setStep("form");
      return setSubmitError({ code: error });
    }
    setChallenge(String(data?.challenge ?? ""));
    setCode("");
    setResent(true);
    codeField.current?.focus();
  };

  const backToForm = () => {
    setSubmitError(null);
    setStep("form");
  };

  const errorText: Record<SubmitError, string> = {
    invalid: shared.submitErrors.invalid,
    closed: t.submitErrors.closed,
    resume_type: t.errors.resumeType,
    resume_size: t.errors.resumeSize,
    captcha: shared.submitErrors.captcha,
    rate_limited: t.submitErrors.rate_limited,
    unavailable: t.submitErrors.unavailable,
    send_failed: t.submitErrors.send_failed,
    network: shared.submitErrors.network,
    code_wrong: t.codeErrors.wrong,
    code_expired: t.codeErrors.expired,
    code_attempts: t.codeErrors.attempts,
  };
  // When the form itself can't help, the visitor can still email their résumé.
  const emailInstead = fill(t.fallback, {
    address: <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold underline underline-offset-2 break-all">{CONTACT_EMAIL}</a>,
  });
  const shownError: SubmitError | null = submitError?.code ?? (TURNSTILE_SITE_KEY ? null : "unavailable");
  const errorBox = shownError && (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <p className="font-semibold">
        {shownError === "code_wrong" ? fill(t.codeErrors.wrong, { left: submitError?.left ?? 1 }) : errorText[shownError]}
      </p>
      {(["rate_limited", "unavailable", "send_failed", "network"] as SubmitError[]).includes(shownError) && <p className="mt-1">{emailInstead}</p>}
    </div>
  );
  const spinner = (
    <svg aria-hidden="true" className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  );
  const resumePicker = (
      <div>
        <span id="apply-resume-label" className={fieldLabel}>{t.resume}</span>
        {/* The browser's own picker is kept for the keyboard and screen readers but not shown: its "Choose
            file" text comes in the browser's language, not the page's. The button beside it opens it. */}
        <div className={`flex items-center gap-3 rounded-xl border ${errors.resume ? "border-red-600" : "border-gray-250"} bg-white p-2 focus-within:border-teal-aa transition-colors`}>
          <input
            key={pickerKey}
            type="file"
            id="apply-resume"
            accept={RESUME_ACCEPT}
            onChange={(e) => chooseResume(e.target.files?.[0] ?? null)}
            aria-labelledby="apply-resume-label"
            aria-invalid={errors.resume ? true : undefined}
            aria-describedby={errors.resume ? "apply-resume-error" : "apply-resume-hint"}
            className="peer sr-only"
          />
          <label
            htmlFor="apply-resume"
            className="shrink-0 cursor-pointer rounded-lg bg-teal-50 hover:bg-teal-100 px-4 py-2 text-sm font-semibold text-brand-navy transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-teal-aa"
          >
            {t.chooseFile}
          </label>
          {resume && (
            <>
              <span className="min-w-0 flex-1 truncate text-sm text-gray-700">
                {resume.name} <span className="text-gray-500">({resume.size < 1024 * 1024 ? `${Math.max(1, Math.round(resume.size / 1024))} KB` : `${(resume.size / 1024 / 1024).toFixed(1)} MB`})</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  chooseResume(null);
                  setPickerKey((key) => key + 1);
                }}
                className="shrink-0 px-2 py-1 text-sm font-semibold text-gray-600 underline underline-offset-2 hover:text-brand-navy cursor-pointer"
              >
                {t.removeFile}
              </button>
            </>
          )}
        </div>
        {errors.resume
          ? <p id="apply-resume-error" className={fieldError}>{errors.resume}</p>
          : <p id="apply-resume-hint" className="text-xs text-gray-500 mt-1.5">{t.resumeHint}</p>}
      </div>
  );
  const sendButton = "w-full md:w-auto shrink-0 px-10 py-3.5 rounded-full bg-brand-orange-aa hover:bg-brand-orange-aa-hover text-white font-bold text-base shadow-sm transition-colors cursor-pointer flex items-center justify-center disabled:bg-slate-400 disabled:cursor-default";
  const textButton = "font-semibold text-teal-aa underline underline-offset-4 hover:text-brand-navy cursor-pointer disabled:opacity-60";

  const backLink = (className: string) => (
    <Link href={backToRoles} className={className}>
      <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
      {t.openTitle}
    </Link>
  );
  const card = "max-w-2xl mx-auto bg-white border border-gray-200 rounded-3xl shadow-sm p-6 sm:p-8 md:p-10";

  return (
    <VariantProvider>
      <Header over="band" />

      <main id="main" tabIndex={-1} className="bg-gray-50 min-h-screen text-brand-navy">
        <section className="bg-brand-navy text-white pt-40 md:pt-44 pb-24 md:pb-28">
          <div className="max-w-2xl mx-auto px-6">
            {backLink("inline-flex items-center gap-2 text-sm font-semibold text-white/80 hover:text-white mb-5")}
            {role ? (
              <>
                <span className="text-teal-aa-light text-sm font-semibold tracking-widest uppercase block mb-2">{t.apply}</span>
                <h1 className="font-heading text-3xl md:text-4xl font-bold leading-tight text-white">{role.title}</h1>
                <p className="text-white/75 text-sm md:text-base mt-2">{role.department} • {t.location}</p>
              </>
            ) : (
              <h1 className="font-heading text-2xl md:text-3xl font-bold leading-tight text-white">{t.closedTitle}</h1>
            )}
          </div>
        </section>

        <div className="px-6 -mt-14 md:-mt-16 pb-16 md:pb-24">
          {!role ? (
            <div className={`${card} text-center`}>
              <p className="text-gray-600 text-base mb-6">{t.closedText}</p>
              {backLink("inline-flex items-center gap-2 rounded-full bg-brand-orange-aa hover:bg-brand-orange-aa-hover px-7 py-3.5 text-sm font-bold text-white shadow transition-colors")}
            </div>
          ) : step === "sent" && sent ? (
            <div ref={sentCard} tabIndex={-1} role="status" className={`${card} text-center focus:outline-none`}>
              <div className="w-14 h-14 rounded-full bg-teal-50 text-teal-aa flex items-center justify-center mx-auto mb-4">
                <svg aria-hidden="true" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <path d="M20 6L9 17l-5-5" />
                </svg>
              </div>
              <h2 className="font-heading text-2xl font-bold text-brand-navy mb-2">{t.sentTitle}</h2>
              <p className="text-gray-600 text-base leading-relaxed">
                {fill(t.sentText, {
                  name: sent.name,
                  role: <strong className="font-semibold text-brand-navy">{role.title}</strong>,
                  email: <strong className="font-semibold text-brand-navy break-all">{sent.email}</strong>,
                })}
              </p>
              <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-4">
                {backLink("inline-flex items-center gap-2 rounded-full bg-brand-navy hover:bg-teal-aa px-7 py-3.5 text-sm font-bold text-white transition-colors")}
                <button
                  type="button"
                  onClick={() => setStep("form")}
                  className="font-semibold text-sm text-teal-aa underline underline-offset-4 hover:text-brand-navy cursor-pointer"
                >
                  {t.applyAgain}
                </button>
              </div>
            </div>
          ) : step === "code" ? (
            <form onSubmit={submitCode} noValidate className={`${card} space-y-5`}>
              <div>
                <h2 className="font-heading text-2xl font-bold text-brand-navy mb-2">{t.codeTitle}</h2>
                <p className="text-gray-600 text-sm leading-relaxed">
                  {fill(t.codeText, { email: <strong className="font-semibold text-brand-navy break-all">{email.trim()}</strong> })}
                </p>
              </div>

              <div>
                <label htmlFor="apply-code" className={fieldLabel}>{t.codeLabel}</label>
                <input
                  ref={(el) => {
                    codeField.current = el;
                  }}
                  autoFocus
                  type="text"
                  id="apply-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={CODE_LENGTH}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH));
                    setCodeMissing(false);
                  }}
                  aria-invalid={codeMissing ? true : undefined}
                  aria-describedby={codeMissing ? "apply-code-error" : undefined}
                  className={`w-40 bg-white border ${codeMissing ? "border-red-600" : "border-gray-250"} rounded-xl px-4 py-3 text-2xl font-bold tracking-[0.5em] text-center text-brand-navy focus:outline-none focus:border-teal-aa transition-colors`}
                />
                {codeMissing && <p id="apply-code-error" className={fieldError}>{t.codeErrors.empty}</p>}
              </div>

              {/* Only after this tab was reloaded: the résumé couldn't be remembered, so it's asked for again. */}
              {askResume && resumePicker}

              {errorBox}
              <p role="status" className="text-sm font-semibold text-teal-aa empty:hidden">{resent ? t.resent : ""}</p>

              <button type="submit" disabled={busy !== null} className={sendButton}>
                {busy === "submit" ? <>{spinner}{t.sending}</> : t.verify}
              </button>
              <p className="text-sm text-gray-500">
                {fill(t.resendPrompt, {
                  resend: (
                    <button type="button" onClick={resendCode} disabled={busy !== null} className={textButton}>
                      {t.resendLink}
                    </button>
                  ),
                })}
              </p>
              <button type="button" onClick={backToForm} disabled={busy !== null} className={`${textButton} text-sm`}>
                {t.changeEmail}
              </button>
            </form>
          ) : (
            <form ref={form} onSubmit={submit} noValidate className={`${card} space-y-5`}>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="apply-name" className={fieldLabel}>{t.fullName}</label>
                  <input
                    type="text"
                    id="apply-name"
                    autoComplete="name"
                    maxLength={APPLICATION_LIMITS.name}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    placeholder={t.namePlaceholder}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={errors.name ? "apply-name-error" : undefined}
                    className={fieldBox(errors.name)}
                  />
                  {errors.name && <p id="apply-name-error" className={fieldError}>{errors.name}</p>}
                </div>

                <div>
                  <label htmlFor="apply-email" className={fieldLabel}>{t.email}</label>
                  <input
                    type="email"
                    id="apply-email"
                    autoComplete="email"
                    maxLength={APPLICATION_LIMITS.email}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    placeholder={t.emailPlaceholder}
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? "apply-email-error" : undefined}
                    className={fieldBox(errors.email)}
                  />
                  {errors.email && <p id="apply-email-error" className={fieldError}>{errors.email}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="apply-phone" className={fieldLabel}>
                  {shared.phone} <span className={optional}>{shared.optional}</span>
                </label>
                <input
                  type="tel"
                  id="apply-phone"
                  autoComplete="tel"
                  maxLength={APPLICATION_LIMITS.phone}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={fieldBox()}
                />
              </div>

              {resumePicker}

              <div>
                <label htmlFor="apply-message" className={fieldLabel}>
                  {shared.message} <span className={optional}>{shared.optional}</span>
                </label>
                <textarea
                  id="apply-message"
                  rows={4}
                  maxLength={APPLICATION_LIMITS.message}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={`block ${fieldBox()}`}
                />
              </div>

              {/* Spam trap: hidden from people and screen readers, so only bots fill it in. */}
              <div aria-hidden="true" className="absolute -left-[10000px] top-auto w-px h-px overflow-hidden">
                <label htmlFor="apply-reference">Leave this field empty</label>
                <input type="text" id="apply-reference" tabIndex={-1} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>

              {/* CAPTCHA (Cloudflare Turnstile): takes up no room unless Cloudflare asks the visitor to tick a box. */}
              {TURNSTILE_SITE_KEY && <Turnstile ref={captcha} siteKey={TURNSTILE_SITE_KEY} language={locale} onToken={setCaptchaToken} />}

              {errorBox}

              <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5 pt-1">
                <button type="submit" disabled={busy !== null || !captchaToken} className={sendButton}>
                  {busy ? <>{spinner}{t.sending}</> : t.send}
                </button>
                <p className="text-xs text-gray-500" aria-live="polite">
                  {TURNSTILE_SITE_KEY && !captchaToken && !busy ? shared.captchaPending : t.codeHint}
                </p>
              </div>
              <p className="text-xs text-gray-500 border-t border-gray-100 pt-4">
                {t.privacy}{" "}
                <Link href={href("/privacy")} className="font-semibold underline underline-offset-2 hover:text-brand-navy">{messages.footer.privacy}</Link>
              </p>
            </form>
          )}
        </div>
      </main>

      <Footer />
      <SiteSearch />
    </VariantProvider>
  );
}
