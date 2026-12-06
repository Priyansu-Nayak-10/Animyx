'use client';

import { RotateCcw } from 'lucide-react';
import type { JikanGenre } from '@/lib/jikan/types';

export interface DiscoverFilterValues {
  q: string;
  genres: string;
  year: string;
  season: string;
  type: string;
  status: string;
  min_score: string;
  order_by: string;
}

interface FilterPanelProps {
  values: DiscoverFilterValues;
  genres: JikanGenre[];
  onChange: (key: keyof DiscoverFilterValues, value: string) => void;
  onReset: () => void;
}

export function FilterPanel({ values, genres, onChange, onReset }: FilterPanelProps) {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 30 }, (_, i) => String(currentYear + 1 - i));

  return (
    <div className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-4">
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
        <select
          aria-label="Filter by genre"
          value={values.genres}
          onChange={(e) => onChange('genres', e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">All Genres</option>
          {genres.map((g) => (
            <option key={g.mal_id} value={String(g.mal_id)}>
              {g.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by year"
          value={values.year}
          onChange={(e) => onChange('year', e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">Any Year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by season"
          value={values.season}
          onChange={(e) => onChange('season', e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">Any Season</option>
          <option value="winter">Winter</option>
          <option value="spring">Spring</option>
          <option value="summer">Summer</option>
          <option value="fall">Fall</option>
        </select>

        <select
          aria-label="Filter by format"
          value={values.type}
          onChange={(e) => onChange('type', e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">All Formats</option>
          <option value="tv">TV</option>
          <option value="movie">Movie</option>
          <option value="ova">OVA</option>
          <option value="ona">ONA</option>
          <option value="special">Special</option>
        </select>

        <select
          aria-label="Filter by status"
          value={values.status}
          onChange={(e) => onChange('status', e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">All Statuses</option>
          <option value="airing">Airing</option>
          <option value="complete">Completed</option>
          <option value="upcoming">Upcoming</option>
        </select>

        <select
          aria-label="Minimum score"
          value={values.min_score}
          onChange={(e) => onChange('min_score', e.target.value)}
          className="h-11 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
        >
          <option value="">Min Score</option>
          <option value="8">8.0+</option>
          <option value="7">7.0+</option>
          <option value="6">6.0+</option>
        </select>

        <div className="flex gap-2">
          <select
            aria-label="Sort by"
            value={values.order_by}
            onChange={(e) => onChange('order_by', e.target.value)}
            className="h-11 flex-1 rounded-xl border border-[#2A2A38] bg-[#0B0B10] px-3 text-xs text-[#F2F2F7]"
          >
            <option value="members">Popular</option>
            <option value="score">Top Rated</option>
            <option value="start_date">Newest</option>
            <option value="title">Title A–Z</option>
          </select>

          <button
            type="button"
            aria-label="Reset filters"
            onClick={onReset}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#2A2A38] bg-[#1C1C27] text-[#9A9AB0] hover:border-[#A78BFA]/50 hover:text-[#F2F2F7] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
