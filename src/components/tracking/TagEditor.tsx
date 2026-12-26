'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { MAX_TAG_LENGTH, validateTagInput } from '@/lib/tagUtils';
import { cn } from '@/lib/utils';

interface TagEditorProps {
  tags: string[];
  existingTags?: string[];
  onAddTag: (tag: string) => Promise<void> | void;
  onRemoveTag: (tag: string) => Promise<void> | void;
  disabled?: boolean;
  variant?: 'inline' | 'popover';
  placeholder?: string;
}

export function TagEditor({
  tags,
  existingTags = [],
  onAddTag,
  onRemoveTag,
  disabled = false,
  variant = 'inline',
  placeholder = 'Add tags…',
}: TagEditorProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const suggestions = useMemo(() => {
    const activeLower = new Set(tags.map((t) => t.toLowerCase()));
    return existingTags
      .filter((t) => !activeLower.has(t.toLowerCase()))
      .slice(0, variant === 'popover' ? 6 : 8);
  }, [existingTags, tags, variant]);

  const handleAdd = async (raw: string) => {
    if (disabled || busy) return;
    const check = validateTagInput(tags, raw);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onAddTag(check.tag);
      setInput('');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void handleAdd(input);
  };

  const handleRemove = async (tag: string) => {
    if (disabled || busy) return;
    setError(null);
    setBusy(true);
    try {
      await onRemoveTag(tag);
    } finally {
      setBusy(false);
    }
  };

  const isDisabled = disabled || busy;

  return (
    <div
      className={cn(
        'space-y-2.5',
        variant === 'popover' && 'w-full',
      )}
      onClick={(e) => e.stopPropagation()}
    >
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-[rgba(196,181,253,0.22)] bg-[rgba(124,58,237,0.16)] py-0.5 pr-1 pl-2.5 text-[11px] font-medium text-[#e9d5ff]"
            >
              <span className="truncate">{tag}</span>
              <button
                type="button"
                disabled={isDisabled}
                aria-label={`Remove tag ${tag}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleRemove(tag);
                }}
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[#c4b5fd] transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={input}
          disabled={isDisabled}
          maxLength={MAX_TAG_LENGTH + 4}
          onChange={(e) => {
            setInput(e.target.value);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          aria-label="Add tag"
          className={cn(
            'min-w-0 flex-1 rounded-xl border border-[rgba(196,181,253,0.14)] bg-[#0d0d15] px-3 text-xs text-[#f5f3ff] placeholder:text-[#7a76a0] outline-none transition-colors focus:border-[#7c3aed] disabled:opacity-50',
            variant === 'popover' ? 'h-8' : 'h-10',
          )}
        />
        <button
          type="submit"
          disabled={isDisabled || !input.trim()}
          aria-label="Add tag"
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-xl border border-[rgba(196,181,253,0.18)] bg-[#191927] text-[#e9d5ff] transition-colors hover:border-[#a855f7] hover:bg-[#231f38] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed',
            variant === 'popover' ? 'h-8 w-8' : 'h-10 px-3 text-xs font-semibold gap-1',
          )}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {variant === 'inline' && <span>Add</span>}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-[11px] font-medium text-[#fca5a5]">
          {error}
        </p>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-1">
          <p className="text-[10px] font-medium tracking-wide text-[#7a76a0] uppercase">
            Your tags
          </p>
          <div className="flex flex-wrap gap-1">
            {suggestions.map((tag) => (
              <button
                key={tag}
                type="button"
                disabled={isDisabled}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleAdd(tag);
                }}
                className="rounded-full border border-white/10 bg-[#14131c] px-2 py-0.5 text-[10.5px] text-[#b9b5d6] transition-colors hover:border-[#a855f7]/60 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
