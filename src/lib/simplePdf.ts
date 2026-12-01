// A one-page PDF of a few lines of plain text, built by hand (no library). It is what stands in for a document
// that hasn't been added to the server yet, so a download can be tried before the real file is there.

export interface PdfLine {
  text: string;
  /** Point size. */
  size: number;
  bold?: boolean;
  /** Space above the line, in points. Defaults to a little more than the line's own size. */
  gap?: number;
}

/** Text inside a PDF string: plain ASCII, with its three special characters escaped. */
const literal = (text: string) => text.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&");

/** An A4 page with the lines set from the top, left-aligned. */
export function simplePdf(lines: PdfLine[]): Buffer {
  let y = 770;
  const content = lines
    .map((line) => {
      y -= line.gap ?? line.size * 1.5;
      return `BT /${line.bold ? "F2" : "F1"} ${line.size} Tf 72 ${Math.round(y)} Td (${literal(line.text)}) Tj ET`;
    })
    .join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];

  // Each object, noting where it starts: the table at the end lists those places.
  let pdf = "%PDF-1.4\n";
  const starts = objects.map((object, i) => {
    const start = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  const table = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
