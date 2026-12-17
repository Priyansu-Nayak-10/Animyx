'use client';

import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';

interface LibraryEditModalProps {
  entry: LibraryEntry;
  onClose: () => void;
  onSave: (malId: number, patch: { notes: string | null; tags: string[] }) => Promise<boolean | void>;
}

export function LibraryEditModal({ entry, onClose, onSave }: LibraryEditModalProps) {
  const [notes, setNotes] = useState(entry.notes ?? '');
  const [tagsRaw, setTagsRaw] = useState((entry.tags ?? []).join(', '));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await onSave(entry.anilist_id, { notes: notes.trim() || null, tags });
    setSaving(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit notes and tags"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-elevated p-6 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-text">Edit Entry</h2>
            <p className="text-xs text-muted">{entry.title || `Anime #${entry.anilist_id}`}</p>
          </div>
          <button
            type="button"
            aria-label="Close edit dialog"
            onClick={onClose}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="entry-tags" className="block text-xs font-medium text-muted">
              Tags (comma-separated)
            </label>
            <input
              id="entry-tags"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="e.g. comfort, rewatch, peak"
              className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-text"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="entry-notes" className="block text-xs font-medium text-muted">
              Notes
            </label>
            <textarea
              id="entry-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Personal thoughts, episode notes..."
              className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-text"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-border bg-surface px-4 text-sm text-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="accent-gradient min-h-11 rounded-xl px-5 text-sm font-semibold text-white cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
