import { dossierSecret, readDownloadToken } from "@/lib/emailCode";
import { SHEET_KINDS, hasDataSheets, readSheet, sheetDownloadName, sheetsZipName, standInsAllowed, type SheetKind } from "@/lib/datasheets";
import { zip } from "@/lib/zip";

// A product's Technical Data Sheet and Safety Data Sheet, only for a visitor holding the download pass /api/dossier
// gave them after they entered the code emailed to them. The pass names the product and works for 30 minutes.
//   ?token=…            both sheets in one zip
//   ?token=…&file=tds   the Technical Data Sheet alone (or file=sds, the Safety Data Sheet)
// Off the live site, a sheet that isn't on the server yet comes as a one-page stand-in that says so.

const refuse = (message: string, status: number) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const send = (data: Uint8Array, type: string, filename: string) =>
  new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(data.length),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const secret = dossierSecret();
  const pass = secret && readDownloadToken(query.get("token") ?? "", secret);
  if (!pass || !hasDataSheets(pass.product)) {
    return refuse("This download link has expired. Please download the data sheets again from the product's page on chemlifeinnovations.com.", 403);
  }

  const { product } = pass;
  const file = query.get("file");
  const standIns = standInsAllowed(request.headers.get("host") ?? "");
  try {
    if (file && (SHEET_KINDS as readonly string[]).includes(file)) {
      const kind = file as SheetKind;
      return send(await readSheet(product, kind, standIns), "application/pdf", sheetDownloadName(product, kind));
    }
    const sheets = await Promise.all(SHEET_KINDS.map(async (kind) => ({ name: sheetDownloadName(product, kind), data: await readSheet(product, kind, standIns) })));
    return send(zip(sheets), "application/zip", sheetsZipName(product));
  } catch {
    // The pass is good but the files aren't on this server (DATASHEETS_DIR).
    console.error(`[datasheets] The data sheets for ${product} couldn't be read.`);
    return refuse("These data sheets aren't available right now. Please email innovate@chemlifeinnovations.com.", 404);
  }
}
