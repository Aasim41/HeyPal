'use client';

import { useEffect } from 'react';
import { appNavigate } from '@/lib/utils';

export default function RoutineRedirectPage() {
  useEffect(() => {
    appNavigate('/life/planner/?tab=routine', { replace: true });
  }, []);
  return (
    <div className="min-h-screen bg-[#FBF5EC] flex items-center justify-center text-xs text-[#7D6347]">
      Opening Day Planner...
    </div>
  );
}
