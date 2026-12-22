'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isAuthenticated } from '@/lib/auth';
import { Spinner } from './ui/Spinner';
import { appNavigate } from '@/lib/utils';

let globalHasHydrated = false;

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [mounted, setMounted] = useState(() => globalHasHydrated);
  const [authorized, setAuthorized] = useState(() => globalHasHydrated);

  useEffect(() => {
    globalHasHydrated = true;
    setMounted(true);

    const onboarded = localStorage.getItem('kora_onboarding_done') === 'true';
    const authed = isAuthenticated() || onboarded;

    // Auto-authorize Kora onboarded users inside Money pages with zero extra login wall
    if (onboarded && !localStorage.getItem('lumina_logged_in')) {
      localStorage.setItem('lumina_logged_in', 'true');
    }

    setAuthorized(authed);

    if (!authed && !pathname.startsWith('/onboarding')) {
      appNavigate('/onboarding/', { replace: true });
    }
  }, [pathname]);

  if (!mounted || !authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF6F1]">
        <Spinner className="w-7 h-7 text-[#7A543B]" />
      </div>
    );
  }

  return <>{children}</>;
}
