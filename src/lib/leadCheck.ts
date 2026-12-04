import type { ContactMessage } from "@/lib/contact";

// The lead check: for each contact form message, Claude looks up who sent it, scores it as a sales lead and drafts
// a reply for the team (see src/lib/leadCheckRun.ts). This file is the part shared with the leads dashboard: what a
// check contains and how it's shown. Nothing here calls Claude or the database.

export const VERIFICATIONS = ["verified", "unverified", "suspicious", "spam"] as const;
export const TIERS = ["hot", "warm", "cold", "disqualify"] as const;
export type Verification = (typeof VERIFICATIONS)[number];
export type Tier = (typeof TIERS)[number];

export const VERIFICATION_LABEL: Record<Verification, string> = {
  verified: "Verified",
  unverified: "Unverified",
  suspicious: "Suspicious",
  spam: "Spam",
};
export const TIER_LABEL: Record<Tier, string> = { hot: "Hot", warm: "Warm", cold: "Cold", disqualify: "Not a lead" };

export interface LeadCheckResult {
  /** Whether the sender is who they say: a real company, writing from that company's own email domain. */
  verification: Verification;
  /** What was checked and what was found. */
  verificationNotes: string;
  /** The sender's company, or "Unknown". */
  company: string;
  /** 1 (no fit) to 10 (ideal customer). */
  score: number;
  tier: Tier;
  /** Why this score. */
  reason: string;
  companySummary: string;
  recentNews: string;
  talkingPoints: string[];
  /** Products from the site's catalogue that fit what the sender asked for; empty when none does. Checks made
   *  before the catalogue was added have none. */
  suggestedProducts: string[];
  replySubject: string;
  /** The drafted reply, for the team to review and send themselves. "No reply recommended." for spam. */
  replyEmail: string;
}

/** Where a message's check stands. `at` is when it last changed, ISO. */
export interface LeadCheck {
  status: "checking" | "done" | "failed";
  at: string;
  /** Why it failed, for the team. */
  error: string;
  result: LeadCheckResult | null;
}

/** What Claude must return. Every field is required, so a reply that parses is complete. */
export const RESULT_SCHEMA = {
  type: "object",
  properties: {
    verification: {
      type: "string",
      enum: VERIFICATIONS,
      description:
        "verified: a real company, and the email domain is that company's. unverified: plausible but not confirmed (e.g. a free email address). suspicious: signs of impersonation or fraud. spam: unsolicited selling or junk.",
    },
    verificationNotes: { type: "string", description: "What was checked and what was found" },
    company: { type: "string", description: "The company the sender belongs to, or 'Unknown'" },
    score: { type: "integer", description: "1 (no fit) to 10 (ideal customer)" },
    tier: { type: "string", enum: TIERS },
    reason: { type: "string" },
    companySummary: { type: "string" },
    recentNews: { type: "string", description: "Dated items with source URLs, or 'None found'" },
    talkingPoints: { type: "array", items: { type: "string" } },
    suggestedProducts: {
      type: "array",
      items: { type: "string" },
      description: "Names of catalogue products that fit the inquiry, exactly as the catalogue spells them, best fit first. Empty if none fits or the sender is not a lead.",
    },
    replySubject: { type: "string" },
    replyEmail: { type: "string" },
  },
  required: [
    "verification", "verificationNotes", "company", "score", "tier", "reason", "companySummary", "recentNews",
    "talkingPoints", "suggestedProducts", "replySubject", "replyEmail",
  ],
  additionalProperties: false,
} as const;

const TEXT_FIELDS = ["verificationNotes", "company", "reason", "companySummary", "recentNews", "replySubject", "replyEmail"] as const;
/** Longest text kept per field; the model is asked for far less. */
const FIELD_LIMIT = 6000;

/** The non-empty strings in a list, trimmed; [] for anything that isn't a list. */
function strings(value: unknown, longest: number, most: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "").map((item) => item.trim().slice(0, longest)).slice(0, most);
}

/** A check result read back from Claude or the database, or null if it isn't one. */
export function parseResult(value: unknown): LeadCheckResult | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!(VERIFICATIONS as readonly unknown[]).includes(v.verification)) return null;
  if (!(TIERS as readonly unknown[]).includes(v.tier)) return null;
  if (typeof v.score !== "number" || !Number.isFinite(v.score)) return null;
  if (!Array.isArray(v.talkingPoints) || !TEXT_FIELDS.every((key) => typeof v[key] === "string")) return null;
  const text = (key: (typeof TEXT_FIELDS)[number]) => (v[key] as string).trim().slice(0, FIELD_LIMIT);
  return {
    verification: v.verification as Verification,
    tier: v.tier as Tier,
    score: Math.min(10, Math.max(1, Math.round(v.score))),
    talkingPoints: strings(v.talkingPoints, 1000, 12),
    suggestedProducts: strings(v.suggestedProducts, 100, 6),
    verificationNotes: text("verificationNotes"),
    company: text("company"),
    reason: text("reason"),
    companySummary: text("companySummary"),
    recentNews: text("recentNews"),
    replySubject: text("replySubject").replace(/\s+/g, " "),
    replyEmail: text("replyEmail"),
  };
}

/** A check that has said "checking" for this long was cut off (the server restarted); it can be started again. */
export const CHECK_STALE_MS = 10 * 60 * 1000;

export function checkInProgress(check: LeadCheck | null, now = Date.now()): boolean {
  return check?.status === "checking" && now - Date.parse(check.at) < CHECK_STALE_MS;
}

/** True when the draft is a real reply, not the "No reply recommended." written for spam and fraud. */
export function replyAdvised(result: LeadCheckResult): boolean {
  return result.replyEmail !== "" && !/^no reply recommended/i.test(result.replyEmail);
}

/** The email telling the team what the check found, sent after the message itself. */
export function checkEmail(form: ContactMessage, result: LeadCheckResult): { subject: string; text: string } {
  const company = result.company && result.company !== "Unknown" ? result.company : "company unknown";
  const lines = [
    `Lead check for the contact form message from ${form.name} <${form.email}>`,
    `Subject: ${form.subject}`,
    "",
    `Score: ${result.score}/10 (${TIER_LABEL[result.tier]})`,
    `Sender: ${VERIFICATION_LABEL[result.verification]}, ${company}`,
    "",
    "WHAT WAS CHECKED",
    result.verificationNotes,
    "",
    "WHY THIS SCORE",
    result.reason,
  ];
  if (result.companySummary) lines.push("", "COMPANY", result.companySummary);
  if (result.suggestedProducts.length) lines.push("", "PRODUCTS THAT FIT", result.suggestedProducts.join(", "));
  if (result.talkingPoints.length) lines.push("", "TALKING POINTS", ...result.talkingPoints.map((point) => `- ${point}`));
  if (result.recentNews) lines.push("", "RECENT NEWS", result.recentNews);
  if (replyAdvised(result)) {
    lines.push("", "DRAFT REPLY (review before sending; nothing has been sent to the visitor)", `Subject: ${result.replySubject}`, "", result.replyEmail);
  } else {
    lines.push("", "No reply recommended.");
  }
  lines.push("", "This check was written by an AI model from public web pages. Confirm anything important before acting on it.");
  return { subject: `[Lead check] ${result.score}/10 ${TIER_LABEL[result.tier]}, ${VERIFICATION_LABEL[result.verification]}: ${form.subject}`, text: lines.join("\n") };
}
