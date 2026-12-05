import { useNavigate } from 'react-router-dom';
import { LogOut, Sparkles } from 'lucide-react';
import { Badge, Button, Card } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';

export function DashboardPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const displayName =
    (user?.user_metadata?.name as string | undefined) ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Otaku';

  const handleSignOut = async () => {
    await signOut();
    navigate('/signin', { replace: true });
  };

  return (
    <div className="auth-mesh-bg min-h-screen px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-extrabold tracking-tight">
            ANIM<span className="text-[var(--brand-accent)]">YX</span>
          </span>
          <Badge tone="brand">
            <Sparkles className="h-3 w-3" />
            v2 Foundation
          </Badge>
        </div>

        <Card className="space-y-4">
          <div>
            <p className="text-xs font-medium text-[var(--brand-accent)] uppercase">Signed in</p>
            <h1 className="mt-1 text-2xl font-bold">Welcome, {displayName}</h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Authenticated as <span className="text-[var(--text-primary)]">{user?.email}</span>
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 text-xs text-[var(--text-muted)]">
            User ID: <span className="font-mono text-[var(--text-secondary)]">{user?.id}</span>
          </div>

          <div className="flex justify-end">
            <Button variant="secondary" size="sm" leftIcon={<LogOut className="h-3.5 w-3.5" />} onClick={handleSignOut}>
              Sign Out
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
