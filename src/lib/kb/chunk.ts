import { estimateTokens } from "../prices";

export type Chunk = { headingPath: string; content: string };

const MAX_TOKENS = 400;
const SMALL_TOKENS = 110;
const MERGED_TOKENS = 300;
const REPEATED_LINE_TOKENS = 80;

type Section = { path: string[]; lines: string[] };

const clean = (text: string) =>
  text
    .replace(/!\[[^\]]*\](\[[^\]]*\]|\([^)]*\))/g, "") // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links keep their text
    .replace(/\*\*/g, "")
    .replace(/(^|\s)\*(\S.*?\S)\*(?=\s|$)/g, "$1$2") // italics
    .replace(/\\\|/g, "/") // an escaped pipe inside a cell separates two topics
    .replace(/\\([^A-Za-z0-9\s])/g, "$1") // escapes such as \. \- \|
    .replace(/\s+/g, " ")
    .trim();

/** Splits the Markdown export at headings 1 to 3 and keeps the path of headings above each section. */
function readSections(markdown: string): Section[] {
  const path: string[] = [];
  const sections: Section[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\[image\d+\]: *<data:/.test(line)) continue;
    const heading = /^(#{1,3})\s+(.+)/.exec(line);
    if (heading) {
      const depth = heading[1]!.length;
      path.length = Math.min(path.length, depth - 1);
      path[depth - 1] = clean(heading[2]!).replace(/^\d+(\.\d+)*\.?\s+/, "");
      sections.push({ path: path.filter(Boolean), lines: [] });
    } else {
      sections.at(-1)?.lines.push(line);
    }
  }
  return sections;
}

/** One line per row, so a value never loses its column name. */
function readTable(lines: string[]): string[] {
  const rows = lines
    .filter((line) => !/^\|[\s:|-]+\|$/.test(line))
    .map((line) => line.split(/(?<!\\)\|/).slice(1, -1).map(clean));
  const [header, ...body] = rows;
  if (!header) return [];
  // A callout box or a row of highlights is a table with a single row.
  if (body.length === 0) return [header.filter(Boolean).join(". ")];
  // Two columns where the "header" is itself data, such as "Website | alumnx.com", or is empty.
  if (header.length === 2 && (!header[1] || /\d|@|\w\.\w/.test(header[1]))) {
    return (header[1] ? rows : body).map((row) => row.filter(Boolean).join(": "));
  }
  return body.map((row) =>
    row.map((cell, i) => (header[i] ? `${header[i]}: ${cell}` : cell)).filter(Boolean).join("; "),
  );
}

function readBlocks(lines: string[]): string[] {
  const blocks: string[] = [];
  let table: string[] = [];
  const endTable = () => {
    blocks.push(...readTable(table));
    table = [];
  };
  for (const line of lines) {
    if (line.startsWith("|")) {
      table.push(line);
      continue;
    }
    endTable();
    const text = clean(line.replace(/^\s*\* /, "- "));
    if (text) blocks.push(text);
  }
  endTable();
  return blocks.filter(Boolean);
}

/** Splits a long section between paragraphs or rows, never inside one, and repeats one short line. */
function splitBlocks(blocks: string[]): string[][] {
  const parts: string[][] = [];
  let part: string[] = [];
  const size = () => part.reduce((sum, block) => sum + estimateTokens(block), 0);
  for (const block of blocks) {
    if (part.length > 0 && size() + estimateTokens(block) > MAX_TOKENS) {
      parts.push(part);
      part = part.slice(-1).filter((last) => estimateTokens(last) < REPEATED_LINE_TOKENS);
    }
    part.push(block);
  }
  if (part.length > 0) parts.push(part);
  return parts;
}

/** Joins a small section to the one before it when both belong to the same topic. */
function mergeSmall(chunks: { path: string[]; chunk: Chunk }[]): Chunk[] {
  const parent = (path: string[]) => (path.length > 1 ? path.slice(0, -1) : path).join(" > ");
  const merged: { path: string[]; chunk: Chunk }[] = [];
  for (const { path, chunk } of chunks) {
    const last = merged.at(-1);
    const related = last && (parent(path) === parent(last.path) || parent(path) === last.path.join(" > "));
    const size = estimateTokens(chunk.content);
    if (related && size < SMALL_TOKENS && estimateTokens(last.chunk.content) + size <= MERGED_TOKENS) {
      last.chunk.content += `\n\n${chunk.content}`;
      last.chunk.headingPath += `\n${chunk.headingPath}`;
    } else {
      merged.push({ path, chunk: { ...chunk } });
    }
  }
  return merged.map((m) => m.chunk);
}

/** One topic per chunk. Every chunk starts with its heading path. A merged chunk has one path per line. */
export function chunkMarkdown(markdown: string): Chunk[] {
  const chunks = readSections(markdown).flatMap(({ path, lines }) => {
    const headingPath = path.join(" > ");
    return splitBlocks(readBlocks(lines)).map((blocks) => ({
      path,
      chunk: { headingPath, content: [headingPath, ...blocks].join("\n") },
    }));
  });
  return mergeSmall(chunks);
}
