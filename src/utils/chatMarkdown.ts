export type ChatInline = { type: 'text' | 'bold' | 'code'; text: string };
export type ChatBlock = {
  type: 'paragraph' | 'heading' | 'unordered-list' | 'ordered-list' | 'blockquote' | 'table';
  level?: number;
  lines: ChatInline[][];
};

const decimal = (value: string): string => value.replace(/(\d)\.(\d)/g, '$1,$2');

export const normalizeChatMath = (source: string): string => {
  let value = source.replace(/\$([^$\n]+)\$/g, '$1');
  value = value.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1) ÷ ($2)');
  value = value
    .replace(/\\times\b/g, '×')
    .replace(/\\div\b/g, '÷')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\%/g, '%')
    .replace(/\^\{([^{}]+)\}/g, '^$1')
    .replace(/\\,/g, ' ');
  return decimal(value);
};

export const parseChatInline = (source: string): ChatInline[] => {
  const text = normalizeChatMath(source);
  const tokens: ChatInline[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) tokens.push({ type: 'text', text: text.slice(cursor, index) });
    const raw = match[0];
    tokens.push(raw.startsWith('**')
      ? { type: 'bold', text: raw.slice(2, -2) }
      : { type: 'code', text: raw.slice(1, -1) });
    cursor = index + raw.length;
  }
  if (cursor < text.length) tokens.push({ type: 'text', text: text.slice(cursor) });
  return tokens.length ? tokens : [{ type: 'text', text }];
};

const isTableSeparator = (line: string): boolean =>
  /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
const tableCells = (line: string): string[] =>
  line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

export const parseChatMarkdown = (source: string): ChatBlock[] => {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ChatBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }
    if (line.includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const rows = [line]; index += 2;
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) rows.push(lines[index++]);
      blocks.push({ type: 'table', lines: rows.map((row) => parseChatInline(tableCells(row).join('  •  '))) });
      continue;
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, lines: [parseChatInline(heading[2])] }); index += 1; continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      const rows: ChatInline[][] = [];
      while (index < lines.length) {
        const match = /^>\s?(.*)$/.exec(lines[index]); if (!match) break;
        rows.push(parseChatInline(match[1])); index += 1;
      }
      blocks.push({ type: 'blockquote', lines: rows }); continue;
    }
    const unordered = /^\s*[-*+]\s+(.+)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (unordered || ordered) {
      const type = unordered ? 'unordered-list' : 'ordered-list';
      const rows: ChatInline[][] = [];
      while (index < lines.length) {
        const match = type === 'unordered-list'
          ? /^\s*[-*+]\s+(.+)$/.exec(lines[index]) : /^\s*\d+[.)]\s+(.+)$/.exec(lines[index]);
        if (!match) break;
        rows.push(parseChatInline(match[1])); index += 1;
      }
      blocks.push({ type, lines: rows }); continue;
    }
    const rows = [parseChatInline(line)]; index += 1;
    while (index < lines.length && lines[index].trim() && !/^(#{1,4})\s+|^>\s?|^\s*[-*+]\s+|^\s*\d+[.)]\s+/.test(lines[index])) {
      if (lines[index].includes('|') && index + 1 < lines.length && isTableSeparator(lines[index + 1])) break;
      rows.push(parseChatInline(lines[index++]));
    }
    blocks.push({ type: 'paragraph', lines: rows });
  }
  return blocks;
};
