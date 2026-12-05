import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Card } from '../ui';

interface AuthLayoutProps {
  eyebrow: string;
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
}

export function AuthLayout({ eyebrow, title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="auth-mesh-bg flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <Link
          to="/signin"
          className="font-display text-2xl font-extrabold tracking-tight text-[var(--text-primary)]"
        >
          ANIM<span className="text-[var(--brand-accent)]">YX</span>
        </Link>
      </div>

      <motion.main
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-[420px]"
      >
        <Card className="shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
          <header className="mb-6">
            <p className="text-xs font-medium tracking-wide text-[var(--brand-accent)] uppercase">{eyebrow}</p>
            <h1 className="mt-1 text-2xl font-bold text-[var(--text-primary)]">{title}</h1>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>
          </header>
          {children}
        </Card>
      </motion.main>
    </div>
  );
}
