import type { ReactNode } from "react";

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)|(https?:\/\/[^\s<>)]+[^\s<>).,!?;:])|([\w.+-]+@[\w-]+\.[\w.]*\w)|(?<![\w*])\*([^\s*][^*]*)\*(?![\w*])/g;

/** Only the cards may link to a job, because their links come from the portal. The model could invent one. */
export const hideJobLinks = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\(https?:\/\/(?:www\.)?alumnx\.com\/jobs\/[^\s)]+\)/gi, "$1")
    .replace(/https?:\/\/(?:www\.)?alumnx\.com\/jobs\/[^\s)<>]+/gi, "(see the job card)");

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const [all, bold, label, href, url, email, italic] = match;
    out.push(text.slice(last, match.index));
    last = match.index + all.length;
    const key = match.index;
    if (bold) out.push(<strong key={key}>{inline(bold)}</strong>);
    else if (italic) out.push(<em key={key}>{italic}</em>);
    else {
      out.push(
        <a key={key} href={href ?? url ?? `mailto:${email}`} target="_blank" rel="noopener noreferrer"
          className="break-words text-wa-link hover:underline">
          {label ?? url ?? email}
        </a>,
      );
    }
  }
  out.push(text.slice(last));
  return out;
}

/** Bold, italics, lists and links only. The text never becomes HTML, so nothing in a reply can run. */
export function Markdown({ text }: { text: string }) {
  return hideJobLinks(text).split("\n").map((line, i) => {
    const item = /^(\s*)([*+•-]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) {
      const [, indent, marker, content] = item;
      return (
        <div key={i} className="flex gap-2" style={{ paddingLeft: Math.min(indent!.length, 8) * 5 }}>
          <span aria-hidden={!/\d/.test(marker!)} className="min-w-3 shrink-0">{/\d/.test(marker!) ? marker : "•"}</span>
          <span className="min-w-0">{inline(content!)}</span>
        </div>
      );
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) return <div key={i} className="font-semibold">{inline(heading[1]!)}</div>;
    if (!line.trim()) return <div key={i} className="h-2" />;
    return <div key={i}>{inline(line)}</div>;
  });
}
