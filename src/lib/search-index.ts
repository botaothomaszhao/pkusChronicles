import fs from 'node:fs';
import path from 'node:path';
import entries from '../data/entries.json';
import topics from '../data/topics.json';
import resources from '../data/resources.json';
import { extractYear, type SearchDoc } from './search';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    if (body.startsWith('#')) {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? ' ';
  });
}

/** 正文 HTML 转纯文本：剔除样式、脚本与标签，保留链接地址。 */
function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>/gi, '$& $2')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function readContent(dir: 'entries' | 'topics' | 'resources', file: string): string {
  const contentPath = path.resolve('src/content', dir, file);
  return fs.existsSync(contentPath) ? htmlToText(fs.readFileSync(contentPath, 'utf-8')) : '';
}

/** 构建站内搜索索引，覆盖条目、专题与资料的标题和正文。 */
export function buildSearchDocs(): SearchDoc[] {
  return [
    ...entries.map((entry) => ({
      type: 'entry' as const,
      slug: entry.slug,
      title: entry.title,
      date: entry.date,
      year: extractYear(entry.date),
      text: readContent('entries', entry.contentFile),
    })),
    ...topics.map((topic) => ({
      type: 'topic' as const,
      slug: topic.slug,
      title: topic.title,
      text: readContent('topics', topic.descriptionFile),
    })),
    ...resources
      .filter((resource) => resource.contentFile && /\.html$/i.test(resource.contentFile))
      .map((resource) => ({
        type: 'resource' as const,
        slug: resource.slug,
        title: resource.title,
        date: resource.date,
        year: extractYear(resource.date),
        text: readContent('resources', resource.contentFile!),
      })),
  ];
}
