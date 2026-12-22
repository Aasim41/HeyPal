'use client';

import { useEffect } from 'react';
import { appNavigate } from '@/lib/utils';

export default function MedicineRedirectPage() {
  useEffect(() => {
    appNavigate('/life/health/', { replace: true });
  }, []);
  return (
    <div className="min-h-screen bg-[#EEF7F5] flex items-center justify-center text-xs text-[#3C6E60]">
      Opening Health...
    </div>
  );
}
