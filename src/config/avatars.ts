export interface PresetAvatar {
  id: string;
  label: string;
  src: string;
  gradient: string;
}

/**
 * Local preset avatar tiles shown in the Edit Profile modal.
 * Drop PNG/JPG files into `public/avatars/` matching these paths to replace placeholders.
 */
export const PRESET_AVATARS: PresetAvatar[] = [
  {
    id: 'avatar-1',
    label: 'Avatar 1',
    src: '/avatars/avatar-1.png',
    gradient: 'linear-gradient(135deg, #7c3aed, #c026d3)',
  },
  {
    id: 'avatar-2',
    label: 'Avatar 2',
    src: '/avatars/avatar-2.png',
    gradient: 'linear-gradient(135deg, #6366f1, #a855f7)',
  },
  {
    id: 'avatar-3',
    label: 'Avatar 3',
    src: '/avatars/avatar-3.png',
    gradient: 'linear-gradient(135deg, #2563eb, #7c3aed)',
  },
  {
    id: 'avatar-4',
    label: 'Avatar 4',
    src: '/avatars/avatar-4.png',
    gradient: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
  },
  {
    id: 'avatar-5',
    label: 'Avatar 5',
    src: '/avatars/avatar-5.png',
    gradient: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
  },
  {
    id: 'avatar-6',
    label: 'Avatar 6',
    src: '/avatars/avatar-6.png',
    gradient: 'linear-gradient(135deg, #10b981, #3b82f6)',
  },
  {
    id: 'avatar-7',
    label: 'Avatar 7',
    src: '/avatars/avatar-7.png',
    gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)',
  },
  {
    id: 'avatar-8',
    label: 'Avatar 8',
    src: '/avatars/avatar-8.png',
    gradient: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
  },
];
