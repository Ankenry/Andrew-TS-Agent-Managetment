// Quick capture into the brain inbox (user order 28/11/2026: second brain capture step).
// Create-only: writes one NEW Markdown file under 00-inbox. It never overwrites, edits,
// renames or deletes a note, never creates folders and never touches Git.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { stringify } from 'yaml';
import { fold, ReaderError } from './brain-reader.mjs';

export const INBOX = '00-inbox';
const TAG = /^[\p{L}\p{N}_-]{1,40}$/u;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const localDate = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export function slugify(title) {
  return fold(title).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'ghi-chu';
}

export function validateCapture(input) {
  const bad = message => { throw new ReaderError(400, 'BAD_CAPTURE', message); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Dữ liệu ghi chú không hợp lệ.');
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const body = typeof input.body === 'string' ? input.body.replace(/\r\n/g, '\n').trim() : '';
  const tags = Array.isArray(input.tags) ? [...new Set(input.tags.map(t => String(t).trim().replace(/^#/, '')).filter(Boolean))] : [];
  if (!title || title.length > 200 || /[\r\n]/.test(title) || CONTROL.test(title)) bad('Tiêu đề cần 1–200 ký tự trên một dòng.');
  if (body.length > 20000 || CONTROL.test(body)) bad('Nội dung tối đa 20.000 ký tự, không chứa ký tự điều khiển.');
  if (tags.length > 10 || tags.some(t => !TAG.test(t))) bad('Tối đa 10 tag; mỗi tag chỉ gồm chữ, số, "-" hoặc "_".');
  if (typeof input.captureId !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(input.captureId)) bad('Thiếu mã chống gửi trùng.');
  return { title, body, tags, captureId: input.captureId };
}

export function renderCapture({ title, body, tags }, now = new Date()) {
  const front = stringify({ type: 'inbox', date: localDate(now), tags, source: 'andrew-brain' }, { lineWidth: 0 }).trimEnd();
  return `---\n${front}\n---\n\n# ${title}\n${body ? '\n' + body + '\n' : ''}`;
}

export function createCapture(root, { now = () => new Date() } = {}) {
  const absolute = path.resolve(root);
  const done = new Map(); // captureId -> result, so a retried/double-clicked request never writes twice.
  const inflight = new Map();

  async function inboxDir() {
    try {
      const rootStat = await fs.lstat(absolute);
      if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || await fs.realpath(absolute) !== absolute) throw new Error();
      const dir = path.join(absolute, INBOX);
      const stat = await fs.lstat(dir);
      if (!stat.isDirectory() || stat.isSymbolicLink() || await fs.realpath(dir) !== dir) throw new Error();
      return dir;
    } catch {
      throw new ReaderError(503, 'INBOX_UNAVAILABLE', 'Không mở được thư mục 00-inbox (phải là thư mục thật trong brain). Chưa ghi gì.');
    }
  }

  async function write(data) {
    const dir = await inboxDir();
    const at = now();
    const content = renderCapture(data, at);
    if (Buffer.byteLength(content) > 64 * 1024) throw new ReaderError(413, 'CAPTURE_TOO_LARGE', 'Ghi chú quá lớn cho Inbox.');
    const base = `${localDate(at)}-${slugify(data.title)}`;
    for (let i = 1; i <= 50; i++) {
      const name = i === 1 ? `${base}.md` : `${base}-${i}.md`;
      let handle;
      try {
        handle = await fs.open(path.join(dir, name), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644);
      } catch (e) {
        if (e.code === 'EEXIST') continue;
        throw new ReaderError(503, 'CAPTURE_FAILED', 'Chưa ghi được vào 00-inbox. Kiểm tra quyền ghi thư mục.');
      }
      try { await handle.writeFile(content, 'utf8'); } finally { await handle.close(); }
      return { path: `${INBOX}/${name}`, bytes: Buffer.byteLength(content) };
    }
    throw new ReaderError(409, 'CAPTURE_NAME_TAKEN', 'Đã có quá nhiều ghi chú cùng tên trong ngày. Đổi tiêu đề rồi thử lại.');
  }

  return async function capture(input) {
    const data = validateCapture(input);
    if (done.has(data.captureId)) return { ...done.get(data.captureId), duplicate: true };
    if (inflight.has(data.captureId)) return inflight.get(data.captureId);
    const job = write(data).then(result => { done.set(data.captureId, result); if (done.size > 500) done.delete(done.keys().next().value); return result; })
      .finally(() => inflight.delete(data.captureId));
    inflight.set(data.captureId, job);
    return job;
  };
}
