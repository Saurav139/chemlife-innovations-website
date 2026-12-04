import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { ContactMessage } from "@/lib/contact";
import type { DossierRequest } from "@/lib/dossier";
import { database, storeConfigured } from "@/lib/insights-store/db";
import { CHECK_STALE_MS, parseResult, type LeadCheck, type LeadCheckResult } from "@/lib/leadCheck";
import type { ContactLead, DossierLead, LeadKind } from "@/lib/leads";

// Contact form messages and technical dossier downloads, kept for the leads dashboard (/admin/leads) in the same
// MySQL database as the Insights inbox (DATABASE_URL). The tables are created on first use.
// The emails to the team don't depend on this: the forms save after answering the visitor, and a missing or
// unreachable database is only logged.

const g = globalThis as unknown as { leadsTables?: Promise<void> };

async function db(): Promise<Pool> {
  const pool = await database();
  g.leadsTables ??= createTables(pool).catch((error) => {
    g.leadsTables = undefined;
    throw error;
  });
  await g.leadsTables;
  return pool;
}

async function createTables(pool: Pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS contact_messages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(200) NOT NULL,
    phone VARCHAR(40) NOT NULL DEFAULT '',
    company VARCHAR(150) NOT NULL DEFAULT '',
    country VARCHAR(80) NOT NULL DEFAULT '',
    inquiry_type VARCHAR(60) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    handled_at DATETIME NULL,
    note VARCHAR(2000) NOT NULL DEFAULT '',
    check_status VARCHAR(10) NOT NULL DEFAULT '',
    check_at DATETIME NULL,
    check_error VARCHAR(300) NOT NULL DEFAULT '',
    check_result MEDIUMTEXT NULL,
    KEY by_time (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  // Columns added since the table was first made: the lead check's (src/lib/leadCheck.ts), then the form's
  // company and country.
  const [columns] = await pool.query<RowDataPacket[]>(
    "SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contact_messages'",
  );
  const has = (name: string) => columns.some((column) => column.name === name);
  if (!has("check_status")) {
    await pool.query(`ALTER TABLE contact_messages
      ADD COLUMN check_status VARCHAR(10) NOT NULL DEFAULT '',
      ADD COLUMN check_at DATETIME NULL,
      ADD COLUMN check_error VARCHAR(300) NOT NULL DEFAULT '',
      ADD COLUMN check_result MEDIUMTEXT NULL`);
  }
  if (!has("company")) {
    await pool.query(`ALTER TABLE contact_messages
      ADD COLUMN company VARCHAR(150) NOT NULL DEFAULT '' AFTER phone,
      ADD COLUMN country VARCHAR(80) NOT NULL DEFAULT '' AFTER company`);
  }
  await pool.query(`CREATE TABLE IF NOT EXISTS dossier_downloads (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(200) NOT NULL,
    company VARCHAR(150) NOT NULL,
    role VARCHAR(100) NOT NULL DEFAULT '',
    country VARCHAR(80) NOT NULL,
    interest VARCHAR(60) NOT NULL DEFAULT '',
    locale VARCHAR(10) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL,
    handled_at DATETIME NULL,
    note VARCHAR(2000) NOT NULL DEFAULT '',
    KEY by_time (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
}

const TABLE: Record<LeadKind, string> = { contact: "contact_messages", dossier: "dossier_downloads" };
/** The dashboard shows at most this many of each, newest first. */
const LIST_LIMIT = 5000;

/** Runs a save for a form, logging instead of failing: the visitor has already been answered. Null if it wasn't saved. */
async function quietly<T>(what: string, save: (pool: Pool) => Promise<T>): Promise<T | null> {
  if (!storeConfigured()) return null;
  try {
    return await save(await db());
  } catch (error) {
    const e = error as { code?: string; message?: string };
    console.error(`[leads] Couldn't save the ${what}: ${[e.code, e.message].filter(Boolean).join(": ")}`);
    return null;
  }
}

/** Saves a contact message. Its id, or null if there's no database or it couldn't be saved. */
export function saveContactMessage(m: ContactMessage, at = new Date()): Promise<number | null> {
  return quietly("contact message", async (pool) => {
    const [result] = await pool.execute<ResultSetHeader>(
      "INSERT INTO contact_messages (name, email, phone, company, country, inquiry_type, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [m.name, m.email, m.phone, m.company, m.country, m.inquiryType, m.subject, m.message, at],
    );
    return result.insertId;
  });
}

export async function saveDossierDownload(d: DossierRequest, locale: string, at = new Date()): Promise<void> {
  await quietly("dossier download", (pool) =>
    pool.execute(
      "INSERT INTO dossier_downloads (name, email, company, role, country, interest, locale, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [d.name, d.email, d.company, d.role, d.country, d.interest, locale.slice(0, 10), at],
    ),
  );
}

/** Records where a contact message's lead check stands. Throws when the database can't be used. */
export async function setLeadCheck(
  id: number,
  check: { status: "checking" } | { status: "done"; result: LeadCheckResult } | { status: "failed"; error: string },
): Promise<void> {
  const pool = await db();
  if (check.status === "done") {
    await pool.execute("UPDATE contact_messages SET check_status = 'done', check_at = ?, check_error = '', check_result = ? WHERE id = ?", [new Date(), JSON.stringify(check.result), id]);
  } else {
    // A failed re-check keeps the earlier result.
    await pool.execute("UPDATE contact_messages SET check_status = ?, check_at = ?, check_error = ? WHERE id = ?", [
      check.status, new Date(), check.status === "failed" ? check.error.slice(0, 300) : "", id,
    ]);
  }
}

const iso = (value: Date | null) => (value ? new Date(value).toISOString() : null);
const day = (value: Date) => new Date(value).toISOString().slice(0, 10);

/**
 * What the site already knows about whoever wrote a contact message: their earlier messages and technical dossier
 * downloads, as a few lines of text for the lead check. `companyDomain` is the email's domain when it's a company's
 * own (not gmail and the like), to count colleagues who wrote too. "" when there's nothing.
 */
export async function senderHistory(id: number, email: string, companyDomain: string): Promise<string> {
  const pool = await db();
  const [[messages], [dossiers], [colleagues]] = await Promise.all([
    pool.execute<RowDataPacket[]>("SELECT subject, created_at FROM contact_messages WHERE email = ? AND id <> ? ORDER BY created_at DESC LIMIT 5", [email, id]),
    pool.execute<RowDataPacket[]>("SELECT company, interest, created_at FROM dossier_downloads WHERE email = ? ORDER BY created_at DESC LIMIT 3", [email]),
    companyDomain
      ? pool.execute<RowDataPacket[]>("SELECT COUNT(DISTINCT email) AS n FROM contact_messages WHERE email LIKE ? AND email <> ?", [`%@${companyDomain.replace(/[%_\\]/g, "\\$&")}`, email])
      : Promise.resolve([[{ n: 0 }] as RowDataPacket[]]),
  ]);
  return [
    ...messages.map((m) => `Earlier message from this address on ${day(m.created_at)}: "${m.subject}"`),
    ...dossiers.map((d) => `Downloaded the technical dossier on ${day(d.created_at)}${d.company ? `, giving the company "${d.company}"` : ""}${d.interest ? `, interested in ${d.interest}` : ""}`),
    ...(colleagues[0].n > 0 ? [`${colleagues[0].n} other address${colleagues[0].n > 1 ? "es" : ""} at ${companyDomain} ${colleagues[0].n > 1 ? "have" : "has"} written to us before`] : []),
  ].join("\n");
}

/**
 * Recent messages whose check never ran or was cut off (the server restarted, or the day's limit was reached), oldest
 * first. Failed checks aren't included: the dashboard's "Check again" is for those.
 */
export async function missedChecks(limit: number, now = new Date()): Promise<{ id: number; form: ContactMessage }[]> {
  const pool = await db();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM contact_messages
     WHERE created_at > ? AND (check_status = '' OR (check_status = 'checking' AND check_at < ?))
     ORDER BY created_at LIMIT ${Math.max(1, Math.floor(limit))}`,
    [new Date(now.getTime() - 3 * 86_400_000), new Date(now.getTime() - CHECK_STALE_MS)],
  );
  return rows.map((r) => {
    const { name, email, phone, company, country, inquiryType, subject, message } = contactLead(r);
    return { id: r.id, form: { name, email, phone, company, country, inquiryType, subject, message } };
  });
}

function leadCheck(r: RowDataPacket): LeadCheck | null {
  if (!r.check_status) return null;
  let result: LeadCheckResult | null = null;
  try {
    result = r.check_result ? parseResult(JSON.parse(r.check_result)) : null;
  } catch {
    // An unreadable result is treated as no result.
  }
  return { status: r.check_status, at: iso(r.check_at) ?? iso(r.created_at)!, error: r.check_error, result };
}

function contactLead(r: RowDataPacket): ContactLead {
  return {
    id: r.id, name: r.name, email: r.email, phone: r.phone, company: r.company, country: r.country,
    inquiryType: r.inquiry_type, subject: r.subject, message: r.message,
    createdAt: iso(r.created_at)!, handledAt: iso(r.handled_at), note: r.note, check: leadCheck(r),
  };
}

function dossierLead(r: RowDataPacket): DossierLead {
  return {
    id: r.id, name: r.name, email: r.email, company: r.company, role: r.role, country: r.country, interest: r.interest, locale: r.locale,
    createdAt: iso(r.created_at)!, handledAt: iso(r.handled_at), note: r.note,
  };
}

const toLead = (kind: LeadKind, row: RowDataPacket) => (kind === "contact" ? contactLead(row) : dossierLead(row));

/** Both lists, newest first. Throws when the database can't be used. */
export async function listLeads(): Promise<{ contact: ContactLead[]; dossier: DossierLead[] }> {
  const pool = await db();
  const [[contact], [dossier]] = await Promise.all([
    pool.query<RowDataPacket[]>(`SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC LIMIT ${LIST_LIMIT}`),
    pool.query<RowDataPacket[]>(`SELECT * FROM dossier_downloads ORDER BY created_at DESC, id DESC LIMIT ${LIST_LIMIT}`),
  ]);
  return { contact: contact.map(contactLead), dossier: dossier.map(dossierLead) };
}

/** One lead, or null if there's no such lead. */
export async function getLead(kind: LeadKind, id: number): Promise<ContactLead | DossierLead | null> {
  const pool = await db();
  const [rows] = await pool.execute<RowDataPacket[]>(`SELECT * FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  return rows[0] ? toLead(kind, rows[0]) : null;
}

/** Ticks or unticks "Handled" and/or changes the note. The lead as it is now, or null if there's no such lead. */
export async function changeLead(kind: LeadKind, id: number, changes: { handled?: boolean; note?: string }): Promise<ContactLead | DossierLead | null> {
  const pool = await db();
  const table = TABLE[kind];
  if (changes.handled !== undefined) {
    // Ticking an already handled lead keeps the day it was first handled.
    await pool.execute(
      changes.handled ? `UPDATE ${table} SET handled_at = COALESCE(handled_at, ?) WHERE id = ?` : `UPDATE ${table} SET handled_at = NULL WHERE id = ?`,
      changes.handled ? [new Date(), id] : [id],
    );
  }
  if (changes.note !== undefined) await pool.execute(`UPDATE ${table} SET note = ? WHERE id = ?`, [changes.note, id]);
  return getLead(kind, id);
}

/** Deletes a lead for good. False if there was no such lead. */
export async function deleteLead(kind: LeadKind, id: number): Promise<boolean> {
  const pool = await db();
  const [result] = await pool.execute<ResultSetHeader>(`DELETE FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}
