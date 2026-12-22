'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import { Sparkles, Flame, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { appNavigate } from '@/lib/utils';

interface HeroSpotlightProps {
  summary: any;
  isLastWeekOfMonth: boolean;
  monthName: string;
  onBadgeClick?: (title: string, desc: string, icon: any) => void;
  getBadgeConfig?: (badge: string) => any;
}

type SlideType = 'wrap' | 'streak';

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    x: direction > 0 ? '100%' : '-100%',
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      x: { type: 'spring' as const, stiffness: 350, damping: 32 },
      opacity: { duration: 0.2 },
    },
  },
  exit: (direction: number) => ({
    x: direction < 0 ? '100%' : '-100%',
    opacity: 0,
    transition: {
      x: { type: 'spring' as const, stiffness: 350, damping: 32 },
      opacity: { duration: 0.18 },
    },
  }),
};

export function HeroSpotlightBanner({
  summary,
  isLastWeekOfMonth,
  monthName,
}: HeroSpotlightProps) {
  const availableSlides = useMemo<SlideType[]>(() => {
    const list: SlideType[] = [];

    if (isLastWeekOfMonth) {
      list.push('wrap');
    }

    if (summary && summary.current_streak > 0) {
      list.push('streak');
    }

    return list;
  }, [summary, isLastWeekOfMonth]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (currentIndex >= availableSlides.length) {
      setCurrentIndex(0);
    }
  }, [availableSlides.length, currentIndex]);

  const paginate = (newDirection: number) => {
    setDirection(newDirection);
    setCurrentIndex((prev) => {
      const next = prev + newDirection;
      if (next < 0) return availableSlides.length - 1;
      if (next >= availableSlides.length) return 0;
      return next;
    });
  };

  useEffect(() => {
    if (availableSlides.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      paginate(1);
    }, 6500);
    return () => clearInterval(timer);
  }, [availableSlides.length, isPaused, currentIndex]);

  const handleDragEnd = (_: any, info: PanInfo) => {
    setIsPaused(false);
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 100);

    if (info.offset.x < -40 || info.velocity.x < -200) {
      paginate(1);
    } else if (info.offset.x > 40 || info.velocity.x > 200) {
      paginate(-1);
    }
  };

  if (availableSlides.length === 0) return null;

  const activeSlide = availableSlides[currentIndex] || availableSlides[0];

  return (
    <div
      data-no-swipe="true"
      className="mb-4 relative select-none group"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="overflow-hidden rounded-2xl relative min-h-[68px] touch-pan-y">
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={activeSlide}
            custom={direction}
            variants={SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            drag={availableSlides.length > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragStart={() => {
              isDraggingRef.current = true;
              setIsPaused(true);
            }}
            onDragEnd={handleDragEnd}
            className="w-full"
          >
            {activeSlide === 'wrap' && (
              <div
                onClick={() => {
                  if (!isDraggingRef.current) {
                    appNavigate('/life/review/');
                  }
                }}
                className="w-full bg-[#111114] border border-purple-500/35 p-3.5 rounded-2xl flex items-center justify-between cursor-pointer hover:border-purple-400/50 transition-colors active:scale-[0.99] min-h-[68px]"
              >
                <div className="flex items-center gap-3 min-w-0 pointer-events-none">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/15 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white truncate">
                        {monthName} Summary Ready
                      </span>
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300">
                        New
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      See how your month went
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-purple-400 shrink-0 ml-2 pointer-events-none" />
              </div>
            )}

            {activeSlide === 'streak' && (
              <div className="w-full bg-[#111114] border border-white/[0.07] p-3.5 rounded-2xl flex items-center justify-between min-h-[68px]">
                <div className="flex items-center gap-3 min-w-0 pointer-events-none">
                  <div className="w-9 h-9 rounded-xl bg-orange-500/15 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4 text-orange-400" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-white block">
                      {summary?.current_streak || 1} day streak
                    </span>
                    <p className="text-[11px] text-slate-400 truncate">
                      Best: {summary?.best_streak || summary?.current_streak || 1} days in a row
                    </p>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {availableSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                paginate(-1);
              }}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#000000]/80 border border-white/10 text-white/70 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                paginate(1);
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#000000]/80 border border-white/10 text-white/70 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20"
              aria-label="Next slide"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {availableSlides.length > 1 && (
        <div className="flex justify-center items-center gap-1.5 mt-2">
          {availableSlides.map((slide, idx) => (
            <button
              key={slide}
              type="button"
              onClick={() => {
                setDirection(idx > currentIndex ? 1 : -1);
                setCurrentIndex(idx);
              }}
              className="p-1 -m-1 flex items-center justify-center focus:outline-none"
              aria-label={`Slide ${idx + 1}`}
            >
              <span
                className={`h-1.5 rounded-full transition-all duration-200 block ${
                  currentIndex === idx ? 'w-5 bg-emerald-400' : 'w-1.5 bg-white/20'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
