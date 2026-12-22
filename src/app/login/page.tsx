'use client';

import { useEffect } from 'react';
import { appNavigate } from '@/lib/utils';
import { isOnboardingDoneSync } from '@/lib/koraStore';

export default function LoginRedirectPage() {
  useEffect(() => {
    if (isOnboardingDoneSync()) {
      appNavigate('/kora/', { replace: true });
    } else {
      appNavigate('/onboarding/', { replace: true });
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF6F1] flex items-center justify-center text-sm font-medium text-[#7A543B]">
      Opening Kora...
    </div>
  );
}
