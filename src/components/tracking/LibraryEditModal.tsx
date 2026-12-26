'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Loader2, RotateCw, X } from 'lucide-react';
import type { LibraryEntry } from '@/components/providers/LibraryProvider';
import { usePendingStatus } from '@/hooks/usePendingStatus';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

interface LibraryEditModalProps {
  entry: LibraryEntry;
  onClose: () => void;
  onSave: (malId: number, patch: { notes: string | null; tags: string[] }) => Promise<boolean | void>;
}

export function LibraryEditModal({ entry, onClose, onSave }: LibraryEditModalProps) {
  const [notes, setNotes] = useState(entry.notes ?? '');
  const [tagsRaw, setTagsRaw] = useState((entry.tags ?? []).join(', '));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const savingRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pending = usePendingStatus({
    slowAfterMs: 8000,
    timeoutMs: 15000,
    timeoutMessage: 'Saving took too long. Your changes were not confirmed.',
  });

  const saving = pending.isPending;
  useModalFocusTrap(true, dialogRef, () => {
    if (!saving) onClose();
  });

  const performSave = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setErrorMessage(null);

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    let timedOut = false;
    const runId = pending.start(() => {
      timedOut = true;
      savingRef.current = false;
      setErrorMessage('Saving took too long. Please try again.');
    });

    try {
      const result = await onSave(entry.anilist_id, {
        notes: notes.trim() || null,
        tags,
      });

      if (timedOut) return;

      if (result === false) {
        const msg = 'Could not save changes. Please try again.';
        setErrorMessage(msg);
        pending.fail(msg, runId);
        return;
      }

      pending.reset();
      onClose();
    } catch {
      if (timedOut) return;
      const msg = 'Could not save changes. Please try again.';
      setErrorMessage(msg);
      pending.fail(msg, runId);
    } finally {
      savingRef.current = false;
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performSave();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit notes and tags"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md rounded-2xl border border-border bg-elevated p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-text">Edit Entry</h2>
            <p className="text-xs text-muted">{entry.title || `Anime #${entry.anilist_id}`}</p>
          </div>
          <button
            type="button"
            disabled={saving}
            aria-label="Close edit dialog"
            onClick={onClose}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} aria-busy={saving} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="entry-tags" className="block text-xs font-medium text-muted">
              Tags (comma-separated)
            </label>
            <input
              id="entry-tags"
              type="text"
              disabled={saving}
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="e.g. Favourite, Rewatch"
              className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-text disabled:opacity-60"
            />
            <p className="text-[11px] text-muted">
              Type labels separated by commas (e.g. Favourite, Rewatch) and click Save.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="entry-notes" className="block text-xs font-medium text-muted">
              Notes
            </label>
            <textarea
              id="entry-notes"
              rows={4}
              disabled={saving}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Personal thoughts, episode notes..."
              className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-text disabled:opacity-60"
            />
          </div>

          {pending.isSlow && (
            <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-[#c4b5fd]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Still loading…</span>
            </p>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-status-dropped/35 bg-[#1a1114] px-3 py-2 text-xs text-[#fca5a5]"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => void performSave()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[linear-gradient(135deg,#7c3aed,#c026d3)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-95 cursor-pointer"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-11 rounded-xl border border-border bg-surface px-4 text-sm text-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="accent-gradient inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving…' : 'Save'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
