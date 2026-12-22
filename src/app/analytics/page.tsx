'use client';

import { useState, useEffect, useRef } from 'react';
import { getForecast, getHeatmap, getTopMerchants } from '@/lib/api';
import { BottomNav } from '@/components/BottomNav';
import { ForecastChart } from '@/components/ForecastChart';
import { HeatmapChart } from '@/components/HeatmapChart';
import { TrendingUp, Activity, Store, TrendingDown, Target, Loader2, ArrowLeft } from 'lucide-react';
import { formatCurrency, appBack } from '@/lib/utils';
import { usePageEntrance } from '@/hooks/usePageEntrance';
import toast from 'react-hot-toast';

export default function AnalyticsDashboard() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [forecast, setForecast] = useState<any>(null);
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [topMerchants, setTopMerchants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  usePageEntrance(pageRef, { enabled: !loading });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [fData, hData, mData] = await Promise.all([
        getForecast(),
        getHeatmap(),
        getTopMerchants()
      ]);
      setForecast(fData);
      setHeatmap(hData);
      setTopMerchants(mData);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load analytics data');
    }
    setLoading(false);
  };



  return (
    <div ref={pageRef} className="min-h-screen bg-[#060D0F] text-white pb-24">
      {/* Header */}
      <div className="gsap-header sticky top-0 z-30 bg-[#060D0F] border-b border-cyan-500/10 px-5 pb-4 pt-14 safe-pt flex items-center gap-3">
        <button
          onClick={() => appBack('/')}
          className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-white transition-colors active:scale-95 cursor-pointer"
          title="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-display font-bold">Spending Trends</h1>
          <p className="text-xs text-slate-400">Patterns & next month estimate</p>
        </div>
      </div>

      <div className="p-4 space-y-6">
        
        {/* Heatmap Section */}
        <section className="gsap-stagger">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-display font-semibold">Spending by Day</h2>
          </div>
          
          <div className="bg-[#111114] border border-cyan-500/10 p-4 rounded-2xl">
            {loading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              </div>
            ) : heatmap.length > 0 ? (
              <HeatmapChart data={heatmap} />
            ) : (
              <div className="h-[200px] flex items-center justify-center text-slate-500 text-sm">
                Add more expenses to see daily patterns
              </div>
            )}
          </div>
        </section>

        {/* Estimate Section */}
        <section className="gsap-stagger">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-display font-semibold">Next Month Estimate</h2>
          </div>
          
          <div className="bg-[#111114] border border-cyan-500/10 p-4 rounded-2xl">
            {loading ? (
              <div className="h-[200px] flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              </div>
            ) : forecast ? (
              <>
                <div className="flex items-end justify-between mb-5">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">Expected next month</p>
                    <p className="text-2xl font-display font-bold text-white tabular-nums">
                      {formatCurrency(forecast.predicted_next_month)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="inline-flex items-center gap-1 bg-cyan-500/12 text-cyan-300 px-2.5 py-1 rounded-lg text-xs font-medium">
                      <Target className="w-3 h-3" />
                      ±{formatCurrency((forecast.confidence_high - forecast.confidence_low) / 2)}
                    </div>
                  </div>
                </div>

                {forecast.accuracy_percent && (
                  <div className="flex items-center gap-2.5 mb-5 p-3 bg-[#18181C] rounded-xl">
                    <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div className="text-xs">
                      <span className="text-slate-300">Estimate accuracy: </span>
                      <span className="font-semibold text-cyan-400">{forecast.accuracy_percent.toFixed(1)}%</span>
                    </div>
                  </div>
                )}

                <div className="mb-2">
                  <ForecastChart 
                    historical={forecast.historical} 
                    projected={forecast.projected} 
                    confidenceLow={forecast.confidence_low}
                    confidenceHigh={forecast.confidence_high}
                  />
                </div>
              </>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-slate-500 text-sm">
                Need more expenses to estimate next month
              </div>
            )}
          </div>
        </section>

        {/* Top Merchants Section */}
        <section className="gsap-stagger">
          <div className="flex items-center gap-2 mb-3">
            <Store className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-display font-semibold">Where You Spend Most</h2>
          </div>

          <div className="space-y-2.5">
            {loading ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              </div>
            ) : topMerchants.length > 0 ? (
              topMerchants.map((m, i) => (
                <div key={i} className="bg-[#111114] border border-cyan-500/10 p-4 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-cyan-500/12 text-cyan-400 flex items-center justify-center font-bold text-xs">
                      {i + 1}
                    </div>
                    <div>
                      <p className="font-medium text-sm text-white">{m.merchant}</p>
                      <p className="text-xs text-slate-400">{m.count} {m.count === 1 ? 'payment' : 'payments'}</p>
                    </div>
                  </div>
                  <p className="font-semibold text-sm tabular-nums">{formatCurrency(m.amount)}</p>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-slate-500 text-sm">
                No store data yet
              </div>
            )}
          </div>
        </section>

      </div>
      
      <BottomNav />
    </div>
  );
}
