export function dominantRtl(text: string): boolean {
  for (const ch of text) {
    if (/[\u0590-\u05FF]/.test(ch)) return true;
    if (/[A-Za-z]/.test(ch)) return false;
  }
  return false;
}

function breakWord(word: string, maxWidth: number, measure: (s: string) => number): string[] {
  const parts: string[] = [];
  let buf = "";
  for (const ch of word) {
    if (buf && measure(buf + ch) > maxWidth) {
      parts.push(buf);
      buf = ch;
    } else buf += ch;
  }
  if (buf) parts.push(buf);
  return parts.length ? parts : [word];
}

export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  if (!(maxWidth > 0)) return [text];
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const pieces = measure(word) > maxWidth ? breakWord(word, maxWidth, measure) : [word];
      for (const piece of pieces) {
        const next = line ? `${line} ${piece}` : piece;
        if (!line || measure(next) <= maxWidth) line = next;
        else {
          out.push(line);
          line = piece;
        }
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}
