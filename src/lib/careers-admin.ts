import { ADMIN_COOKIE, demoMode, sameOrigin, validSession } from "@/lib/admin-auth";

// Who may use the careers dashboard and its API. The same sign-in as the Insights inbox, and the same demo mode:
// with INSIGHTS_DEMO=true the staging site opens the dashboard without a password, so it can be shown and tried
// there. Demo mode never applies on the live site's address, whatever the setting.
//
// Mind what staging holds: anyone who can open the staging site can then read, download and delete the applications
// in staging's database, and change its internships. Keep real applicants' data out of it (a database of its own,
// test applications only), or set STAGING_PASSWORD so the whole staging site asks for a password first.

/** True when this address shows the careers dashboard without signing in (the staging site in demo mode). */
export const careersDemo = (host: string) => demoMode(host);

/** Null when the caller may go ahead, otherwise the response to send. Changes must also come from this site's own pages. */
export function requireCareersAdmin(request: Request): Response | null {
  if (request.method !== "GET" && !sameOrigin(request)) return Response.json({ error: "Not allowed." }, { status: 403 });
  if (careersDemo(request.headers.get("host") ?? "")) return null;
  const cookies = request.headers.get("cookie") ?? "";
  const session = cookies.split(/;\s*/).find((part) => part.startsWith(`${ADMIN_COOKIE}=`))?.slice(ADMIN_COOKIE.length + 1);
  if (!validSession(session)) return Response.json({ error: "Please sign in again." }, { status: 401 });
  return null;
}
