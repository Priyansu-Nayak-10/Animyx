import { describe, expect, it } from 'vitest';
import {
  addTagToList,
  collectUniqueUserTags,
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_ENTRY,
  mergeSubmittedTags,
  normalizeTags,
  removeTagFromList,
  validateTagInput,
} from '../tagUtils';

describe('tagUtils validation and normalization', () => {
  it('trims, drops empty tags, and blocks case-insensitive duplicates', () => {
    expect(normalizeTags(['  Favourite ', '', '  ', 'favourite', 'Rewatch', 'REWATCH'])).toEqual([
      'Favourite',
      'Rewatch',
    ]);

    expect(validateTagInput(['Favourite'], '  ')).toEqual({
      ok: false,
      error: 'Tag cannot be empty.',
    });
    expect(validateTagInput(['Favourite'], 'favourite')).toEqual({
      ok: false,
      error: 'That tag is already added.',
    });
    expect(validateTagInput(['Favourite'], '  Peak  ')).toEqual({
      ok: true,
      tag: 'Peak',
    });
  });

  it('enforces max tag length and max tags per entry', () => {
    const tooLong = 'a'.repeat(MAX_TAG_LENGTH + 1);
    expect(validateTagInput([], tooLong).ok).toBe(false);

    const fullList = Array.from({ length: MAX_TAGS_PER_ENTRY }, (_, i) => `Tag${i}`);
    expect(validateTagInput(fullList, 'Extra').ok).toBe(false);
    expect(normalizeTags([...fullList, 'Extra'])).toHaveLength(MAX_TAGS_PER_ENTRY);
  });

  it('adds, removes case-insensitively, and collects unique user tags', () => {
    const added = addTagToList(['Comfort'], '  Rewatch ');
    expect(added).toEqual({ ok: true, tags: ['Comfort', 'Rewatch'], added: 'Rewatch' });

    const removed = removeTagFromList(['Comfort', 'Rewatch'], 'rewatch');
    expect(removed).toEqual(['Comfort']);

    const unique = collectUniqueUserTags([
      { tags: ['Rewatch', 'Comfort'] },
      { tags: ['rewatch', 'Action'] },
    ]);
    expect(unique).toEqual(['Action', 'Comfort', 'Rewatch']);
  });

  it('preserves existing tags longer than MAX_TAG_LENGTH without truncating or blocking saves', () => {
    const legacyLongTag = 'A'.repeat(MAX_TAG_LENGTH + 10);
    const added = addTagToList([legacyLongTag], 'Peak');
    expect(added).toEqual({ ok: true, tags: [legacyLongTag, 'Peak'], added: 'Peak' });

    const removed = removeTagFromList([legacyLongTag, 'Peak'], 'peak');
    expect(removed).toEqual([legacyLongTag]);

    const merged = mergeSubmittedTags(
      [legacyLongTag, 'B'.repeat(MAX_TAG_LENGTH + 5)],
      [legacyLongTag],
    );
    expect(merged).toEqual([legacyLongTag, 'B'.repeat(MAX_TAG_LENGTH)]);

    expect(collectUniqueUserTags([{ tags: [legacyLongTag] }])).toEqual([legacyLongTag]);
  });
});
