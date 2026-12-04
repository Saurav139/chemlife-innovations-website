import { after } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { databaseProblem, storeConfigured } from "@/lib/insights-store/db";
import { checkInProgress } from "@/lib/leadCheck";
import { checkAndRecord, leadCheckConfigured, reserveCheck } from "@/lib/leadCheckRun";
import { getLead, setLeadCheck } from "@/lib/leads-store";

export const dynamic = "force-dynamic";

// The dashboard's "Check this lead" and "Check again" buttons: POST /api/admin/leads/contact/12/check.
// The check takes a minute or two, so this answers at once with the message marked "checking" and the dashboard
// asks for the message again until it's done.

export async function POST(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const denied = requireAdmin(request, { allowDemo: false });
  if (denied) return denied;
  if (!storeConfigured()) return Response.json({ error: "The database isn't set up." }, { status: 503 });
  if (!leadCheckConfigured()) return Response.json({ error: "Lead checks aren't set up: add ANTHROPIC_API_KEY to the site's environment variables." }, { status: 503 });
  const { kind, id } = await params;
  const number = Number(id);
  if (kind !== "contact" || !Number.isInteger(number) || number < 1) return Response.json({ error: "There's no such entry." }, { status: 404 });

  try {
    const lead = await getLead("contact", number);
    if (!lead || !("inquiryType" in lead)) return Response.json({ error: "That entry has been deleted." }, { status: 404 });
    if (checkInProgress(lead.check)) return Response.json({ lead });
    if (!reserveCheck()) return Response.json({ error: "Today's limit for lead checks is used up. Try again tomorrow." }, { status: 429 });

    await setLeadCheck(number, { status: "checking" });
    const { name, email, phone, company, country, inquiryType, subject, message } = lead;
    // The team already has the message; a check they asked for is shown here, not emailed again.
    after(() => checkAndRecord(number, { name, email, phone, company, country, inquiryType, subject, message }, { email: false }));
    return Response.json({ lead: await getLead("contact", number) });
  } catch (error) {
    console.error("Leads dashboard: database error", error);
    return Response.json({ error: `The database couldn't be used. ${databaseProblem(error).hint}` }, { status: 503 });
  }
}
