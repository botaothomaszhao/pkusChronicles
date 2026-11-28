export type SearchDocType = 'entry' | 'topic' | 'resource';

export interface SearchDoc {
  type: SearchDocType;
  slug: string;
  title: string;
  date?: string;
  year?: number;
  text: string;
}

export interface PreparedDoc extends SearchDoc {
  normTitle: string;
  normText: string;
}

export interface SearchOptions {
  q: string;
  types: SearchDocType[];
  from?: number;
  to?: number;
  titleOnly?: boolean;
  sort?: 'relevance' | 'time';
}

export interface SearchResult {
  doc: SearchDoc;
  titleHtml: string;
  snippetHtml: string;
}

/** 匹配用的归一化：全角转半角、统一小写。 */
function normalize(value: string): string {
  return value.normalize('NFKC').toLowerCase();
}

/** 从自由格式的日期中取四位年份，如 "2020.7"、"2025年春"、"2020?"。 */
export function extractYear(date?: string): number | undefined {
  const match = date?.match(/(?:19|20)\d{2}/);
  return match ? Number(match[0]) : undefined;
}

export function prepareDocs(docs: SearchDoc[]): PreparedDoc[] {
  return docs.map((doc) => ({
    ...doc,
    normTitle: normalize(doc.title),
    normText: normalize(doc.text),
  }));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index >= 0) {
    count++;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

function highlight(text: string, terms: string[]): string {
  if (terms.length === 0) return escapeHtml(text);
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi');
  return text
    .split(pattern)
    .map((part, index) => (index % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
    .join('');
}

function makeSnippet(doc: PreparedDoc, terms: string[]): string {
  if (terms.length === 0) return '';

  let index = -1;
  for (const term of terms) {
    const found = doc.normText.indexOf(term);
    if (found >= 0 && (index < 0 || found < index)) index = found;
  }
  if (index < 0) return '';

  const start = Math.max(0, index - 30);
  const end = Math.min(doc.text.length, index + 80);
  const snippet =
    (start > 0 ? '…' : '') + doc.text.slice(start, end) + (end < doc.text.length ? '…' : '');

  return highlight(snippet, terms);
}

/**
 * 在客户端对已准备的索引做匹配、筛选与排序。
 * 中文按连续子串匹配（不依赖分词），空格分隔的多个词为 AND 关系。
 */
export function search(docs: PreparedDoc[], options: SearchOptions): SearchResult[] {
  const query = normalize(options.q).trim();
  const terms = query ? query.split(/\s+/) : [];
  const results: Array<{ doc: PreparedDoc; score: number }> = [];

  for (const doc of docs) {
    if (options.types.length > 0 && !options.types.includes(doc.type)) continue;
    if (options.from != null || options.to != null) {
      if (doc.year == null) continue;
      if (options.from != null && doc.year < options.from) continue;
      if (options.to != null && doc.year > options.to) continue;
    }

    let score = 0;
    let matched = true;
    for (const term of terms) {
      const titleHits = countOccurrences(doc.normTitle, term);
      const textHits = options.titleOnly ? 0 : countOccurrences(doc.normText, term);
      if (titleHits === 0 && textHits === 0) {
        matched = false;
        break;
      }
      score += (titleHits > 0 ? 30 + titleHits * 10 : 0) + Math.min(textHits, 20);
    }
    if (!matched) continue;

    if (terms.length > 1) {
      if (doc.normTitle.includes(query)) score += 100;
      else if (!options.titleOnly && doc.normText.includes(query)) score += 20;
    }

    results.push({ doc, score });
  }

  results.sort((a, b) => b.score - a.score);

  if (options.sort === 'time') {
    results.sort((a, b) => {
      if (a.doc.year == null) return b.doc.year == null ? 0 : 1;
      if (b.doc.year == null) return -1;
      return a.doc.year - b.doc.year;
    });
  }

  return results.map(({ doc }) => ({
    doc,
    titleHtml: highlight(doc.title, terms),
    snippetHtml: options.titleOnly ? '' : makeSnippet(doc, terms),
  }));
}
