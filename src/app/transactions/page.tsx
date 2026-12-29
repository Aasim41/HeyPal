'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { AuthGuard } from '@/components/AuthGuard';
import { BottomNav } from '@/components/BottomNav';
import { TransactionList } from '@/components/TransactionList';
import { getTransactions, updateTransaction, deleteTransaction, createTransaction } from '@/lib/api';
import { Plus, Download, Upload, X, ArrowLeft } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { usePageEntrance } from '@/hooks/usePageEntrance';
import { soundFX } from '@/lib/soundFx';
import { useAuth } from '@/hooks/useAuth';
import { Spinner } from '@/components/ui/Spinner';
import { appBack } from '@/lib/utils';

const ManualEntryForm = dynamic(
  () => import('@/components/ManualEntryForm').then(m => m.ManualEntryForm),
  { ssr: false }
);
const FileUploadZone = dynamic(
  () => import('@/components/FileUploadZone').then(m => m.FileUploadZone),
  { ssr: false }
);

export default function TransactionsPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);

  usePageEntrance(pageRef, { enabled: !loading });
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [scannedReceipt, setScannedReceipt] = useState<any>(null);
  const [exporting, setExporting] = useState(false);

  const fetchTransactions = async () => {
    try {
      const cachedTxns = localStorage.getItem('lumina_transactions');
      if (cachedTxns) {
        setTransactions(JSON.parse(cachedTxns));
        setLoading(false);
      } else {
        setLoading(true);
      }
      
      const data = await getTransactions();
      setTransactions(data);
      localStorage.setItem('lumina_transactions', JSON.stringify(data));
    } catch (error) {
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
    const handleRefresh = () => fetchTransactions();
    window.addEventListener('lumina_refresh_data', handleRefresh);
    return () => window.removeEventListener('lumina_refresh_data', handleRefresh);
  }, []);

  const handleUpdate = async (id: string, category: string) => {
    await updateTransaction(id, { category });
    toast.success('Category updated');
  };

  const handleDelete = async (id: string) => {
    await deleteTransaction(id);
    soundFX.playSoftThud();
    toast.success('Transaction deleted');
  };

  const handleCreate = async (data: any) => {
    await createTransaction(data);
    soundFX.playChaChing();
    toast.success(data.type === 'credit' ? 'Income added' : 'Expense added');
  };
  
  const handleExport = async () => {
    if (!user) return;
    setExporting(true);
    const toastId = toast.loading('Generating PDF Statement...');
    try {
      const [{ generateMonthlyStatement }] = await Promise.all([
        import('@/lib/PDFGenerator'),
      ]);
      const monthName = new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' });
      await generateMonthlyStatement(user, transactions, monthName, { purpose: 'Monthly Expense Review & Tax' });
      toast.success('Statement Downloaded!', { id: toastId });
    } catch (error) {
      console.error(error);
      toast.error('Failed to export PDF', { id: toastId });
    } finally {
      setExporting(false);
    }
  };


  return (
    <AuthGuard>
      <div
        ref={pageRef}
        className="min-h-screen bg-[#000000] pb-24"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 56px)' }}
      >
        <header className="gsap-header px-4 py-3.5 bg-[#000000] border-b border-white/[0.06] flex justify-between items-center">
          <div className="flex items-center gap-3">
            <button
              onClick={() => appBack('/')}
              className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-display font-bold text-white">Expenses</h1>
          </div>
          <div className="flex space-x-2 items-center">
            <button 
              onClick={() => setIsUploadOpen(true)}
              className="w-9 h-9 shrink-0 rounded-xl bg-[#111114] border border-white/[0.08] text-amber-400 flex items-center justify-center hover:border-white/15 transition-colors"
              title="Upload Bill"
            >
              <Upload className="w-4 h-4" />
            </button>
            <button 
              onClick={handleExport}
              disabled={exporting}
              className="w-9 h-9 shrink-0 rounded-xl bg-[#111114] border border-white/[0.08] flex items-center justify-center text-slate-300 hover:text-white transition-colors disabled:opacity-50"
              title="Download PDF"
            >
              {exporting ? <Spinner className="w-4 h-4 text-white" /> : <Download className="w-4 h-4" />}
            </button>
            <button 
              onClick={() => setIsFormOpen(true)}
              className="w-9 h-9 shrink-0 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-950 hover:bg-white transition-colors"
              title="Add Expense"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="px-4 py-5">
          <TransactionList 
            transactions={transactions} 
            onUpdate={handleUpdate} 
            onDelete={handleDelete}
            loading={loading}
          />
        </div>
      </div>

      {isFormOpen && (
        <ManualEntryForm 
          isOpen={isFormOpen} 
          onClose={() => setIsFormOpen(false)} 
          onSubmit={handleCreate}
        />
      )}
      {!!scannedReceipt && (
        <ManualEntryForm 
          isOpen={!!scannedReceipt} 
          onClose={() => setScannedReceipt(null)}
          initialData={scannedReceipt}
          onSubmit={async (data) => {
            await handleCreate(data);
            setScannedReceipt(null);
          }}
        />
      )}
      
      <AnimatePresence>
        {isUploadOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsUploadOpen(false)}
              className="fixed inset-0 bg-black/80  z-[99]"
            />
            <motion.div
              initial={{ opacity: 0, y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: '100%' }}
              className="fixed bottom-0 left-0 right-0 bg-[#111114] rounded-t-3xl border-t border-white/10 p-6 z-[100] max-h-[85vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-display font-bold text-white">Upload Bill/CSV</h2>
                <button onClick={() => setIsUploadOpen(false)} className="p-2 rounded-full bg-white/5 text-white/50 hover:bg-white/10 hover:text-white transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <FileUploadZone onUploadSuccess={() => { fetchTransactions(); setIsUploadOpen(false); }} onReceiptScanned={(data) => { setScannedReceipt(data); setIsUploadOpen(false); }} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <BottomNav />
    </AuthGuard>
  );
}
