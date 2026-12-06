import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Save, Trash2, Upload } from 'lucide-react';
import { Button, Card, Input, useToast } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';
import { useLibrary } from '../hooks/useLibrary';
import { useUserAccount } from '../hooks/useUserAccount';

const CLIP_STORAGE_KEY = 'Animyx_fav_clip';

export function ProfilePage() {
  const { user } = useAuth();
  const { profile, updateProfile } = useUserAccount();
  const { items } = useLibrary();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [mal, setMal] = useState('');
  const [al, setAl] = useState('');
  const [clipSrc, setClipSrc] = useState<string>(() => localStorage.getItem(CLIP_STORAGE_KEY) || '');

  useEffect(() => {
    if (!profile) return;
    setName(profile.name || '');
    setBio(profile.bio || '');
    setMal(profile.mal || '');
    setAl(profile.al || '');
  }, [profile]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    updateProfile.mutate(
      { name: name.trim(), bio: bio.trim(), mal: mal.trim(), al: al.trim() },
      {
        onSuccess: () => showToast('Profile saved', 'success'),
        onError: (err) => showToast(err instanceof Error ? err.message : 'Failed to save profile', 'error'),
      },
    );
  };

  const handleClipUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast('Clip must be under 3MB for local storage.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      localStorage.setItem(CLIP_STORAGE_KEY, result);
      setClipSrc(result);
      showToast('Favorite clip updated', 'success');
    };
    reader.readAsDataURL(file);
  };

  const completed = items.filter((i) => i.status === 'completed').length;
  const episodes = items.reduce((s, i) => s + (i.next_episode || 0), 0);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6">
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-primary)]/30 text-xl font-bold text-violet-200 uppercase">
              {(name || user?.email || 'O').slice(0, 1)}
            </div>
            <div>
              <h1 className="text-lg font-bold">{name || 'Otaku'}</h1>
              <p className="text-xs text-[var(--text-muted)]">{user?.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-4 text-center tabular-nums">
            <div>
              <p className="text-base font-bold">{items.length}</p>
              <p className="text-[11px] text-[var(--text-muted)]">Tracked</p>
            </div>
            <div>
              <p className="text-base font-bold">{completed}</p>
              <p className="text-[11px] text-[var(--text-muted)]">Completed</p>
            </div>
            <div>
              <p className="text-base font-bold">{Math.round((episodes * 24) / 60)}h</p>
              <p className="text-[11px] text-[var(--text-muted)]">Watch Time</p>
            </div>
          </div>
        </Card>

        {/* Favorite Clip Showcase (moved from Dashboard to Profile) */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Favorite Clip</h2>
            {clipSrc && (
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(CLIP_STORAGE_KEY);
                  setClipSrc('');
                }}
                aria-label="Remove favorite clip"
                className="rounded p-1 text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {clipSrc ? (
            clipSrc.startsWith('data:video/') ? (
              <video src={clipSrc} controls muted loop playsInline className="w-full rounded-xl" />
            ) : (
              <img src={clipSrc} alt="Favorite anime clip" className="w-full rounded-xl object-cover" />
            )
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] py-8 text-xs text-[var(--text-muted)] hover:border-[var(--border-active)]">
              <Upload className="mb-2 h-5 w-5" />
              <span>Upload GIF, image, or short clip (&lt; 3MB)</span>
              <input type="file" accept="image/*,video/*" onChange={handleClipUpload} className="hidden" />
            </label>
          )}
        </Card>
      </div>

      <Card className="lg:col-span-2">
        <h2 className="mb-4 text-lg font-bold">Edit Profile</h2>
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Display Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your display name" />

          <div className="space-y-1.5">
            <label htmlFor="profile-bio" className="block text-xs font-medium text-[var(--text-secondary)]">
              About Me
            </label>
            <textarea
              id="profile-bio"
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell others about your anime taste..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-white placeholder:text-[var(--text-muted)] focus:border-[var(--border-active)]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="MyAnimeList Profile"
              value={mal}
              onChange={(e) => setMal(e.target.value)}
              placeholder="myanimelist.net/profile/..."
            />
            <Input
              label="AniList Profile"
              value={al}
              onChange={(e) => setAl(e.target.value)}
              placeholder="anilist.co/user/..."
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={updateProfile.isPending} leftIcon={<Save className="h-4 w-4" />}>
              Save Profile
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
