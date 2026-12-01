import { NextResponse, after } from "next/server";
import { RateLimiter, clientIp } from "@/lib/rateLimit";
import { verifyTurnstile } from "@/lib/turnstile";
import { emailTeam, emailVisitor } from "@/lib/teamEmail";
import { saveDossierDownload } from "@/lib/leads-store";
import { EMAIL_PATTERN } from "@/lib/contact";
import { DOSSIER_INTERESTS, DOSSIER_LIMITS, sheetsInterest, type DossierErrorCode, type DossierRequest } from "@/lib/dossier";
import { SHEET_KINDS, hasDataSheets, sheetsAvailable, standInsAllowed } from "@/lib/datasheets";
import { CODE_MINUTES, CodeTries, dossierSecret, issueChallenge, issueDownloadToken, readChallenge } from "@/lib/emailCode";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";

// Technical dossier requests, in three steps sent as `action`:
//   "start"  details + CAPTCHA → a 4-digit code is emailed to the visitor; the browser keeps the signed challenge
//   "resend" challenge → a new code to the same address
//   "verify" challenge + code → the details are emailed to the team (the contact form's inbox) and saved for the
//            leads dashboard, and the browser gets a download pass for /api/dossier/download
// Same protection as /api/contact (CAPTCHA, spam trap, rate limits), plus a cap on codes per address so the form
// can't be used to flood someone's inbox, and on wrong tries per code.
//
// With `product` in the details, the same steps hand out that product's Technical Data Sheet and Safety Data
// Sheet instead (the "Download the TDS and SDS" button on a product's page): the pass is for
// /api/datasheets/download, and the request is filed under the product.

const perHour = new RateLimiter(5, 3_600_000);
const perDay = new RateLimiter(20, 86_400_000);
const siteWide = new RateLimiter(200, 86_400_000);
const codesPerAddress = new RateLimiter(5, 3_600_000);
const verifyPerHour = new RateLimiter(30, 3_600_000);
// Wrong tries per code, and codes already used.
const tries = new CodeTries();

function fail(error: DossierErrorCode, status: number, extra?: { retryAfter?: number; left?: number }) {
  return NextResponse.json(
    { error, ...(extra?.left !== undefined ? { left: extra.left } : {}) },
    { status, headers: extra?.retryAfter ? { "Retry-After": String(extra.retryAfter) } : undefined },
  );
}

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
const text = (body: Record<string, unknown>, key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");

/** The details, cleaned up, or null if they're incomplete or too long. */
function parseDetails(body: Record<string, unknown>): DossierRequest | null {
  const form: DossierRequest = {
    name: oneLine(text(body, "name")),
    email: text(body, "email").trim(),
    company: oneLine(text(body, "company")),
    role: oneLine(text(body, "role")),
    country: oneLine(text(body, "country")),
    interest: text(body, "interest"),
    product: text(body, "product"),
  };
  const valid =
    form.name && form.company && form.country &&
    EMAIL_PATTERN.test(form.email) &&
    (form.interest === "" || (DOSSIER_INTERESTS as readonly string[]).includes(form.interest)) &&
    (form.product === "" || hasDataSheets(form.product!)) &&
    (Object.keys(DOSSIER_LIMITS) as (keyof typeof DOSSIER_LIMITS)[]).every((key) => form[key].length <= DOSSIER_LIMITS[key]);
  return valid ? form : null;
}

/** Emails a new code to the visitor, in their language. Returns the challenge for the browser, or an error response. */
async function sendCode(details: DossierRequest, locale: string, secret: Buffer) {
  const address = details.email.toLowerCase();
  const wait = codesPerAddress.retryAfter(address);
  if (wait) return fail("rate_limited", 429, { retryAfter: wait });

  const { code, challenge } = issueChallenge(details, locale, secret);
  const dossier = (await getMessages(isLocale(locale) ? locale : DEFAULT_LOCALE)).dossier;
  // The greeting and sign-off are the same; the lines between name the dossier, or the product's data sheets.
  const t = details.product ? { ...dossier.codeEmail, ...dossier.sheets.codeEmail } : dossier.codeEmail;
  const fill = (s: string) =>
    s.replaceAll("{name}", details.name).replaceAll("{code}", code).replaceAll("{minutes}", String(CODE_MINUTES)).replaceAll("{product}", details.product ?? "");
  // Locally, without a verified Resend domain, codes can't reach a real inbox: the dev server's log shows them instead.
  if (process.env.NODE_ENV === "development") console.info(`[dossier] code for ${details.email}: ${code}`);
  const sent = await emailVisitor(
    { to: details.email, subject: fill(t.subject), text: [t.greeting, t.body, t.ignore, "", t.signoff].map(fill).join("\n") },
    "dossier",
  );
  if (!sent) return fail("send_failed", 502);
  codesPerAddress.consume(address);
  return NextResponse.json({ ok: true, challenge });
}

export async function POST(request: Request) {
  const secret = dossierSecret();
  if (!process.env.RESEND_API_KEY || !process.env.TURNSTILE_SECRET_KEY || !secret) return fail("unavailable", 503);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("invalid", 400);
  const action = text(body, "action") || "start";
  const ip = clientIp(request);

  if (action === "verify") {
    if (ip && verifyPerHour.retryAfter(ip)) return fail("rate_limited", 429, { retryAfter: verifyPerHour.retryAfter(ip) });
    if (ip) verifyPerHour.consume(ip);
    const check = tries.check(text(body, "challenge"), text(body, "code").trim(), secret);
    if (!check.ok) return fail(check.error, check.status, { left: check.left });

    const d = check.data.details;
    const product = d.product ?? "";
    const lead = [
      product ? `New data sheet download from chemlifeinnovations.com: ${product}` : "New technical dossier request from chemlifeinnovations.com",
      product
        ? `The visitor confirmed their email address with a code and was given the Technical Data Sheet and Safety Data Sheet for ${product}.`
        : "The visitor confirmed their email address with a code and was given the dossier PDF.",
      "",
      `Name: ${d.name}`,
      `Email: ${d.email}`,
      `Company: ${d.company}`,
      `Role: ${d.role || "not given"}`,
      `Country: ${d.country}`,
      product ? `Product: ${product}` : `Interested in: ${d.interest || "not given"}`,
      "",
      `Reply to this email to answer ${d.name} directly.`,
    ].join("\n");
    const subject = product ? `[Website] TDS and SDS download, ${product}: ${d.name}, ${d.company}` : `[Website] Technical dossier request: ${d.name}, ${d.company}`;
    const sent = await emailTeam({ subject, text: lead, replyTo: d.email }, "dossier");
    if (!sent) return fail("send_failed", 502);
    check.use();
    // Kept for the leads dashboard (/admin/leads) after answering, so the database never holds up the download.
    after(() => saveDossierDownload(product ? { ...d, interest: sheetsInterest(product) } : d, check.data.locale));
    if (!product) return NextResponse.json({ ok: true, download: `/api/dossier/download?token=${issueDownloadToken(secret)}` });
    // Both sheets in one zip (a browser asks before a page's second download), and each on its own.
    const pass = `/api/datasheets/download?token=${issueDownloadToken(secret, Date.now(), product)}`;
    return NextResponse.json({ ok: true, download: pass, files: Object.fromEntries(SHEET_KINDS.map((kind) => [kind, `${pass}&file=${kind}`])) });
  }

  if (action === "resend") {
    const data = readChallenge(text(body, "challenge"), secret);
    if (!data) return fail("invalid", 400);
    const wait = (ip && (perHour.retryAfter(ip) || perDay.retryAfter(ip))) || siteWide.retryAfter("site");
    if (wait) return fail("rate_limited", 429, { retryAfter: wait });
    if (ip) {
      perHour.consume(ip);
      perDay.consume(ip);
    }
    siteWide.consume("site");
    return sendCode(data.details, data.locale, secret);
  }

  // "start"
  const details = parseDetails(body);
  if (!details) return fail("invalid", 400);
  // Bots fill in every field, including one people never see. Tell them it worked and send nothing.
  if (text(body, "website") !== "") return NextResponse.json({ ok: true, challenge: "" });
  // No code for data sheets that aren't on this server. Off the live site a stand-in is handed out instead, so
  // the download can be tried before the files are there (see src/lib/datasheets.ts).
  if (details.product && !(await sheetsAvailable(details.product, standInsAllowed(request.headers.get("host") ?? "")))) return fail("unavailable", 503);

  const wait = (ip && (perHour.retryAfter(ip) || perDay.retryAfter(ip))) || siteWide.retryAfter("site");
  if (wait) return fail("rate_limited", 429, { retryAfter: wait });
  // The CAPTCHA: nothing is sent unless Cloudflare confirms the token came from this visitor's widget.
  if (!(await verifyTurnstile(text(body, "turnstileToken"), ip))) return fail("captcha", 403);
  if (ip) {
    perHour.consume(ip);
    perDay.consume(ip);
  }
  siteWide.consume("site");
  return sendCode(details, text(body, "locale"), secret);
}
