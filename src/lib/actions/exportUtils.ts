export interface ExportLibraryRow {
  anilist_id: number;
  mal_id?: number | null;
  title?: string | null;
  status: string;
  rating?: number | null;
}

export interface ExportFollowRow {
  anilist_id: number;
  mal_id?: number | null;
  title?: string | null;
  start_date?: string | null;
}

export interface ExportEntityFollowRow {
  entity_type: string;
  entity_id: number;
  entity_name?: string | null;
  created_at?: string | null;
}

export function buildExportCsv(params: {
  library: ExportLibraryRow[];
  releaseFollows: ExportFollowRow[];
  entityFollows?: ExportEntityFollowRow[];
}): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = ['section,anilist_id,mal_id,title,status_or_date,rating'];

  for (const r of params.library) {
    lines.push(
      [
        'library',
        r.anilist_id,
        r.mal_id ?? '',
        esc(r.title),
        r.status,
        r.rating ?? '',
      ].join(','),
    );
  }

  for (const f of params.releaseFollows) {
    lines.push(
      [
        'release_follow',
        f.anilist_id,
        f.mal_id ?? '',
        esc(f.title),
        f.start_date ?? 'TBA',
        '',
      ].join(','),
    );
  }

  for (const ef of params.entityFollows ?? []) {
    lines.push(
      [
        `entity_follow_${ef.entity_type}`,
        ef.entity_id,
        '',
        esc(ef.entity_name),
        ef.created_at ?? '',
        '',
      ].join(','),
    );
  }

  return lines.join('\n');
}
