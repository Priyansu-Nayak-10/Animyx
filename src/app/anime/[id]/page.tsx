import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Star, Users, Award } from 'lucide-react';
import { AniListError, getAnimeDetail } from '@/lib/anilist/client';
import type { AnimeRelation } from '@/lib/anilist/types';
import { getAnimeTitle, getPosterUrl } from '@/lib/utils';
import { AnimeDetailActions } from '@/components/anime/AnimeDetailActions';
import { WatchLinks } from '@/components/anime/WatchLinks';
import { DetailSkeleton } from '@/components/ui/Skeletons';
import { SectionError } from '@/components/ui/SectionError';

interface AnimeDetailPageProps {
  params: Promise<{ id: string }>;
}

function formatRelationLabel(relType: string): string {
  return relType
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

async function AnimeDetailCore({ anilistId }: { anilistId: number }) {
  let anime;
  try {
    anime = await getAnimeDetail(anilistId);
  } catch (err) {
    if (err instanceof AniListError && err.status === 404) {
      notFound();
    }
    return <SectionError message="Can't reach the anime service right now" />;
  }

  const title = getAnimeTitle(anime);
  const poster = getPosterUrl(anime);
  const banner = anime.banner || poster;

  const topRank = anime.rankings.find((r) => r.type === 'RATED' && r.allTime) ?? anime.rankings[0];

  const infoRows = [
    { label: 'Studio', value: anime.studios.join(', ') || 'Unknown' },
    { label: 'Format', value: anime.format || 'Unknown' },
    { label: 'Status', value: anime.status },
    {
      label: 'Season',
      value: anime.season && anime.year ? `${anime.season} ${anime.year}` : anime.year ? String(anime.year) : 'TBA',
    },
    { label: 'Episodes', value: anime.episodes ? String(anime.episodes) : 'Unknown' },
    { label: 'Duration', value: anime.duration ? `${anime.duration} min` : 'Unknown' },
  ];

  const streamingLinks = anime.externalLinks
    .filter((l) => l.type === 'STREAMING')
    .map((l) => ({ name: l.site, url: l.url }));

  const groupedRelations = new Map<string, AnimeRelation[]>();
  for (const rel of anime.relations) {
    const key = formatRelationLabel(rel.relationType);
    const list = groupedRelations.get(key) ?? [];
    list.push(rel);
    groupedRelations.set(key, list);
  }

  return (
    <div className="space-y-8">
      {/* Banner Header */}
      <div className="relative overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#14141C]">
        {banner && (
          <div className="relative h-52 w-full md:h-64">
            <Image
              src={banner}
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover opacity-35 blur-[2px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14141C] via-[#14141C]/50 to-transparent" />
          </div>
        )}

        <div className="relative z-10 -mt-20 grid gap-6 px-6 pb-8 md:grid-cols-[200px_1fr] md:px-8">
          <div className="relative aspect-[2/3] w-40 overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#1C1C27] shadow-2xl md:w-full">
            {poster && (
              <Image src={poster} alt={title} fill priority sizes="200px" className="object-cover" />
            )}
          </div>

          <div className="space-y-4 pt-2 md:pt-14">
            <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
              {anime.score && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#1C1C27] px-3 py-1 font-semibold text-[#F2F2F7]">
                  <Star className="h-3.5 w-3.5 fill-[#FBBF24] text-[#FBBF24]" aria-hidden="true" />
                  {anime.score.toFixed(1)}
                </span>
              )}
              {topRank && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#2A2A38] bg-[#0B0B10]/70 px-3 py-1 text-[#9A9AB0]">
                  <Award className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                  Rank #{topRank.rank}
                </span>
              )}
              {anime.popularity && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#2A2A38] bg-[#0B0B10]/70 px-3 py-1 text-[#9A9AB0]">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {anime.popularity.toLocaleString()} fans
                </span>
              )}
            </div>

            <h1 className="font-heading text-2xl font-bold text-[#F2F2F7] sm:text-3xl">{title}</h1>

            <div className="flex flex-wrap gap-2">
              {anime.genres.map((g) => (
                <Link
                  key={g}
                  href={`/discover?genres=${encodeURIComponent(g)}`}
                  className="rounded-full border border-[#2A2A38] bg-[#1C1C27] px-3 py-1 text-xs text-[#9A9AB0] transition-colors hover:border-[#A78BFA]/60 hover:text-[#F2F2F7]"
                >
                  {g}
                </Link>
              ))}
            </div>

            <p className="text-sm leading-relaxed text-[#9A9AB0]">
              {anime.synopsis || 'No synopsis available.'}
            </p>
          </div>
        </div>
      </div>

      {/* Library + Wishlist + Custom Lists + 3 Alert Toggles */}
      <section className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-6">
        <AnimeDetailActions
          anilistId={anilistId}
          snapshot={{
            mal_id: anime.malId ?? null,
            title,
            image_url: poster || null,
            format: anime.format ?? null,
            episodes_total: anime.episodes ?? null,
            duration_minutes: anime.duration ?? null,
            score: anime.score ?? null,
            genres: anime.genres ?? [],
            airing_status: anime.status ?? null,
          }}
        />
      </section>

      {/* Info Panel & Where to Watch */}
      <div className="grid gap-6 md:grid-cols-3">
        <section className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-6 md:col-span-2 space-y-4">
          <h2 className="font-heading text-lg font-semibold">Where to Watch</h2>
          <WatchLinks links={streamingLinks} />
        </section>

        <section className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-6 space-y-3">
          <h2 className="font-heading text-lg font-semibold">Information</h2>
          <dl className="space-y-2.5 text-xs">
            {infoRows.map((row) => (
              <div
                key={row.label}
                className="flex justify-between gap-4 border-b border-[#2A2A38]/60 pb-2 last:border-0"
              >
                <dt className="text-[#9A9AB0]">{row.label}</dt>
                <dd className="text-right font-medium text-[#F2F2F7]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Trailer */}
      {anime.trailer?.site === 'youtube' && anime.trailer.id && (
        <section className="rounded-2xl border border-[#2A2A38] bg-[#14141C] p-6 space-y-4">
          <h2 className="font-heading text-lg font-semibold">Trailer</h2>
          <div className="aspect-video overflow-hidden rounded-2xl border border-[#2A2A38] bg-black">
            <iframe
              title={`${title} trailer`}
              src={`https://www.youtube-nocookie.com/embed/${anime.trailer.id}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </section>
      )}

      {/* Characters */}
      {anime.characters.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">Characters</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-8">
            {anime.characters.map((c) => (
              <div
                key={c.id}
                className="overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#14141C]"
              >
                <div className="relative aspect-[2/3] w-full bg-[#1C1C27]">
                  {c.image && (
                    <Image
                      src={c.image}
                      alt={c.name}
                      fill
                      sizes="(max-width: 768px) 50vw, 14vw"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="p-2.5">
                  <p className="truncate text-xs font-semibold text-[#F2F2F7]">{c.name}</p>
                  <p className="text-[11px] text-[#9A9AB0]">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related (grouped by relation type) */}
      {groupedRelations.size > 0 && (
        <section className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">Related Anime</h2>
          <div className="space-y-4">
            {Array.from(groupedRelations.entries()).map(([relationLabel, items]) => (
              <div key={relationLabel} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A9AB0]">
                  {relationLabel}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {items.map((rel) => (
                    <Link
                      key={`${relationLabel}-${rel.id}`}
                      href={`/anime/${rel.id}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-[#2A2A38] bg-[#14141C] px-4 py-3 text-xs transition-colors hover:border-[#A78BFA]/50"
                    >
                      <span className="truncate font-medium text-[#F2F2F7]">{rel.title}</span>
                      <span className="shrink-0 rounded-full bg-[#1C1C27] px-2.5 py-0.5 text-[11px] text-[#A78BFA]">
                        {rel.format || relationLabel}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recommendations */}
      {anime.recommendations.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-heading text-lg font-semibold">Recommendations</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {anime.recommendations.map((rec) => (
              <Link key={rec.id} href={`/anime/${rec.id}`} className="group space-y-2">
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-[#2A2A38] bg-[#14141C]">
                  {rec.image && (
                    <Image
                      src={rec.image}
                      alt={rec.title}
                      fill
                      sizes="(max-width: 768px) 50vw, 20vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  )}
                </div>
                <p className="line-clamp-2 text-xs font-medium text-[#F2F2F7] group-hover:text-[#A78BFA]">
                  {rec.title}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default async function AnimeDetailPage({ params }: AnimeDetailPageProps) {
  const { id } = await params;
  const anilistId = Number.parseInt(id, 10);
  if (!Number.isFinite(anilistId) || anilistId <= 0) notFound();

  return (
    <Suspense fallback={<DetailSkeleton />}>
      <AnimeDetailCore anilistId={anilistId} />
    </Suspense>
  );
}
