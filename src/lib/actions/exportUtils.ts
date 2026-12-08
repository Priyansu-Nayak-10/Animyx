export interface ExportLibraryRow {
  anilist_id: number;
  mal_id?: number | null;
  title?: string | null;
  status: string;
  progress: number;
  rating?: number | null;
}

export interface ExportFollowRow {
  anilist_id: number;
  mal_id?: number | null;
  title?: string | null;
  start_date?: string | null;
}

export interface ExportListRow {
  id: string;
  name: string;
}

export interface ExportListItemRow {
  list_id: string;
  anilist_id: number;
  mal_id?: number | null;
  title?: string | null;
}

export function buildExportCsv(params: {
  library: ExportLibraryRow[];
  releaseFollows: ExportFollowRow[];
  lists: ExportListRow[];
  listItems: ExportListItemRow[];
}): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = ['section,anilist_id,mal_id,title,status_or_list,progress,rating'];

  for (const r of params.library) {
    lines.push(
      [
        'library',
        r.anilist_id,
        r.mal_id ?? '',
        esc(r.title),
        r.status,
        r.progress,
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
        '',
      ].join(','),
    );
  }

  const listNameMap = new Map(params.lists.map((l) => [l.id, l.name]));
  for (const li of params.listItems) {
    lines.push(
      [
        'list',
        li.anilist_id,
        li.mal_id ?? '',
        esc(li.title),
        esc(listNameMap.get(li.list_id) ?? li.list_id),
        '',
        '',
      ].join(','),
    );
  }

  return lines.join('\n');
}
