'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

export function SearchBar({
  placeholder = 'Search anime',
  enableGlobalShortcut = false,
}: {
  placeholder?: string;
  enableGlobalShortcut?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableGlobalShortcut]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    router.push(`/discover?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      aria-label="Search anime"
      className="relative flex h-10 w-full max-w-[340px] items-center rounded-[14px] border border-[#2a2640] bg-[#1a172a] px-3 transition-colors focus-within:border-[#c4b5fd] motion-reduce:transition-none"
    >
      <Search
        className="mr-2.5 h-4 w-4 shrink-0 text-[#8f89ae]"
        strokeWidth={1.8}
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label="Search anime"
        className="w-full min-w-0 bg-transparent text-sm text-[#f3f0ff] placeholder:text-[#8f89ae] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd className="ml-2 shrink-0 rounded-md border border-[#2f2a4d] bg-[#12101a] px-1.5 py-0.5 font-sans text-[11px] font-medium text-[#9d97bd]">
        Ctrl K
      </kbd>
    </form>
  );
}
