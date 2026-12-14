const encoder = new TextEncoder();

function bytesOf(chunk: string | Uint8Array): Uint8Array {
  return typeof chunk === "string" ? encoder.encode(chunk) : chunk;
}

/**
 * One-page PDF whose media box is exactly `widthMm` by `heightMm`
 * and whose only content is a JPEG stretched to that page.
 */
export function buildPdf(jpeg: Uint8Array, widthMm: number, heightMm: number, imgW: number, imgH: number): Uint8Array {
  const pageW = (widthMm * 72) / 25.4;
  const pageH = (heightMm * 72) / 25.4;
  const pageWText = pageW.toFixed(2);
  const pageHText = pageH.toFixed(2);
  const content = `q\n${pageWText} 0 0 ${pageHText} 0 0 cm\n/Im0 Do\nQ\n`;
  const chunks: (string | Uint8Array)[] = [];
  let length = 0;
  const offsets: number[] = [];

  const push = (chunk: string | Uint8Array) => {
    chunks.push(chunk);
    length += bytesOf(chunk).length;
  };
  const startObj = (n: number) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
  };

  push("%PDF-1.4\n");
  startObj(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  startObj(2);
  push("<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n");
  startObj(3);
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWText} ${pageHText}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );
  startObj(4);
  push(
    `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  push(jpeg);
  push("\nendstream\nendobj\n");
  startObj(5);
  push(`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream\nendobj\n`);

  const xrefAt = length;
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`);

  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    const bytes = bytesOf(chunk);
    out.set(bytes, offset);
    offset += bytes.length;
  }
  return out;
}
