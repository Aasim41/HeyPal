'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, BookOpen, Wind, Pin, Trash2, Plus, Smile } from 'lucide-react';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBJournalEntry,
  type DBMemory,
  type DBMoodEntry,
  type KoraMemoryCategory,
} from '@/lib/db';
import { awardXp, ensureKoraProfile } from '@/lib/koraStore';
import { loadDecryptedMemories, saveMemorySecure } from '@/lib/koraCompanionEngine';
import { VoiceMicButton } from '@/components/VoiceMicButton';
import toast from 'react-hot-toast';

const MOOD_LABELS = ['Very Low', 'Low', 'Okay', 'Good', 'Great'];
const MOOD_COLORS = ['#B24C5C', '#824B7C', '#2E6FA3', '#1D7A5F', '#C97A1D'];
const MOOD_SOFT_BG = ['#FCEEEF', '#F6EEF5', '#EBF4FB', '#E6F5EF', '#FFF3E0'];
const EMOTION_TAGS = ['Calm', 'Stressed', 'Energized', 'Tired', 'Proud', 'Grateful', 'Anxious', 'Motivated'];
const PROMPTS = [
  'What went well today, even if it was small?',
  'What drained your energy today, and what boosted it?',
  'What is one thing you are looking forward to tomorrow?',
  'What is one small win you can celebrate today?',
];

export function MindPanel() {
  const [moodScore, setMoodScore] = useState(4);
  const [energy, setEnergy] = useState(3);
  const [tags, setTags] = useState<string[]>([]);
  const [moodNote, setMoodNote] = useState('');
  const [moods, setMoods] = useState<DBMoodEntry[]>([]);

  const [jTitle, setJTitle] = useState('');
  const [jContent, setJContent] = useState('');
  const [good1, setGood1] = useState('');
  const [good2, setGood2] = useState('');
  const [good3, setGood3] = useState('');
  const [journals, setJournals] = useState<DBJournalEntry[]>([]);
  const [prompt, setPrompt] = useState(PROMPTS[0]);

  useEffect(() => {
    setPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)]);
  }, []);

  const [breathing, setBreathing] = useState(false);
  const [breathPhase, setBreathPhase] = useState('Ready');
  const [breathMode, setBreathMode] = useState<'box' | '478'>('box');

  const load = useCallback(async () => {
    const [m, j] = await Promise.all([
      db.moodEntries.orderBy('created_at').reverse().limit(14).toArray().catch(() => []),
      db.journalEntries.orderBy('created_at').reverse().limit(10).toArray().catch(() => []),
    ]);
    setMoods(m);
    setJournals(j);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!breathing) {
      setBreathPhase('Ready');
      return;
    }
    const phases =
      breathMode === 'box'
        ? [{ label: 'Inhale', ms: 4000 }, { label: 'Hold', ms: 4000 }, { label: 'Exhale', ms: 4000 }, { label: 'Hold', ms: 4000 }]
        : [{ label: 'Inhale', ms: 4000 }, { label: 'Hold', ms: 7000 }, { label: 'Exhale', ms: 8000 }];
    let idx = 0;
    let alive = true;
    let timer = 0;
    const step = () => {
      if (!alive) return;
      setBreathPhase(phases[idx].label);
      timer = window.setTimeout(() => { idx = (idx + 1) % phases.length; step(); }, phases[idx].ms);
    };
    step();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [breathing, breathMode]);

  const handleSaveMood = async () => {
    await db.moodEntries.put({ id: generateId(), score: moodScore, energy, tags, note: moodNote.trim(), date: todayISO(), created_at: nowISO() });
    const p = await ensureKoraProfile();
    await awardXp(10, 2, { totalCheckIns: (p.totalCheckIns || 0) + 1 });
    setMoodNote('');
    setTags([]);
    toast.success('Mood saved');
    load();
  };

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    const goodList = [good1, good2, good3].map((x) => x.trim()).filter(Boolean);
    if (!jContent.trim() && goodList.length === 0) return;
    await db.journalEntries.put({
      id: generateId(),
      title: jTitle.trim() || `Entry • ${todayISO()}`,
      content: jContent.trim() || goodList.join(' • '),
      prompt,
      gratitude: goodList.join('\n'),
      moodScore,
      date: todayISO(),
      created_at: nowISO(),
    });
    const p = await ensureKoraProfile();
    await awardXp(15, 3, { totalJournals: (p.totalJournals || 0) + 1 });
    setJTitle('');
    setJContent('');
    setGood1('');
    setGood2('');
    setGood3('');
    toast.success('Journal entry saved');
    load();
  };

  return (
    <div className="space-y-4">
      {/* Flat solid-color breathing guide */}
      <div className="bg-white border border-[#E6D6DA] rounded-3xl p-5 flex flex-col items-center text-center space-y-4" data-gsap="card">
        <div className="w-full flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wind className="w-4 h-4 text-[#6E4555]" />
            <h3 className="text-sm font-bold text-[#3D242E]">Breathing Exercise</h3>
          </div>
          <div className="flex gap-1">
            {(['box', '478'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setBreathMode(m)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${breathMode === m ? 'bg-[#6E4555] text-white border-[#6E4555]' : 'bg-[#F9F3F4] text-[#6E4555] border-[#E6D6DA]'}`}>
                {m === 'box' ? '4-4-4-4' : '4-7-8'}
              </button>
            ))}
          </div>
        </div>
        <div className="h-32 flex items-center justify-center">
          <motion.div
            animate={{ scale: !breathing ? 1 : breathPhase === 'Inhale' ? 1.35 : breathPhase === 'Exhale' ? 0.85 : 1.25 }}
            transition={{ duration: 3.6, ease: 'easeInOut' }}
            className="w-24 h-24 rounded-full bg-[#F2E6E9] border-4 border-[#6E4555] flex items-center justify-center"
          >
            <span className="text-xs font-bold text-[#3D242E]">{breathPhase}</span>
          </motion.div>
        </div>
        <button type="button" onClick={() => setBreathing((b) => !b)} className="px-6 py-2.5 rounded-full bg-[#6E4555] text-white text-xs font-bold active:scale-95">
          {breathing ? 'Stop' : 'Start Exercise'}
        </button>
      </div>

      {/* Mood Check-In */}
      <div className="bg-white border border-[#E6D6DA] rounded-3xl p-4 space-y-3" data-gsap="card">
        <div className="flex items-center gap-2">
          <Smile className="w-4 h-4 text-[#6E4555]" />
          <h3 className="text-sm font-bold text-[#3D242E]">How Are You Feeling?</h3>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {MOOD_LABELS.map((label, i) => {
            const score = i + 1;
            const c = MOOD_COLORS[i];
            const soft = MOOD_SOFT_BG[i];
            const active = moodScore === score;
            return (
              <button
                key={score}
                type="button"
                onClick={() => setMoodScore(score)}
                className="py-2.5 px-1 rounded-xl border text-center transition-colors"
                style={{
                  backgroundColor: active ? c : soft,
                  borderColor: active ? c : '#E2D8E6',
                  color: active ? '#FFFFFF' : c,
                }}
              >
                <span className="block text-sm font-bold">{score}</span>
                <span className="block text-[9px] leading-tight mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-xs text-[#6E4555] font-medium">
          <span>Energy level (1–5)</span>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((e) => (
              <button key={e} type="button" onClick={() => setEnergy(e)} className={`w-7 h-7 rounded-lg text-xs font-bold border ${energy === e ? 'bg-[#6E4555] border-[#6E4555] text-white' : 'bg-[#F9F3F4] border-[#E6D6DA] text-[#5B3946]'}`}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {EMOTION_TAGS.map((t) => (
            <button key={t} type="button" onClick={() => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))} className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${tags.includes(t) ? 'bg-[#6E4555] border-[#6E4555] text-white' : 'bg-[#F9F3F4] border-[#E6D6DA] text-[#5B3946]'}`}>
              {t}
            </button>
          ))}
        </div>
        <input value={moodNote} onChange={(e) => setMoodNote(e.target.value)} placeholder="Add a short note (optional)" className="w-full rounded-xl bg-[#F9F3F4] border border-[#E6D6DA] px-3 py-2.5 text-xs text-[#3D242E] outline-none" />
        <button type="button" onClick={handleSaveMood} className="w-full py-2.5 rounded-xl bg-[#6E4555] text-white text-xs font-bold active:scale-95">Save Mood</button>

        {moods.length > 0 && (
          <div className="flex items-end gap-1.5 h-16 pt-2 border-t border-[#EAE1F0]">
            {[...moods].slice(0, 7).reverse().map((m) => {
              const barColor = MOOD_COLORS[Math.max(0, Math.min(4, m.score - 1))];
              const barBg = MOOD_SOFT_BG[Math.max(0, Math.min(4, m.score - 1))];
              return (
                <div key={m.id} className="flex-1 flex flex-col items-center gap-0.5">
                  <span className="text-[10px] font-bold" style={{ color: barColor }}>{m.score}</span>
                  <div className="w-full h-8 rounded flex items-end overflow-hidden" style={{ backgroundColor: barBg }}>
                    <div className="w-full rounded" style={{ height: `${m.score * 20}%`, backgroundColor: barColor }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Private Journal */}
      <form onSubmit={handleSaveJournal} className="bg-white border border-[#E6D6DA] rounded-3xl p-4 space-y-2.5" data-gsap="card">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#6B518A]" />
            <h3 className="text-sm font-bold text-[#2F2242]">Daily Journal</h3>
          </div>
          <VoiceMicButton
            compact={false}
            label="Speak"
            accentColor="#6B518A"
            onFinalText={(spoken) => setJContent((prev) => (prev ? `${prev} ${spoken}` : spoken))}
          />
        </div>
        <p className="text-xs text-[#7D5866] italic">{prompt}</p>
        <input value={jTitle} onChange={(e) => setJTitle(e.target.value)} placeholder="Title (optional)" className="w-full rounded-xl bg-[#F9F3F4] border border-[#E6D6DA] px-3 py-2 text-xs text-[#3D242E] outline-none" />
        <textarea rows={4} value={jContent} onChange={(e) => setJContent(e.target.value)} placeholder="Write your thoughts here. Everything stays private on your phone." className="w-full rounded-xl bg-[#F9F3F4] border border-[#E6D6DA] px-3 py-2.5 text-xs text-[#3D242E] outline-none resize-none" />
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-bold text-[#6B518A]">Three Good Things</p>
          {[
            { val: good1, set: setGood1, num: '1', ph: 'First good thing today' },
            { val: good2, set: setGood2, num: '2', ph: 'Second good thing today' },
            { val: good3, set: setGood3, num: '3', ph: 'Third good thing today' },
          ].map((row) => (
            <div key={row.num} className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#EEE8F7] text-[#6B518A] text-[10px] font-bold flex items-center justify-center shrink-0">
                {row.num}
              </span>
              <input
                value={row.val}
                onChange={(e) => row.set(e.target.value)}
                placeholder={row.ph}
                className="flex-1 rounded-xl bg-[#F5F2FA] border border-[#DCD2EB] px-3 py-1.5 text-xs text-[#2F2242] outline-none"
              />
            </div>
          ))}
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl bg-[#6B518A] text-white text-xs font-bold active:scale-95">Save Entry</button>

        {journals.slice(0, 4).map((j) => (
          <div key={j.id} className="p-3 rounded-xl bg-[#F9F3F4] border border-[#E6D6DA] space-y-1">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#3D242E]">{j.title}</p>
              <button type="button" onClick={async () => { await db.journalEntries.delete(j.id); load(); }} className="text-[#947681] hover:text-[#8B3A3A]" aria-label="Delete entry"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
            <p className="text-xs text-[#543642] leading-relaxed">{j.content}</p>
          </div>
        ))}
      </form>
    </div>
  );
}

export function MemoryVaultPanel() {
  const [memories, setMemories] = useState<DBMemory[]>([]);
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<KoraMemoryCategory>('notes');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const list = await loadDecryptedMemories();
    setMemories(list);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    const p = await ensureKoraProfile();
    await saveMemorySecure({ category, content: content.trim(), pinned: false }, p.encryptionEnabled !== false);
    await awardXp(8, 2);
    setContent('');
    toast.success('Note saved');
    load();
  };

  const filtered = memories.filter(
    (m) => !query.trim() || m.content.toLowerCase().includes(query.toLowerCase()) || m.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <form onSubmit={handleAdd} className="bg-white border border-[#E6DAC2] rounded-3xl p-4 space-y-2.5" data-gsap="card">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#7D5625]" />
          <h3 className="text-sm font-bold text-[#3F2B12]">Quick Note</h3>
        </div>
        <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write down an idea, goal, or detail you want to keep handy." className="w-full rounded-xl bg-[#FBF6EE] border border-[#E6DAC2] px-3 py-2.5 text-xs text-[#3F2B12] outline-none resize-none" />
        <div className="flex gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value as KoraMemoryCategory)} className="flex-1 rounded-xl bg-[#FBF6EE] border border-[#E6DAC2] px-3 py-2 text-xs text-[#3F2B12] outline-none">
            <option value="notes">Note</option>
            <option value="goals">Goal</option>
            <option value="about">Personal</option>
            <option value="preferences">Preference</option>
            <option value="people">People</option>
          </select>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#7D5625] text-white text-xs font-bold flex items-center gap-1 active:scale-95">
            <Plus className="w-3.5 h-3.5" /> Save
          </button>
        </div>
      </form>

      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your notes" className="w-full rounded-xl bg-white border border-[#E6DAC2] px-3.5 py-2.5 text-xs text-[#3F2B12] outline-none" />

      <div className="space-y-2">
        {filtered.length === 0 && <p className="text-center text-xs text-[#8C704C] py-6">No saved notes yet.</p>}
        {filtered.map((m) => (
          <div key={m.id} className="p-3.5 rounded-2xl bg-white border border-[#E6DAC2] flex items-start justify-between gap-2 overflow-hidden" data-gsap="card">
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#F6ECDC] text-[#6B4A1E]">{m.category}</span>
              <p className="text-xs text-[#3F2B12] mt-1.5 leading-relaxed break-words">{m.content}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={async () => { await db.memories.update(m.id, { pinned: !m.pinned }); load(); }} className={`p-1.5 rounded-lg ${m.pinned ? 'text-[#7D5625] bg-[#F6ECDC]' : 'text-[#A68E6C]'}`} aria-label="Pin note">
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={async () => { await db.memories.delete(m.id); load(); }} className="p-1.5 rounded-lg text-[#A68E6C] hover:text-[#8B3A3A]" aria-label="Delete note">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
