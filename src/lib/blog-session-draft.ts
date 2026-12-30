import type { Blog, ContentBlock } from "@/lib/site-config";

export const BLOG_DRAFT_PREFIX = "portfolio:blog-draft:v1:";
const MAX_RECORD = 800_000;
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
export type DraftFields = Pick<Blog, "title" | "excerpt" | "tags" | "featured" | "heroImage" | "publishedLabel" | "contentBlocks">;
export type DraftRecord = { version: 1; base: string; fields: DraftFields; omittedMedia: boolean };

export function blogDraftKey(userId: string, slug: string | null) {
  return BLOG_DRAFT_PREFIX + encodeURIComponent(userId) + ":" + (slug === null ? "new" : "existing:" + encodeURIComponent(slug));
}

export function sessionDraftStorage(): StoragePort | null {
  try { return typeof window === "undefined" ? null : window.sessionStorage; }
  catch { return null; }
}

export function draftFields(blog: Blog): DraftFields {
  const { title, excerpt, tags, featured, heroImage, publishedLabel, contentBlocks } = blog;
  return { title, excerpt, tags, featured, heroImage, publishedLabel, contentBlocks };
}

function stableJSON(value: unknown): string {
  return JSON.stringify(value, (_key, entry) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]))
      : entry);
}

export function sameDraftFields(a: Blog, b: Blog) {
  return stableJSON(draftFields(a)) === stableJSON(draftFields(b));
}

// Compare meaningful server content, not a mutable title-derived slug or an
// updated_at timestamp. Draft dates are not persisted by the current API.
export function blogRevision(blog: Blog, isNew: boolean) {
  if (isNew) return "new";
  const fields = draftFields(blog);
  const input = stableJSON({ ...fields, tags: fields.tags.slice().sort(), publishedLabel: blog.status === "draft" ? "" : fields.publishedLabel, status: blog.status });
  let a = 2166136261, b = 2246822519;
  for (let i = 0; i < input.length; i++) {
    a = Math.imul(a ^ input.charCodeAt(i), 16777619);
    b = Math.imul(b ^ input.charCodeAt(i), 3266489917);
  }
  return (a >>> 0).toString(16) + ":" + (b >>> 0).toString(16);
}

const urlField = /^(heroImage|url|src|href|poster|[a-z]+Url)$/i;
const credentialParameter = /^(token|access_token|refresh_token|signature|sig|api[_-]?key|password|authorization|x-amz-.+|x-goog-.+)$/i;

function unsafeMedia(value: string) {
  if (/^(blob:|data:|file:|javascript:)/i.test(value.trim()) || value.length > 8192) return true;
  try {
    const url = new URL(value, "https://portfolio.invalid");
    return Boolean(url.username || url.password || /\/storage\/v1\/(?:object\/sign|upload\/sign)\//i.test(url.pathname) ||
      [...url.searchParams.keys(), ...new URLSearchParams(url.hash.slice(1)).keys()].some(k => credentialParameter.test(k)));
  } catch { return false; }
}

function sanitizeFields(fields: DraftFields) {
  let omittedMedia = false;
  const text = JSON.stringify(fields, (key, value) => {
    if (typeof value === "string" && urlField.test(key) && unsafeMedia(value)) {
      omittedMedia = true;
      return "";
    }
    return value;
  });
  return { fields: JSON.parse(text) as DraftFields, omittedMedia };
}

function isBlock(value: unknown): value is ContentBlock {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const block = value as ContentBlock;
  return typeof block.id === "string" && typeof block.type === "string" &&
    Boolean(block.data && typeof block.data === "object" && !Array.isArray(block.data));
}

function isFields(value: unknown): value is DraftFields {
  if (!value || typeof value !== "object") return false;
  const f = value as DraftFields;
  return [f.title, f.excerpt, f.heroImage, f.publishedLabel].every(v => typeof v === "string") &&
    typeof f.featured === "boolean" && Array.isArray(f.tags) && f.tags.every(t => typeof t === "string") &&
    Array.isArray(f.contentBlocks) && f.contentBlocks.every(isBlock);
}

export function readBlogDraft(storage: StoragePort | null, key: string): { record: DraftRecord | null; unavailable: boolean } {
  if (!storage) return { record: null, unavailable: true };
  try {
    const raw = storage.getItem(key);
    if (!raw) return { record: null, unavailable: false };
    if (raw.length > MAX_RECORD) { storage.removeItem(key); return { record: null, unavailable: true }; }
    const candidate = JSON.parse(raw) as DraftRecord;
    if (candidate.version !== 1 || typeof candidate.base !== "string" || typeof candidate.omittedMedia !== "boolean" || !isFields(candidate.fields)) {
      storage.removeItem(key);
      return { record: null, unavailable: true };
    }
    const safe = sanitizeFields(candidate.fields);
    return { record: { ...candidate, fields: safe.fields, omittedMedia: candidate.omittedMedia || safe.omittedMedia }, unavailable: false };
  } catch { return { record: null, unavailable: true }; }
}

export function storeBlogDraft(storage: StoragePort | null, key: string, base: string, fields: DraftFields, previouslyOmitted = false) {
  if (!storage) return { stored: false, omittedMedia: false };
  try {
    const safe = sanitizeFields(fields);
    const omittedMedia = safe.omittedMedia || previouslyOmitted;
    const raw = JSON.stringify({ version: 1, base, fields: safe.fields, omittedMedia } satisfies DraftRecord);
    if (raw.length > MAX_RECORD) return { stored: false, omittedMedia };
    storage.setItem(key, raw);
    return { stored: true, omittedMedia };
  } catch { return { stored: false, omittedMedia: false }; }
}

export function removeBlogDraft(storage: StoragePort | null, key: string) {
  try { storage?.removeItem(key); } catch { /* browser storage unavailable */ }
}

export function clearBlogDrafts(storage = sessionDraftStorage(), keepUserId?: string) {
  if (!storage) return;
  try {
    const retainPrefix = keepUserId ? BLOG_DRAFT_PREFIX + encodeURIComponent(keepUserId) + ":" : null;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) {
      if (key?.startsWith(BLOG_DRAFT_PREFIX) && (!retainPrefix || !key.startsWith(retainPrefix))) storage.removeItem(key);
    }
  } catch { /* storage disabled */ }
}
