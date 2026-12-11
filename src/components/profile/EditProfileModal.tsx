'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Upload, X } from 'lucide-react';
import { PRESET_AVATARS, normalizeAvatarUrl } from '@/config/avatars';
import { updateProfileAction } from '@/lib/actions/profile';
import { createClient } from '@/lib/supabase/client';
import { useLibrary } from '@/components/providers/LibraryProvider';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import { ProfileAvatarTile } from './ProfileHero';

interface EditProfileModalProps {
  open: boolean;
  initialUsername: string;
  initialAvatarUrl: string | null;
  initialLetter: string;
  onClose: () => void;
  onSaved: (next: { username: string; avatarUrl: string | null }) => void;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png']);

function PresetAvatarButton({
  avatar,
  selected,
  onSelect,
}: {
  avatar: (typeof PRESET_AVATARS)[number];
  selected: boolean;
  onSelect: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      aria-label={avatar.label}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'relative aspect-square w-full overflow-hidden rounded-[20px] border border-[#26233b] bg-[#1a1826] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd]',
        selected && 'ring-[3px] ring-[#a855f7] ring-offset-2 ring-offset-[#14131c]',
      )}
    >
      {!imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatar.src}
          alt=""
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center text-xs font-semibold text-[#f2f0fa]/90"
          style={{ background: avatar.gradient }}
        >
          {avatar.label}
        </span>
      )}
    </button>
  );
}

export function EditProfileModal({
  open,
  initialUsername,
  initialAvatarUrl,
  initialLetter,
  onClose,
  onSaved,
}: EditProfileModalProps) {
  const { user, setProfileIdentity } = useLibrary();
  const { showToast } = useToast();
  const titleId = useId();
  const usernameId = useId();
  const usernameHintId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const [username, setUsername] = useState(initialUsername);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  // Cropper state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const cropImgRef = useRef<HTMLImageElement | null>(null);

  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset form state & manage focus when opening/closing
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;

    const timer = window.setTimeout(() => {
      setUsername(initialUsername);
      setAvatarUrl(normalizeAvatarUrl(initialAvatarUrl));
      setPendingBlob(null);
      setPendingPreviewUrl(null);
      setCropSrc(null);
      setAvatarError(null);
      setUsernameError(null);
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button, input, [tabindex]:not([tabindex="-1"])',
      );
      firstFocusable?.focus();
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (openerRef.current && typeof openerRef.current.focus === 'function') {
        openerRef.current.focus();
      }
    };
  }, [open, initialUsername, initialAvatarUrl]);

  // Esc key & focus trap
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const displayedPreviewUrl = pendingPreviewUrl ?? avatarUrl;
  const trimmedUsername = username.trim();
  const hasChanges =
    trimmedUsername !== initialUsername.trim() ||
    avatarUrl !== initialAvatarUrl ||
    Boolean(pendingBlob);

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME.has(file.type)) {
      setAvatarError('Please choose a JPG or PNG image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setAvatarError('Image must be 2 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropZoom(1);
        setCropOffsetX(0);
        setCropOffsetY(0);
        setCropSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const applyCrop = async () => {
    const img = cropImgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return;

    const canvas = document.createElement('canvas');
    const outSize = 256;
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const minDim = Math.min(img.naturalWidth, img.naturalHeight);
    const cropSize = minDim / cropZoom;
    const maxShiftX = Math.max(0, (img.naturalWidth - cropSize) / 2);
    const maxShiftY = Math.max(0, (img.naturalHeight - cropSize) / 2);
    const sx = (img.naturalWidth - cropSize) / 2 - (cropOffsetX / 100) * maxShiftX;
    const sy = (img.naturalHeight - cropSize) / 2 - (cropOffsetY / 100) * maxShiftY;

    ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, outSize, outSize);

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png'),
    );

    if (blob) {
      setPendingBlob(blob);
      setPendingPreviewUrl(dataUrl);
      setAvatarUrl(dataUrl);
    }
    setCropSrc(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setUsernameError(null);
    setAvatarError(null);

    if (!USERNAME_REGEX.test(trimmedUsername)) {
      setUsernameError(
        'Username must be 3 to 20 characters using letters, numbers, and underscores.',
      );
      return;
    }

    setSaving(true);
    let finalAvatarUrl = avatarUrl;

    if (pendingBlob && user) {
      const supabase = createClient();
      const filePath = `${user.id}/avatar-${Date.now()}.png`;
      const { error: uploadErr } = await supabase.storage
        .from('avatars')
        .upload(filePath, pendingBlob, {
          contentType: 'image/png',
          upsert: true,
        });
      if (uploadErr) {
        setSaving(false);
        setAvatarError('Could not upload photo. Please try again or choose a preset avatar.');
        return;
      }
      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(filePath);
      if (!pub?.publicUrl) {
        setSaving(false);
        setAvatarError('Could not resolve uploaded photo URL. Please try again.');
        return;
      }
      finalAvatarUrl = pub.publicUrl;
    }

    const res = await updateProfileAction({
      username: trimmedUsername,
      avatarUrl: finalAvatarUrl,
    });
    setSaving(false);

    if (res.error) {
      setUsernameError(res.error);
      return;
    }

    const nextUsername = res.username ?? trimmedUsername;
    const nextAvatar = res.avatarUrl ?? null;
    setProfileIdentity({ username: nextUsername, avatarUrl: nextAvatar });
    onSaved({ username: nextUsername, avatarUrl: nextAvatar });
    showToast('Profile updated', 'success');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-full max-w-[560px] overflow-y-auto rounded-[24px] border border-[#3a2a63] bg-[#14131c] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl font-bold text-[#f2f0fa]">
            Edit profile
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#26233b] bg-[#1a1826] text-[#a9a5c4] transition-colors hover:border-[#3a2a63] hover:text-[#f2f0fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-6">
          {/* Avatar Upload Row */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4">
              <ProfileAvatarTile
                avatarUrl={displayedPreviewUrl}
                initial={(trimmedUsername || initialLetter || 'A').slice(0, 1).toUpperCase()}
                sizeClass="h-[88px] w-[88px]"
                radiusClass="rounded-[22px]"
                textClass="text-3xl"
              />

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[#3a2a63] bg-[#1b182c] px-4 text-xs font-semibold text-[#f2f0fa] transition-colors hover:border-[#a855f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload photo</span>
                  </button>

                  {displayedPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl(null);
                        setPendingBlob(null);
                        setPendingPreviewUrl(null);
                        setCropSrc(null);
                      }}
                      className="text-xs font-semibold text-[#c4b5fd] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#a9a5c4]">
                  JPG or PNG, up to 2 MB. You can crop after upload.
                </p>
              </div>
            </div>

            {avatarError && (
              <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                {avatarError}
              </p>
            )}

            {/* Inline Square Cropper */}
            {cropSrc && (
              <div className="space-y-3 rounded-[16px] border border-[#3a2a63] bg-[#0b0a10] p-4">
                <p className="text-xs font-semibold text-[#f2f0fa]">Crop to square</p>
                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-[20px] border border-[#3a2a63] bg-[#14131c]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={cropImgRef}
                      src={cropSrc}
                      alt="Crop preview"
                      className="h-full w-full object-cover"
                      style={{
                        transform: `scale(${cropZoom}) translate(${cropOffsetX * 0.3}%, ${cropOffsetY * 0.3}%)`,
                      }}
                    />
                  </div>
                  <div className="w-full flex-1 space-y-2.5 text-xs text-[#a9a5c4]">
                    <label className="block space-y-1">
                      <span>Zoom</span>
                      <input
                        type="range"
                        min={1}
                        max={2.5}
                        step={0.05}
                        value={cropZoom}
                        onChange={(e) => setCropZoom(Number(e.target.value))}
                        className="w-full accent-[#a855f7]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span>Horizontal</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        step={5}
                        value={cropOffsetX}
                        onChange={(e) => setCropOffsetX(Number(e.target.value))}
                        className="w-full accent-[#a855f7]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span>Vertical</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        step={5}
                        value={cropOffsetY}
                        onChange={(e) => setCropOffsetY(Number(e.target.value))}
                        className="w-full accent-[#a855f7]"
                      />
                    </label>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void applyCrop()}
                        className="rounded-[10px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Apply crop
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropSrc(null)}
                        className="rounded-[10px] border border-[#26233b] bg-[#14131c] px-3 py-1.5 text-xs font-medium text-[#a9a5c4] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Preset Avatars Grid */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#f2f0fa]">Or choose an avatar</p>
            <div className="grid grid-cols-4 gap-3">
              {PRESET_AVATARS.map((preset) => (
                <PresetAvatarButton
                  key={preset.id}
                  avatar={preset}
                  selected={normalizeAvatarUrl(displayedPreviewUrl) === preset.src}
                  onSelect={() => {
                    setAvatarError(null);
                    setPendingBlob(null);
                    setPendingPreviewUrl(null);
                    setCropSrc(null);
                    setAvatarUrl(preset.src);
                  }}
                />
              ))}
            </div>
          </div>

          {/* Username Field */}
          <div className="space-y-1.5">
            <label htmlFor={usernameId} className="block text-xs font-semibold text-[#f2f0fa]">
              Username
            </label>
            <input
              id={usernameId}
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (usernameError) setUsernameError(null);
              }}
              aria-describedby={usernameHintId}
              aria-invalid={Boolean(usernameError)}
              className="h-11 w-full rounded-[12px] border border-[#26233b] bg-[#0b0a10] px-3.5 text-sm text-[#f2f0fa] outline-none transition-colors focus:border-[#a855f7]"
            />
            <p id={usernameHintId} className="text-xs text-[#a9a5c4]">
              3 to 20 characters: letters, numbers and underscores.
            </p>
            {usernameError && (
              <p role="alert" className="text-xs font-medium text-[#fca5a5]">
                {usernameError}
              </p>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-[12px] border border-[#26233b] bg-[#1a1826] px-5 text-sm font-semibold text-[#f2f0fa] transition-colors hover:border-[#3a2a63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!hasChanges || saving}
              className="h-11 rounded-[12px] bg-[linear-gradient(135deg,#a855f7,#7c3aed)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c4b5fd] cursor-pointer disabled:cursor-not-allowed"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
