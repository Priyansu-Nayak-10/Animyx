'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

interface AuthEmailContextValue {
  email: string;
  setEmail: (value: string) => void;
}

const AuthEmailContext = createContext<AuthEmailContextValue | null>(null);

export function AuthEmailProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState('');
  return (
    <AuthEmailContext.Provider value={{ email, setEmail }}>
      {children}
    </AuthEmailContext.Provider>
  );
}

export function useAuthEmail() {
  const ctx = useContext(AuthEmailContext);
  if (!ctx) {
    throw new Error('useAuthEmail must be used within AuthEmailProvider');
  }
  return ctx;
}
