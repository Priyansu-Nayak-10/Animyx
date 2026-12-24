'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

interface DeleteConfirmModalProps {
  open: boolean;
  mode: 'data' | 'account';
  busy: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (confirmationText: string) => Promise<void> | void;
}

export function DeleteConfirmModal({
  open,
  mode,
  busy,
  error,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [typed, setTyped] = useState('');
  const titleId = useId();
  const inputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      setTyped('');
      dialogRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (openerRef.current && typeof openerRef.current.focus === 'function') {
        openerRef.current.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!busy) onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled)',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const isAccount = mode === 'account';
  const canConfirm = typed === 'DELETE' && !busy;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    void onConfirm(typed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[480px] rounded-[24px] border border-[#7f2a2a] bg-[#14131c] p-6 shadow-2xl"
      >
        <h2 id={titleId} className="text-xl font-bold text-[#fca5a5]">
          {isAccount ? 'Delete your account?' : 'Delete your data?'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#a9a5c4]">
          {isAccount
            ? 'This permanently deletes your account, library, follows, Telegram link, and settings. It cannot be undone. We suggest exporting your data first.'
            : 'This permanently deletes your library, release & studio follows, dub watches, Telegram link, and notification preferences. Your account will stay.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor={inputId} className="block text-xs font-semibold text-[#f2f0fa]">
              Type DELETE to confirm
            </label>
            <input
              id={inputId}
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              className="h-11 w-full rounded-[12px] border border-[#7f2a2a] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa] placeholder:text-[#a9a5c4]/60 outline-none focus:border-[#dc2626]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#fca5a5]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="h-11 rounded-[12px] border border-[#26233b] bg-[#1a1826] px-5 text-sm font-semibold text-[#f2f0fa] transition-colors hover:border-[#3a2a63] disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canConfirm}
              className="h-11 rounded-[12px] bg-[#dc2626] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy
                ? isAccount
                  ? 'Deleting account...'
                  : 'Deleting data...'
                : isAccount
                  ? 'Delete account'
                  : 'Delete my data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
