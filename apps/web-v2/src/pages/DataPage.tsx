import { useState, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button, Card, Input, useToast } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { useLibrary } from '../hooks/useLibrary';
import { supabase } from '../lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import type { AnimeStatus } from '../types/anime';

function mapMalStatus(raw: string): AnimeStatus {
  const v = raw.toLowerCase();
  if (v === 'completed') return 'completed';
  if (v === 'watching' || v === 'current') return 'watching';
  if (v === 'dropped') return 'dropped';
  return 'plan';
}

export function DataPage() {
  const { user } = useAuth();
  const { items } = useLibrary();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [malLoading, setMalLoading] = useState(false);
  const [anilistUser, setAnilistUser] = useState('');
  const [anilistLoading, setAnilistLoading] = useState(false);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    downloadFile(JSON.stringify(items, null, 2), 'animyx-library.json', 'application/json');
    showToast('Exported JSON', 'success');
  };

  const exportCsv = () => {
    const headers = ['mal_id', 'title', 'status', 'next_episode', 'total_episodes', 'user_rating'];
    const rows = items.map((i) =>
      [i.mal_id, `"${(i.title || '').replace(/"/g, '""')}"`, i.status, i.next_episode, i.total_episodes, i.user_rating ?? ''].join(','),
    );
    downloadFile([headers.join(','), ...rows].join('\n'), 'animyx-library.csv', 'text/csv');
    showToast('Exported CSV', 'success');
  };

  const handleMalXml = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    setMalLoading(true);
    try {
      const text = await file.text();
      const doc = new DOMParser().parseFromString(text, 'text/xml');
      const nodes = Array.from(doc.querySelectorAll('anime'));
      const rows = nodes
        .map((node) => {
          const malId = Number(node.querySelector('series_animedb_id')?.textContent || 0);
          if (!malId) return null;
          return {
            user_id: user.id,
            mal_id: malId,
            title: (node.querySelector('series_title')?.textContent || `Anime #${malId}`).slice(0, 255),
            status: mapMalStatus(node.querySelector('my_status')?.textContent || ''),
            next_episode: Math.max(0, Number(node.querySelector('my_watched_episodes')?.textContent || 0)),
            total_episodes: Math.max(0, Number(node.querySelector('series_episodes')?.textContent || 0)),
            user_rating: Number(node.querySelector('my_score')?.textContent || 0) || null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      for (let i = 0; i < rows.length; i += 50) {
        const { error } = await supabase
          .from('followed_anime')
          .upsert(rows.slice(i, i + 50), { onConflict: 'user_id,mal_id' });
        if (error) throw error;
      }

      void queryClient.invalidateQueries({ queryKey: ['followed_anime', user.id] });
      showToast(`Imported ${rows.length} anime from MAL XML`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'MAL import failed', 'error');
    } finally {
      setMalLoading(false);
    }
  };

  const handleAnilistImport = async () => {
    if (!anilistUser.trim() || !user?.id) return;
    setAnilistLoading(true);
    try {
      const query = `
        query ($userName: String) {
          MediaListCollection(userName: $userName, type: ANIME) {
            lists {
              entries {
                status
                progress
                score(format: POINT_10)
                media {
                  id
                  idMal
                  episodes
                  title { english romaji }
                  coverImage { large }
                }
              }
            }
          }
        }
      `;
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { userName: anilistUser.trim() } }),
      });
      if (!res.ok) throw new Error('Could not fetch AniList profile');
      const json = (await res.json()) as {
        data?: {
          MediaListCollection?: {
            lists?: Array<{
              entries: Array<{
                status: string;
                progress: number;
                score: number;
                media: {
                  id: number;
                  idMal: number | null;
                  episodes: number | null;
                  title: { english?: string | null; romaji?: string | null };
                  coverImage?: { large?: string | null };
                };
              }>;
            }>;
          };
        };
      };

      const entries = (json.data?.MediaListCollection?.lists ?? []).flatMap((l) => l.entries);
      const rows = entries
        .filter((e) => e.media?.idMal)
        .map((e) => ({
          user_id: user.id,
          mal_id: e.media.idMal as number,
          anilist_id: e.media.id,
          title: (e.media.title.english || e.media.title.romaji || `Anime #${e.media.idMal}`).slice(0, 255),
          image: e.media.coverImage?.large || null,
          status: mapMalStatus(e.status),
          next_episode: e.progress || 0,
          total_episodes: e.media.episodes || 0,
          user_rating: e.score > 0 ? e.score : null,
        }));

      for (let i = 0; i < rows.length; i += 50) {
        const { error } = await supabase
          .from('followed_anime')
          .upsert(rows.slice(i, i + 50), { onConflict: 'user_id,mal_id' });
        if (error) throw error;
      }

      void queryClient.invalidateQueries({ queryKey: ['followed_anime', user.id] });
      showToast(`Imported ${rows.length} anime from AniList`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AniList import failed', 'error');
    } finally {
      setAnilistLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Import &amp; Export</h1>
        <p className="text-xs text-[var(--text-secondary)]">Back up your {items.length} tracked anime or import from MAL / AniList.</p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-base font-bold">Export Library</h2>
        <div className="flex flex-wrap gap-3">
          <Button size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportJson}>
            Download JSON
          </Button>
          <Button size="sm" variant="secondary" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv}>
            Download CSV
          </Button>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-base font-bold">Import MyAnimeList (.xml)</h2>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] py-8 text-xs text-[var(--text-muted)] hover:border-[var(--border-active)]">
          <Upload className="mb-2 h-5 w-5" />
          <span>{malLoading ? 'Importing...' : 'Click to upload animelist.xml'}</span>
          <input type="file" accept=".xml,text/xml,application/xml" onChange={handleMalXml} disabled={malLoading} className="hidden" />
        </label>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-base font-bold">Import from AniList (Public Username)</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <Input
              label="AniList Username"
              placeholder="e.g. Josh"
              value={anilistUser}
              onChange={(e) => setAnilistUser(e.target.value)}
            />
          </div>
          <Button loading={anilistLoading} onClick={handleAnilistImport}>
            Import AniList
          </Button>
        </div>
      </Card>
    </div>
  );
}
