import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';

// 托管资产扩展名 → MIME 类型（唯一来源，供 r2-sync / r2-deploy 统一使用）。
// 内容层已保证附件资产带后缀，本表覆盖图片、视频、文档等常见类型。
export const CONTENT_TYPE_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.m4v': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
  '.json': 'application/json',
};

export const ASSET_EXTS = new Set(Object.keys(CONTENT_TYPE_MAP));

export function isAsset(name) {
  return ASSET_EXTS.has(extname(name).toLowerCase());
}

export function contentTypeOf(name) {
  return CONTENT_TYPE_MAP[extname(name).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * 创建按内容去重的资产写入器。
 * 写入前按 sha1 比对目录下已有文件，内容完全相同时复用已有文件名，不重复落盘。
 * 目录需已存在。
 * @param {string} dir - 资产目录（public/ 根）
 * @returns {{write: (name: string, buffer: Buffer) => string}} write 返回实际使用的文件名
 */
export function createAssetStore(dir) {
  let index = null;
  const digest = (buffer) => createHash('sha1').update(buffer).digest('hex');

  function load() {
    if (index) return index;
    index = new Map();
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (!statSync(path).isFile()) continue;
      index.set(digest(readFileSync(path)), name);
    }
    return index;
  }

  return {
    write(name, buffer) {
      const map = load();
      const hash = digest(buffer);
      const existing = map.get(hash);
      if (existing) return existing;
      writeFileSync(join(dir, name), buffer);
      map.set(hash, name);
      return name;
    },
  };
}
