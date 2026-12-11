export interface PresetAvatar {
  id: string;
  label: string;
  src: string;
  gradient: string;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  {
    id: 'avatar-1',
    label: 'Star Crest',
    src: '/avatars/avatar-1.svg',
    gradient: 'linear-gradient(135deg, #7c3aed, #c026d3)',
  },
  {
    id: 'avatar-2',
    label: 'Crescent',
    src: '/avatars/avatar-2.svg',
    gradient: 'linear-gradient(135deg, #4f46e5, #a855f7)',
  },
  {
    id: 'avatar-3',
    label: 'Torii Gate',
    src: '/avatars/avatar-3.svg',
    gradient: 'linear-gradient(135deg, #2563eb, #7c3aed)',
  },
  {
    id: 'avatar-4',
    label: 'Wave',
    src: '/avatars/avatar-4.svg',
    gradient: 'linear-gradient(135deg, #0284c7, #6366f1)',
  },
  {
    id: 'avatar-5',
    label: 'Blossom',
    src: '/avatars/avatar-5.svg',
    gradient: 'linear-gradient(135deg, #db2777, #7c3aed)',
  },
  {
    id: 'avatar-6',
    label: 'Prism',
    src: '/avatars/avatar-6.svg',
    gradient: 'linear-gradient(135deg, #0d9488, #3b82f6)',
  },
  {
    id: 'avatar-7',
    label: 'Flame',
    src: '/avatars/avatar-7.svg',
    gradient: 'linear-gradient(135deg, #ea580c, #e11d48)',
  },
  {
    id: 'avatar-8',
    label: 'Eclipse',
    src: '/avatars/avatar-8.svg',
    gradient: 'linear-gradient(135deg, #6d28d9, #ec4899)',
  },
];

/** Maps legacy `/avatars/avatar-N.png` values to `/avatars/avatar-N.svg`. */
export function normalizeAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const legacyMatch = /^\/avatars\/(avatar-[1-8])\.png$/i.exec(trimmed);
  if (legacyMatch) {
    return `/avatars/${legacyMatch[1].toLowerCase()}.svg`;
  }
  return trimmed;
}
