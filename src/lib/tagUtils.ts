export const MAX_TAG_LENGTH = 24;
export const MAX_TAGS_PER_ENTRY = 20;

export function normalizeTag(raw: string): string {
  return raw.trim().slice(0, MAX_TAG_LENGTH);
}

/**
 * Sanitizes already-stored tags (trims, drops empty values, deduplicates
 * case-insensitively keeping first seen casing) WITHOUT truncating or
 * dropping existing tags that predate current length/count limits.
 */
export function sanitizeExistingTags(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const result: string[] = [];
  const seenLower = new Set<string>();

  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seenLower.has(lower)) continue;
    seenLower.add(lower);
    result.push(clean);
  }

  return result;
}

/**
 * Merges a submitted tag array against existing stored tags: existing tags are
 * preserved without truncation, while newly added tags are trimmed and
 * constrained by MAX_TAG_LENGTH and MAX_TAGS_PER_ENTRY.
 */
export function mergeSubmittedTags(submitted: unknown, existing: unknown): string[] {
  const existingClean = sanitizeExistingTags(existing);
  const existingLower = new Set(existingClean.map((t) => t.toLowerCase()));
  if (!Array.isArray(submitted)) return existingClean;

  const result: string[] = [];
  const seenLower = new Set<string>();

  for (const item of submitted) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seenLower.has(lower)) continue;

    if (existingLower.has(lower)) {
      seenLower.add(lower);
      result.push(trimmed);
      continue;
    }

    if (result.length >= MAX_TAGS_PER_ENTRY) continue;
    const bounded = normalizeTag(trimmed);
    if (!bounded) continue;
    const boundedLower = bounded.toLowerCase();
    if (seenLower.has(boundedLower)) continue;
    seenLower.add(boundedLower);
    result.push(bounded);
  }

  return result;
}

/**
 * Normalizes an array of raw tag strings: trims, drops empty values,
 * blocks case-insensitive duplicates (keeping first seen casing),
 * and enforces length and count limits.
 */
export function normalizeTags(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const result: string[] = [];
  const seenLower = new Set<string>();

  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const clean = normalizeTag(item);
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seenLower.has(lower)) continue;
    seenLower.add(lower);
    result.push(clean);
    if (result.length >= MAX_TAGS_PER_ENTRY) break;
  }

  return result;
}

export function validateTagInput(
  existing: string[],
  raw: string,
): { ok: true; tag: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Tag cannot be empty.' };
  }
  if (trimmed.length > MAX_TAG_LENGTH) {
    return {
      ok: false,
      error: `Tags can be at most ${MAX_TAG_LENGTH} characters.`,
    };
  }
  const lower = trimmed.toLowerCase();
  if (existing.some((t) => t.toLowerCase() === lower)) {
    return { ok: false, error: 'That tag is already added.' };
  }
  if (existing.length >= MAX_TAGS_PER_ENTRY) {
    return {
      ok: false,
      error: `You can add up to ${MAX_TAGS_PER_ENTRY} tags per anime.`,
    };
  }
  return { ok: true, tag: trimmed };
}

export function addTagToList(
  existing: string[],
  raw: string,
): { ok: true; tags: string[]; added: string } | { ok: false; error: string } {
  const cleanExisting = sanitizeExistingTags(existing);
  const check = validateTagInput(cleanExisting, raw);
  if (!check.ok) return check;
  return { ok: true, tags: [...cleanExisting, check.tag], added: check.tag };
}

export function removeTagFromList(existing: string[], tagToRemove: string): string[] {
  const lower = tagToRemove.trim().toLowerCase();
  if (!lower) return sanitizeExistingTags(existing);
  return sanitizeExistingTags(existing).filter((t) => t.toLowerCase() !== lower);
}

export function collectUniqueUserTags(
  entries: Iterable<{ tags?: string[] | null }>,
): string[] {
  const seenLower = new Set<string>();
  const result: string[] = [];
  for (const entry of entries) {
    for (const raw of entry.tags ?? []) {
      const clean = typeof raw === 'string' ? raw.trim() : '';
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seenLower.has(lower)) continue;
      seenLower.add(lower);
      result.push(clean);
    }
  }
  return result.sort((a, b) => a.localeCompare(b));
}
