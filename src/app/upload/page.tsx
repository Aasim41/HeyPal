'use client';

import { useState } from 'react';
import { AuthGuard } from '@/components/AuthGuard';
import { BottomNav } from '@/components/BottomNav';
import { FileUploadZone } from '@/components/FileUploadZone';
import { useExpenseData } from '@/hooks/useExpenseData';
import { ManualEntryForm } from '@/components/ManualEntryForm';
import { createTransaction } from '@/lib/api';
import { ArrowLeft } from 'lucide-react';
import { appBack } from '@/lib/utils';
import toast from 'react-hot-toast';

export default function UploadPage() {
  const { refresh } = useExpenseData();
  const [scannedReceipt, setScannedReceipt] = useState<any>(null);

  return (
    <AuthGuard>
      <div className="min-h-screen bg-[#000000] pb-24">
        <header className="px-5 pb-4 pt-14 safe-pt sticky top-0 z-20 bg-[#000000] border-b border-white/[0.06] mb-5 flex items-center gap-3">
          <button
            onClick={() => appBack('/')}
            className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
            title="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-display font-bold text-white">Upload Bank Statement</h1>
            <p className="text-slate-400 text-xs">Import CSV statements or scan bills</p>
          </div>
        </header>

        <div className="px-4">
          <FileUploadZone onUploadSuccess={refresh} onReceiptScanned={(data) => setScannedReceipt(data)} />
          
          <div className="mt-6 p-5 bg-[#111114] border border-white/[0.07] rounded-2xl">
            <h3 className="text-sm font-semibold text-white mb-2">Supported CSV Files</h3>
            <ul className="text-xs text-slate-400 space-y-1.5 list-disc list-inside">
              <li>Needs Date, Description, and Amount columns</li>
              <li>Works with HDFC, SBI, ICICI, Axis, and more</li>
            </ul>
          </div>
        </div>
      </div>
      <BottomNav />
      <ManualEntryForm 
        isOpen={!!scannedReceipt} 
        onClose={() => setScannedReceipt(null)}
        initialData={scannedReceipt}
        onSubmit={async (data) => {
          await createTransaction(data);
          toast.success('Saved scanned receipt!');
          refresh();
        }}
      />
    </AuthGuard>
  );
}
