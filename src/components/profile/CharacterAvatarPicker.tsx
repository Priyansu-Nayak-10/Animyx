'use client';

import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Search, Sparkles, X } from 'lucide-react';
import {
  CHARACTER_COLLECTIONS,
  CHARACTER_FRANCHISES,
  filterCharacterAvatars,
  getActiveCharacterAvatars,
  type CharacterAvatarEntry,
  type CharacterCollectionId,
  type CharacterFranchiseId,
} from '@/config/characterAvatars';
import { cn } from '@/lib/utils';

interface CharacterAvatarPickerProps {
  currentAvatarUrl: string | null;
  onBack: () => void;
  onClose: () => void;
  onSelect: (entry: CharacterAvatarEntry) => void;
}

function CharacterTile({
  entry,
  selected,
  onClick,
}: {
  entry: CharacterAvatarEntry;
  selected: boolean;
  onClick: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${entry.characterName} — ${entry.formLabel} (${entry.franchiseTitle})`}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-[16px] border border-[#26233b] bg-[#0b0a10] text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
        selected
          ? 'border-[#a855f7] ring-2 ring-[#a855f7]/70'
          : 'hover:border-[#3a2a63] hover:bg-[#1a1826]',
      )}
    >
      <div className="relative mx-auto mt-2.5 aspect-square w-[84%] overflow-hidden rounded-full border border-[#26233b] bg-[#1a1826]">
        {!imgFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entry.imageUrl}
            alt=""
            loading="lazy"
            onError={() => setImgFailed(true)}
            style={{ objectPosition: entry.objectPosition ?? '50% 18%' }}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(135deg,#6d28d9,#c026d3)] text-xl font-bold text-white">
            {entry.characterName.slice(0, 1).toUpperCase()}
          </div>
        )}

        {selected && (
          <span
            aria-hidden="true"
            className="absolute right-1 bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#a855f7] text-white shadow-md"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-0.5 p-2.5 text-center">
        <p className="truncate text-xs font-semibold text-[#f2f0fa]">
          {entry.characterName}
        </p>
        <p className="truncate text-[11px] text-[#a9a5c4]">
          {entry.franchiseTitle}
        </p>
      </div>
    </button>
  );
}

export function CharacterAvatarPicker({
  currentAvatarUrl,
  onBack,
  onClose,
  onSelect,
}: CharacterAvatarPickerProps) {
  const allEntries = useMemo(() => getActiveCharacterAvatars(), []);

  const [collection, setCollection] = useState<CharacterCollectionId>('all');
  const [franchiseId, setFranchiseId] = useState<CharacterFranchiseId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);

  const initialMatch = useMemo(
    () => allEntries.find((e) => e.imageUrl === currentAvatarUrl) ?? allEntries[0] ?? null,
    [allEntries, currentAvatarUrl],
  );
  const [previewId, setPreviewId] = useState<string | null>(initialMatch?.id ?? null);

  const visibleFranchises = useMemo(() => {
    if (collection === 'all') return CHARACTER_FRANCHISES;
    return CHARACTER_FRANCHISES.filter((f) => f.collections.includes(collection));
  }, [collection]);

  const filteredEntries = useMemo(
    () =>
      filterCharacterAvatars(allEntries, {
        collection,
        franchiseId,
        query,
      }),
    [allEntries, collection, franchiseId, query],
  );

  const activePreview = useMemo(() => {
    if (previewId) {
      const found = filteredEntries.find((e) => e.id === previewId) ?? allEntries.find((e) => e.id === previewId);
      if (found) return found;
    }
    return filteredEntries[0] ?? null;
  }, [allEntries, filteredEntries, previewId]);

  const previewImgFailed =
    activePreview !== null && activePreview.imageUrl === failedPreviewUrl;

  const handleCollectionChange = (nextCollection: CharacterCollectionId) => {
    setCollection(nextCollection);
    if (nextCollection !== 'all' && franchiseId !== 'all') {
      const franchise = CHARACTER_FRANCHISES.find((f) => f.id === franchiseId);
      if (franchise && !franchise.collections.includes(nextCollection)) {
        setFranchiseId('all');
      }
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Edit Profile"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#26233b] bg-[#1a1826] text-[#a9a5c4] transition-colors hover:border-[#3a2a63] hover:text-[#f2f0fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 truncate text-lg font-bold text-[#f2f0fa]">
              <Sparkles className="h-4 w-4 shrink-0 text-[#c084fc]" aria-hidden="true" />
              <span>Anime Character Gallery</span>
            </h2>
            <p className="truncate text-xs text-[#a9a5c4]">
              Anime characters · {filteredEntries.length} available
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#26233b] bg-[#1a1826] text-[#a9a5c4] transition-colors hover:border-[#3a2a63] hover:text-[#f2f0fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#a9a5c4]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search character, anime, or form..."
          aria-label="Search anime characters"
          className="h-10 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] pr-9 pl-10 text-sm text-[#f2f0fa] placeholder:text-[#7a76a0] outline-none transition-colors focus:border-[#a855f7]"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery('')}
            className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#a9a5c4] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Editorial Collection Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CHARACTER_COLLECTIONS.map((col) => {
          const active = collection === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => handleCollectionChange(col.id)}
              aria-pressed={active}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
                active
                  ? 'bg-[linear-gradient(135deg,#7c3aed,#c026d3)] text-white shadow-[0_0_16px_rgba(168,85,247,0.35)]'
                  : 'border border-[#26233b] bg-[#1a1826] text-[#a9a5c4] hover:border-[#3a2a63] hover:text-[#f2f0fa]',
              )}
            >
              {col.label}
            </button>
          );
        })}
      </div>

      {/* Franchise Filter Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => setFranchiseId('all')}
          aria-pressed={franchiseId === 'all'}
          className={cn(
            'shrink-0 rounded-[10px] px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
            franchiseId === 'all'
              ? 'border border-[#a855f7] bg-[#a855f7]/15 text-[#e9d5ff]'
              : 'border border-[#26233b] bg-[#0b0a10] text-[#a9a5c4] hover:text-[#f2f0fa]',
          )}
        >
          All Anime
        </button>
        {visibleFranchises.map((f) => {
          const active = franchiseId === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFranchiseId(f.id)}
              aria-pressed={active}
              className={cn(
                'shrink-0 rounded-[10px] px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
                active
                  ? 'border border-[#a855f7] bg-[#a855f7]/15 text-[#e9d5ff]'
                  : 'border border-[#26233b] bg-[#0b0a10] text-[#a9a5c4] hover:text-[#f2f0fa]',
              )}
            >
              {f.title}
            </button>
          );
        })}
      </div>

      {/* Gallery + Preview Split */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_230px]">
        {/* Character Grid */}
        <div className="max-h-[340px] overflow-y-auto pr-1 [scrollbar-color:#4c1d95_#0b0a10] [scrollbar-width:thin]">
          {filteredEntries.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-[16px] border border-[#26233b] bg-[#0b0a10] p-6 text-center">
              <p className="text-sm font-semibold text-[#f2f0fa]">No matching characters</p>
              <p className="mt-1 text-xs text-[#a9a5c4]">
                Try a different search term or reset your franchise filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCollection('all');
                  setFranchiseId('all');
                  setQuery('');
                }}
                className="mt-3 rounded-[10px] border border-[#3a2a63] bg-[#1a1826] px-3.5 py-1.5 text-xs font-semibold text-[#c4b5fd] hover:text-white cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {filteredEntries.map((entry) => (
                <CharacterTile
                  key={entry.id}
                  entry={entry}
                  selected={activePreview?.id === entry.id}
                  onClick={() => setPreviewId(entry.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Sticky Preview Panel */}
        <div className="flex flex-col justify-between rounded-[16px] border border-[#3a2a63] bg-[#0b0a10] p-4">
          {activePreview ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-3 md:flex-col md:items-start">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-[#a855f7]/60 bg-[#1a1826] md:h-28 md:w-28">
                    {!previewImgFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activePreview.imageUrl}
                        alt={activePreview.characterName}
                        onError={() => setFailedPreviewUrl(activePreview.imageUrl)}
                        style={{ objectPosition: activePreview.objectPosition ?? '50% 18%' }}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(135deg,#6d28d9,#c026d3)] text-2xl font-bold text-white">
                        {activePreview.characterName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-[#f2f0fa]">
                      {activePreview.characterName}
                    </p>
                    <p className="text-xs font-medium text-[#c4b5fd]">
                      {activePreview.franchiseTitle}
                    </p>
                    <p className="text-[11px] leading-snug text-[#a9a5c4]">
                      {activePreview.formLabel}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-[#7a76a0]">
                  Source: {activePreview.sourceRef}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelect(activePreview)}
                className="mt-4 h-10 w-full rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
              >
                Apply Character
              </button>
            </>
          ) : (
            <p className="text-xs text-[#a9a5c4]">
              Select a character from the gallery to preview.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
