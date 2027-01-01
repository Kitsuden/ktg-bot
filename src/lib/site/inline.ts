/**
 * The little markup the docs and legal texts use inside a line: `code` between backticks, and a
 * bare http(s) address becomes a link. Everything else is plain text (it is never HTML).
 */

export type Inline = { kind: "text" | "code" | "link"; value: string };

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)]/g;

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  text.split("`").forEach((part, index) => {
    if (!part) return;
    if (index % 2 === 1) {
      out.push({ kind: "code", value: part });
      return;
    }
    let at = 0;
    for (const match of part.matchAll(URL_PATTERN)) {
      if (match.index > at) out.push({ kind: "text", value: part.slice(at, match.index) });
      out.push({ kind: "link", value: match[0] });
      at = match.index + match[0].length;
    }
    if (at < part.length) out.push({ kind: "text", value: part.slice(at) });
  });
  return out;
}
