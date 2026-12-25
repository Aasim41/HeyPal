'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Gamepad2,
  Palette,
  Lock,
  Target,
  Brain,
  Trophy,
  Type,
  Droplets,
  Footprints,
  Moon,
  Dumbbell,
  Check,
  Wallet,
  BookOpen,
  Smile,
  Flame,
  Heart,
  Zap,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { KoraAvatar } from '@/components/KoraAvatar';
import { KoraBackdrop } from '@/components/KoraBackdrop';
import { CircularProgress } from '@/components/CircularProgress';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import {
  awardXp,
  computeLevelFromXp,
  ensureKoraProfile,
  KORA_ACCESSORIES,
  KORA_BACKDROPS,
  KORA_BADGES,
  KORA_CHEEK_STYLES,
  KORA_EYE_STYLES,
  KORA_FRAMES,
  KORA_PALETTES,
  updateKoraProfile,
  type KoraBadge,
} from '@/lib/koraStore';
import type { DBKoraProfile, KoraMoodState } from '@/lib/db';
import toast from 'react-hot-toast';

type PlayView = 'hub' | 'games' | 'wardrobe' | 'badges';
type ActiveGame = null | 'target' | 'memory' | 'trivia' | 'scramble';

const BADGE_ICON: Record<KoraBadge['iconKey'], typeof Award> = {
  droplets: Droplets,
  footprints: Footprints,
  moon: Moon,
  dumbbell: Dumbbell,
  target: Target,
  check: Check,
  wallet: Wallet,
  book: BookOpen,
  smile: Smile,
  brain: Brain,
  trophy: Trophy,
  flame: Flame,
  award: Award,
  heart: Heart,
};

const TRIVIA_BANK = [
  { q: 'Which planet has the largest visible ring system?', a: ['Mars', 'Saturn', 'Venus', 'Mercury'], c: 1 },
  { q: 'What is the 50/30/20 rule used for in budgeting?', a: ['Needs, wants, and savings', 'Taxes and fees', 'Loan interest', 'Travel plans'], c: 0 },
  { q: 'How many minutes of moderate exercise per week are widely recommended?', a: ['60 minutes', '90 minutes', '150 minutes', '300 minutes'], c: 2 },
  { q: 'Which vitamin does sunlight help your body produce?', a: ['Vitamin A', 'Vitamin B12', 'Vitamin C', 'Vitamin D'], c: 3 },
  { q: 'What is compound interest?', a: ['Interest on principal and past interest', 'A monthly bank fee', 'A one-time reward', 'A tax deduction'], c: 0 },
  { q: 'Which gas do plants absorb from the air?', a: ['Nitrogen', 'Oxygen', 'Carbon dioxide', 'Helium'], c: 2 },
];

const SCRAMBLE_WORDS = [
  { word: 'FOCUS', hint: 'Undivided attention' },
  { word: 'HABIT', hint: 'Daily repeated routine' },
  { word: 'BUDGET', hint: 'Spending plan' },
  { word: 'SLEEP', hint: 'Nightly rest' },
  { word: 'ENERGY', hint: 'Fuel for your day' },
  { word: 'HEALTH', hint: 'Physical and mental wellbeing' },
];

export default function PlayPage() {
  const [view, setView] = useState<PlayView>('hub');
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [mood, setMood] = useState<KoraMoodState>('happy');
  const [activeGame, setActiveGame] = useState<ActiveGame>(null);
  const scopeRef = useKoraGsapEntrance([view, activeGame]);

  // Tap Target game
  const [tgtScore, setTgtScore] = useState(0);
  const [tgtTime, setTgtTime] = useState(20);
  const [tgtPos, setTgtPos] = useState({ x: 50, y: 50, good: true });
  const tgtTimerRef = useRef<number | null>(null);

  // Memory Match game
  const [memSeq, setMemSeq] = useState<number[]>([]);
  const [memInput, setMemInput] = useState<number[]>([]);
  const [memLit, setMemLit] = useState<number | null>(null);
  const [memRound, setMemRound] = useState(0);
  const [memShowing, setMemShowing] = useState(false);

  // Quiz game
  const [trivIdx, setTrivIdx] = useState(0);
  const [trivScore, setTrivScore] = useState(0);
  const [trivDone, setTrivDone] = useState(false);

  // Word Scramble
  const [scrIdx, setScrIdx] = useState(0);
  const [scrInput, setScrInput] = useState('');
  const [scrScore, setScrScore] = useState(0);

  const load = useCallback(async () => {
    const p = await ensureKoraProfile();
    setProfile(p);
  }, []);

  useEffect(() => {
    load();
    return () => {
      if (tgtTimerRef.current) window.clearInterval(tgtTimerRef.current);
    };
  }, [load]);

  const lvl = computeLevelFromXp(profile?.xp || 0);

  const startTarget = () => {
    setActiveGame('target');
    setTgtScore(0);
    setTgtTime(20);
    setTgtPos({ x: 25 + Math.random() * 50, y: 25 + Math.random() * 50, good: true });
    if (tgtTimerRef.current) window.clearInterval(tgtTimerRef.current);
    tgtTimerRef.current = window.setInterval(() => {
      setTgtTime((t) => {
        if (t <= 1) {
          if (tgtTimerRef.current) window.clearInterval(tgtTimerRef.current);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    if (activeGame === 'target' && tgtTime === 0 && profile) {
      const pts = Math.min(50, 8 + tgtScore * 2);
      awardXp(pts, 2, {
        highScoreOrb: Math.max(profile.highScoreOrb || 0, tgtScore),
        totalGamesPlayed: (profile.totalGamesPlayed || 0) + 1,
      }).then((r) => {
        setProfile(r.profile);
        toast.success(`Game over. Score: ${tgtScore}`);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tgtTime]);

  const tapTarget = () => {
    if (tgtTime <= 0) return;
    setTgtScore((s) => s + (tgtPos.good ? 1 : -1));
    setTgtPos({ x: 18 + Math.random() * 64, y: 18 + Math.random() * 64, good: Math.random() > 0.2 });
  };

  const flashSeq = (seq: number[]) => {
    setMemShowing(true);
    setMemInput([]);
    seq.forEach((pad, idx) => {
      window.setTimeout(() => setMemLit(pad), idx * 550 + 200);
      window.setTimeout(() => setMemLit(null), idx * 550 + 500);
    });
    window.setTimeout(() => setMemShowing(false), seq.length * 550 + 260);
  };

  const startMemory = () => {
    setActiveGame('memory');
    const seq = [Math.floor(Math.random() * 4)];
    setMemSeq(seq);
    setMemRound(1);
    flashSeq(seq);
  };

  const pressMemPad = async (pad: number) => {
    if (memShowing || memSeq.length === 0) return;
    setMemLit(pad);
    window.setTimeout(() => setMemLit(null), 150);
    const next = [...memInput, pad];
    if (memSeq[next.length - 1] !== pad) {
      const cleared = Math.max(0, memRound - 1);
      const cur = await ensureKoraProfile();
      const r = await awardXp(Math.min(45, 5 + cleared * 6), 2, {
        highScoreMemory: Math.max(cur.highScoreMemory || 0, cleared),
        totalGamesPlayed: (cur.totalGamesPlayed || 0) + 1,
      });
      setProfile(r.profile);
      toast.error(`Reached round ${memRound}`);
      setMemSeq([]);
      return;
    }
    if (next.length === memSeq.length) {
      const grown = [...memSeq, Math.floor(Math.random() * 4)];
      setMemSeq(grown);
      setMemRound((r) => r + 1);
      window.setTimeout(() => flashSeq(grown), 500);
    } else {
      setMemInput(next);
    }
  };

  const startTrivia = () => {
    setActiveGame('trivia');
    setTrivIdx(0);
    setTrivScore(0);
    setTrivDone(false);
  };

  const answerTrivia = async (choice: number) => {
    const right = choice === TRIVIA_BANK[trivIdx].c;
    const nextScore = trivScore + (right ? 1 : 0);
    setTrivScore(nextScore);
    if (trivIdx + 1 >= 5) {
      setTrivDone(true);
      const cur = await ensureKoraProfile();
      const r = await awardXp(10 + nextScore * 5, 2, {
        triviaWins: (cur.triviaWins || 0) + (nextScore >= 3 ? 1 : 0),
        totalGamesPlayed: (cur.totalGamesPlayed || 0) + 1,
      });
      setProfile(r.profile);
      toast.success(`Quiz finished: ${nextScore} / 5`);
    } else {
      window.setTimeout(() => setTrivIdx((i) => i + 1), 240);
    }
  };

  const curWord = SCRAMBLE_WORDS[scrIdx % SCRAMBLE_WORDS.length];
  const scrambled = curWord.word.split('').reverse().join('');

  const submitScramble = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scrInput.trim().toUpperCase() === curWord.word) {
      const cur = await ensureKoraProfile();
      const r = await awardXp(12, 1, { wordsSolved: (cur.wordsSolved || 0) + 1 });
      setProfile(r.profile);
      setScrScore((s) => s + 1);
      setScrInput('');
      setScrIdx((i) => i + 1);
      toast.success('Correct answer');
    } else {
      toast.error('Not quite — try again');
    }
  };

  const equipItem = async (
    field: 'palette' | 'aura' | 'accessory' | 'eyeStyle' | 'cheekStyle' | 'backdrop',
    id: string,
    unlockLevel: number
  ) => {
    if (lvl.level < unlockLevel) {
      toast(`Unlocks at Level ${unlockLevel}`);
      return;
    }
    const updated = await updateKoraProfile({ [field]: id });
    setProfile(updated);
    setMood('proud');
    toast.success('Style updated');
  };

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F6F3EF] text-[#2B1D16] pb-28">
      <header className="sticky top-0 z-30 bg-[#F6F3EF] border-b border-[#E2D8CE] px-5 pt-5 pb-3.5 safe-pt flex items-center gap-3">
        {view !== 'hub' && (
          <button
            type="button"
            onClick={() => { setView('hub'); setActiveGame(null); }}
            className="w-9 h-9 rounded-full bg-white border border-[#E2D8CE] flex items-center justify-center text-[#4A3329] active:scale-95"
            aria-label="Back to Grow"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="font-display font-bold text-xl text-[#2B1D16]">
            {view === 'hub' ? 'Grow & Play' : view === 'games' ? 'Quick Games' : view === 'wardrobe' ? 'Companion Style' : 'Milestones'}
          </h1>
          <p className="text-xs text-[#795548]">Level {lvl.level} • {profile?.unlockedBadges?.length || 0} of {KORA_BADGES.length} reached</p>
        </div>
        <CircularProgress value={Math.round(lvl.progress * 100)} size={48} strokeWidth={5} color="#4A3329" trackColor="#E6DDD4" label={`L${lvl.level}`} />
      </header>

      <main className="px-5 pt-4 space-y-3.5">
        {/* Card-based Hub — nothing crowded */}
        {view === 'hub' && (
          <>
            <div data-gsap="card" className="bg-white border border-[#E2D8CE] rounded-3xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#EFE6DC] flex items-center justify-center text-[#4A3329]">
                  <Gamepad2 className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#2B1D16]">Quick Games</h2>
                  <p className="text-xs text-[#795548]">4 short break games to refresh your mind</p>
                </div>
              </div>
              <button type="button" onClick={() => setView('games')} className="w-full py-2.5 px-4 rounded-2xl bg-[#4A3329] text-white text-xs font-bold flex items-center justify-between active:scale-[0.98]">
                <span>Browse Games</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div data-gsap="card" className="bg-white border border-[#E2D8CE] rounded-3xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <KoraAvatar
                  mood={mood}
                  paletteId={profile?.palette}
                  auraId={profile?.aura}
                  accessoryId={profile?.accessory}
                  eyeStyle={profile?.eyeStyle}
                  cheekStyle={profile?.cheekStyle}
                  size={52}
                  interactive={false}
                />
                <div>
                  <h2 className="text-sm font-bold text-[#2B1D16]">Companion Style</h2>
                  <p className="text-xs text-[#795548]">Switch solid coffee colors, frame, and accessory</p>
                </div>
              </div>
              <button type="button" onClick={() => setView('wardrobe')} className="w-full py-2.5 px-4 rounded-2xl bg-[#6F4E37] text-white text-xs font-bold flex items-center justify-between active:scale-[0.98]">
                <span>Customize Look</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div data-gsap="card" className="bg-white border border-[#E2D8CE] rounded-3xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#EAF0EC] flex items-center justify-center text-[#355C45]">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#2B1D16]">Milestones</h2>
                  <p className="text-xs text-[#795548]">{profile?.unlockedBadges?.length || 0} of {KORA_BADGES.length} unlocked so far</p>
                </div>
              </div>
              <button type="button" onClick={() => setView('badges')} className="w-full py-2.5 px-4 rounded-2xl bg-[#355C45] text-white text-xs font-bold flex items-center justify-between active:scale-[0.98]">
                <span>View Milestones</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {/* Games list */}
        {view === 'games' && !activeGame && (
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'target', title: 'Tap Target', desc: `Best: ${profile?.highScoreOrb || 0}`, icon: Target, fn: startTarget },
              { id: 'memory', title: 'Memory Match', desc: `Best: ${profile?.highScoreMemory || 0}`, icon: Brain, fn: startMemory },
              { id: 'trivia', title: 'Quick Quiz', desc: `Wins: ${profile?.triviaWins || 0}`, icon: Trophy, fn: startTrivia },
              { id: 'scramble', title: 'Word Scramble', desc: `Solved: ${profile?.wordsSolved || 0}`, icon: Type, fn: () => setActiveGame('scramble') },
            ].map((g) => {
              const Icon = g.icon;
              return (
                <button key={g.id} data-gsap="card" type="button" onClick={g.fn} className="p-4 rounded-3xl bg-white border border-[#E2D8CE] text-left space-y-2 active:scale-95 transition-transform">
                  <div className="w-10 h-10 rounded-xl bg-[#EFE6DC] flex items-center justify-center text-[#4A3329]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold text-[#2B1D16]">{g.title}</p>
                  <p className="text-xs text-[#795548]">{g.desc}</p>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Games */}
        {view === 'games' && activeGame === 'target' && (
          <div className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-3" data-gsap="card">
            <div className="flex justify-between text-xs font-bold text-[#3E2723]">
              <span>Score: {tgtScore}</span>
              <span>{tgtTime}s left</span>
              <button type="button" onClick={() => setActiveGame(null)} className="text-[#795548]">Close</button>
            </div>
            <div className="relative h-64 rounded-2xl bg-[#F4EDE5] border border-[#E2D8CE] overflow-hidden">
              {tgtTime > 0 ? (
                <button
                  type="button"
                  onClick={tapTarget}
                  className={`absolute w-12 h-12 -translate-x-1/2 -translate-y-1/2 rounded-xl flex items-center justify-center text-white active:scale-75 transition-transform ${
                    tgtPos.good ? 'bg-[#355C45]' : 'bg-[#8B3A3A]'
                  }`}
                  style={{ left: `${tgtPos.x}%`, top: `${tgtPos.y}%` }}
                  aria-label={tgtPos.good ? 'Good target' : 'Avoid target'}
                >
                  {tgtPos.good ? <Target className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
                </button>
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-3">
                  <p className="text-lg font-bold text-[#2B1D16]">Final score: {tgtScore}</p>
                  <button type="button" onClick={startTarget} className="px-5 py-2 rounded-xl bg-[#4A3329] text-white text-xs font-bold">Play Again</button>
                </div>
              )}
            </div>
            <p className="text-[11px] text-[#795548] text-center">Tap green targets. Skip red ones.</p>
          </div>
        )}

        {view === 'games' && activeGame === 'memory' && (
          <div className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-3" data-gsap="card">
            <div className="flex justify-between text-xs font-bold text-[#3E2723]">
              <span>Round {memRound}</span>
              <span>{memShowing ? 'Watch pattern' : memSeq.length ? 'Repeat pattern' : 'Done'}</span>
              <button type="button" onClick={() => setActiveGame(null)} className="text-[#795548]">Close</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {['#3E2723', '#355C45', '#8C4A2F', '#6E4555'].map((col, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => pressMemPad(idx)}
                  className="h-24 rounded-2xl border border-[#D8CBC0] transition-opacity active:scale-95"
                  style={{ backgroundColor: col, opacity: memLit === idx ? 1 : 0.35 }}
                />
              ))}
            </div>
            {!memSeq.length && (
              <button type="button" onClick={startMemory} className="w-full py-2.5 rounded-xl bg-[#4A3329] text-white text-xs font-bold">Play Again</button>
            )}
          </div>
        )}

        {view === 'games' && activeGame === 'trivia' && (
          <div className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-3" data-gsap="card">
            <div className="flex justify-between text-xs font-bold text-[#3E2723]">
              <span>Question {Math.min(5, trivIdx + 1)} of 5</span>
              <span>Score: {trivScore}</span>
              <button type="button" onClick={() => setActiveGame(null)} className="text-[#795548]">Close</button>
            </div>
            {trivDone ? (
              <div className="text-center py-6 space-y-3">
                <p className="text-xl font-bold text-[#2B1D16]">You scored {trivScore} out of 5</p>
                <button type="button" onClick={startTrivia} className="px-5 py-2.5 rounded-xl bg-[#355C45] text-white text-xs font-bold">Play Again</button>
              </div>
            ) : (
              <>
                <p className="text-sm font-bold text-[#2B1D16] leading-snug">{TRIVIA_BANK[trivIdx].q}</p>
                <div className="space-y-2">
                  {TRIVIA_BANK[trivIdx].a.map((opt, idx) => (
                    <button key={opt} type="button" onClick={() => answerTrivia(idx)} className="w-full text-left p-3 rounded-xl bg-[#F6F3EF] border border-[#E2D8CE] text-xs font-semibold text-[#2B1D16] active:scale-[0.98]">
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {view === 'games' && activeGame === 'scramble' && (
          <form onSubmit={submitScramble} className="p-4 rounded-3xl bg-white border border-[#E2D8CE] space-y-3 text-center" data-gsap="card">
            <div className="flex justify-between text-xs font-bold text-[#3E2723]">
              <span>Solved: {scrScore}</span>
              <button type="button" onClick={() => setActiveGame(null)} className="text-[#795548]">Close</button>
            </div>
            <p className="font-display font-bold text-3xl tracking-[0.26em] text-[#4A3329] py-3">{scrambled}</p>
            <p className="text-xs text-[#795548]">Hint: {curWord.hint}</p>
            <input value={scrInput} onChange={(e) => setScrInput(e.target.value)} placeholder="Type your answer" className="w-full rounded-xl coffee-input px-3.5 py-2.5 text-center text-sm uppercase outline-none" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#4A3329] text-white text-xs font-bold">Check Answer</button>
          </form>
        )}

        {/* Style / Wardrobe */}
        {view === 'wardrobe' && (
          <div className="space-y-4" data-gsap="card">
            <KoraBackdrop backdropId={profile?.backdrop || 'none'} className="p-5 flex flex-col items-center gap-3.5 rounded-3xl">
              <KoraAvatar
                mood={mood}
                paletteId={profile?.palette}
                auraId={profile?.aura}
                accessoryId={profile?.accessory}
                eyeStyle={profile?.eyeStyle}
                cheekStyle={profile?.cheekStyle}
                size={136}
              />
              <div className="flex gap-1.5 flex-wrap justify-center">
                {(['happy', 'excited', 'calm', 'focused', 'sleepy'] as KoraMoodState[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold capitalize border ${
                      mood === m
                        ? 'bg-[#2A6B4F] border-[#2A6B4F] text-white'
                        : 'bg-white border-[#E2D8CE] text-[#6B4D38]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </KoraBackdrop>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#795548] uppercase tracking-wider flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5" /> Color
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {KORA_PALETTES.map((p) => {
                  const locked = lvl.level < p.unlockLevel;
                  return (
                    <button key={p.id} type="button" onClick={() => equipItem('palette', p.id, p.unlockLevel)} className={`p-3 rounded-2xl border text-center ${profile?.palette === p.id ? 'border-[#3E2723] bg-[#EFE6DC]' : 'border-[#E2D8CE] bg-white'}`}>
                      <div className="w-8 h-8 rounded-lg mx-auto mb-1.5 border border-[#CBB8A3]" style={{ backgroundColor: p.fill, opacity: locked ? 0.35 : 1 }} />
                      <p className="text-[11px] font-bold text-[#2B1D16] flex items-center justify-center gap-1">
                        {locked && <Lock className="w-2.5 h-2.5" />} {p.name}
                      </p>
                      {locked && <p className="text-[9px] text-[#8C7365]">Level {p.unlockLevel}</p>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#795548] uppercase tracking-wider">Frame Style</h3>
              <div className="grid grid-cols-2 gap-2">
                {KORA_FRAMES.map((f) => {
                  const locked = lvl.level < f.unlockLevel;
                  return (
                    <button key={f.id} type="button" onClick={() => equipItem('aura', f.id, f.unlockLevel)} className={`p-2.5 rounded-xl border text-xs font-bold ${profile?.aura === f.id ? 'bg-[#4A3329] text-white border-[#4A3329]' : 'bg-white text-[#4A3329] border-[#E2D8CE]'}`}>
                      {f.name} {locked ? `(Lv.${f.unlockLevel})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#795548] uppercase tracking-wider">Accessory</h3>
              <div className="grid grid-cols-3 gap-2">
                {KORA_ACCESSORIES.map((ac) => {
                  const locked = lvl.level < ac.unlockLevel;
                  return (
                    <button key={ac.id} type="button" onClick={() => equipItem('accessory', ac.id, ac.unlockLevel)} className={`p-2.5 rounded-xl border text-xs font-bold ${profile?.accessory === ac.id ? 'bg-[#EFE6DC] border-[#3E2723] text-[#2B1D16]' : 'bg-white border-[#E2D8CE] text-[#5C4337]'}`}>
                      {ac.name}
                      {locked && <span className="block text-[9px] font-medium text-[#8C7365]">Lv.{ac.unlockLevel}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#795548] uppercase tracking-wider">Eye Style</h3>
              <div className="grid grid-cols-3 gap-2">
                {KORA_EYE_STYLES.map((ey) => {
                  const locked = lvl.level < ey.unlockLevel;
                  const active = (profile?.eyeStyle || 'pill') === ey.id;
                  return (
                    <button
                      key={ey.id}
                      type="button"
                      onClick={() => equipItem('eyeStyle', ey.id, ey.unlockLevel)}
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        active
                          ? 'bg-[#2A6B4F] border-[#2A6B4F] text-white'
                          : 'bg-white border-[#E2D8CE] text-[#5C4337]'
                      }`}
                    >
                      <span className="flex items-center justify-center gap-1">
                        {locked && <Lock className="w-2.5 h-2.5" />} {ey.name}
                      </span>
                      {locked && (
                        <span className={`block text-[9px] font-medium ${active ? 'text-white/80' : 'text-[#8C7365]'}`}>
                          Lv.{ey.unlockLevel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#795548] uppercase tracking-wider">Room Backdrop</h3>
              <div className="grid grid-cols-3 gap-2">
                {KORA_BACKDROPS.map((bd) => {
                  const locked = lvl.level < bd.unlockLevel;
                  const active = (profile?.backdrop || 'none') === bd.id;
                  return (
                    <button
                      key={bd.id}
                      type="button"
                      onClick={() => equipItem('backdrop', bd.id, bd.unlockLevel)}
                      className={`p-2 rounded-2xl border text-center ${
                        active ? 'border-[#3E2723] bg-[#EFE6DC]' : 'border-[#E2D8CE] bg-white'
                      }`}
                    >
                      <div
                        className="w-full h-9 rounded-xl mb-1.5 border"
                        style={{
                          backgroundColor: bd.bg,
                          borderColor: bd.border,
                          opacity: locked ? 0.4 : 1,
                        }}
                      />
                      <p className="text-[11px] font-bold text-[#2B1D16] flex items-center justify-center gap-1 truncate">
                        {locked && <Lock className="w-2.5 h-2.5 shrink-0" />} {bd.name}
                      </p>
                      {locked && <p className="text-[9px] text-[#8C7365]">Lv.{bd.unlockLevel}</p>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#795548] uppercase tracking-wider">Cheeks</h3>
              <div className="grid grid-cols-4 gap-2">
                {KORA_CHEEK_STYLES.map((ck) => {
                  const locked = lvl.level < ck.unlockLevel;
                  const active = (profile?.cheekStyle || 'none') === ck.id;
                  return (
                    <button
                      key={ck.id}
                      type="button"
                      onClick={() => equipItem('cheekStyle', ck.id, ck.unlockLevel)}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold ${
                        active
                          ? 'bg-[#6F4E37] border-[#6F4E37] text-white'
                          : 'bg-white border-[#E2D8CE] text-[#5C4337]'
                      }`}
                    >
                      <span className="flex items-center justify-center gap-0.5">
                        {locked && <Lock className="w-2.5 h-2.5" />} {ck.name}
                      </span>
                      {locked && (
                        <span className={`block text-[9px] font-medium ${active ? 'text-white/80' : 'text-[#8C7365]'}`}>
                          Lv.{ck.unlockLevel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Milestones */}
        {view === 'badges' && (
          <div className="grid grid-cols-2 gap-2.5" data-gsap="card">
            {KORA_BADGES.map((b) => {
              const unlocked = profile?.unlockedBadges?.includes(b.id);
              const Icon = BADGE_ICON[b.iconKey];
              return (
                <div key={b.id} className={`p-3.5 rounded-2xl border ${unlocked ? 'bg-white border-[#355C45]' : 'bg-[#EFEAE4] border-[#E2D8CE] opacity-70'}`}>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${unlocked ? 'bg-[#EAF0EC] text-[#355C45]' : 'bg-white text-[#8C7365]'}`}>
                    {unlocked ? <Icon className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <p className="text-xs font-bold text-[#2B1D16]">{b.name}</p>
                  <p className="text-[11px] text-[#6F584A] mt-0.5 leading-snug">{b.desc}</p>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
