'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  SlidersHorizontal,
  Send,
  ShieldAlert,
  Phone,
  Trash2,
  Plus,
  Lock,
  Info,
  X,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { KoraAvatar } from '@/components/KoraAvatar';
import { KoraBackdrop } from '@/components/KoraBackdrop';
import { BottomNav } from '@/components/BottomNav';
import { VoiceMicButton } from '@/components/VoiceMicButton';
import {
  db,
  generateId,
  nowISO,
  todayISO,
  type DBChatMessage,
  type DBKoraProfile,
  type DBMemory,
  type KoraMemoryCategory,
  type KoraMoodState,
} from '@/lib/db';
import {
  ensureKoraProfile,
  KORA_ACCESSORIES,
  KORA_BACKDROPS,
  KORA_CHEEK_STYLES,
  KORA_EYE_STYLES,
  KORA_FRAMES,
  KORA_PALETTES,
  updateKoraProfile,
} from '@/lib/koraStore';
import { decryptText, encryptText, isWebCryptoAvailable } from '@/lib/koraCrypto';
import { CRISIS_HELPLINES, getAiDisclosure, isMinorUser } from '@/lib/koraSafety';
import {
  generateCompanionReply,
  getProactiveFollowUp,
  loadDecryptedMemories,
  parseEventDateFromText,
  PROACTIVE_OPTIONS,
  saveMemorySecure,
  scheduleMemoryPrepInPlanner,
  TONE_OPTIONS,
  type CompanionActionLink,
  type CompanionTone,
  type ProactiveFrequency,
} from '@/lib/koraCompanionEngine';
import {
  scheduleDayPlannerNotifications,
  scheduleMemoryFollowUpNotifications,
} from '@/lib/koraNotifications';
import { emitDataUpdated } from '@/lib/dataEvents';
import { appNavigate } from '@/lib/utils';
import toast from 'react-hot-toast';

const QUICK_PROMPTS = [
  'How am I doing today?',
  'Drank 0.5 l water',
  'Spent 150 on food',
  'Add task revise notes',
  'Help',
];

export default function CompanionChatPage() {
  const [profile, setProfile] = useState<DBKoraProfile | null>(null);
  const [messages, setMessages] = useState<Array<DBChatMessage & { actionLinks?: CompanionActionLink[] }>>([]);
  const [memories, setMemories] = useState<DBMemory[]>([]);
  const [input, setInput] = useState('');
  const [interimVoice, setInterimVoice] = useState('');
  const [sending, setSending] = useState(false);
  const [mood, setMood] = useState<KoraMoodState>('happy');
  const [sheet, setSheet] = useState<null | 'memory' | 'customize' | 'safety'>(null);

  // Memory add form
  const [newMemText, setNewMemText] = useState('');
  const [newMemCat, setNewMemCat] = useState<KoraMemoryCategory>('goals');

  // Customize form
  const [buddyName, setBuddyName] = useState('HeyPal');
  const [buddyTone, setBuddyTone] = useState<CompanionTone>('warm');
  const [proactiveFreq, setProactiveFreq] = useState<ProactiveFrequency>('light');
  const [memEnabled, setMemEnabled] = useState(true);
  const [encEnabled, setEncEnabled] = useState(true);
  const [paletteId, setPaletteId] = useState('latte');
  const [frameId, setFrameId] = useState('square');
  const [accId, setAccId] = useState('none');
  const [eyeStyleId, setEyeStyleId] = useState('pill');
  const [cheekStyleId, setCheekStyleId] = useState('none');
  const [backdropId, setBackdropId] = useState('none');

  const bottomRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(async () => {
    const p = await ensureKoraProfile();
    const [rawMsgs, decMems] = await Promise.all([
      db.chatMessages.orderBy('created_at').toArray().catch(() => []),
      loadDecryptedMemories(),
    ]);
    const decMsgs = await Promise.all(
      rawMsgs.map(async (m) => ({
        ...m,
        content: m.encrypted ? await decryptText(m.content) : m.content,
      }))
    );

    setProfile(p);
    setBuddyName(p.companionName || 'HeyPal');
    setBuddyTone(p.companionTone || 'warm');
    setProactiveFreq(p.proactiveFrequency || 'light');
    setMemEnabled(p.memoryEnabled !== false);
    setEncEnabled(p.encryptionEnabled !== false);
    setPaletteId(p.palette || 'latte');
    setFrameId(p.aura || 'square');
    setAccId(p.accessory || 'none');
    setEyeStyleId(p.eyeStyle || 'pill');
    setCheekStyleId(p.cheekStyle || 'none');
    setBackdropId(p.backdrop || 'none');
    setMemories(decMems);

    // Seed welcome or proactive follow-up respectfully (no guilt-tripping)
    let nextMsgs: Array<DBChatMessage & { actionLinks?: CompanionActionLink[] }> = decMsgs;
    if (nextMsgs.length === 0) {
      const cName = p.companionName || 'HeyPal';
      const welcomeText = `Hi ${p.userName?.split(' ')[0] || 'there'}. I'm ${cName}, an AI companion that runs privately on this device. Tell me about a goal, an upcoming event, or ask how your day is going — take all the time you need.`;
      const { text, encrypted } = await encryptText(welcomeText, p.encryptionEnabled !== false);
      const msg: DBChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: text,
        mood: 'happy',
        provider: 'offline',
        encrypted,
        created_at: nowISO(),
      };
      await db.chatMessages.put(msg);
      nextMsgs = [{ ...msg, content: welcomeText }];
    } else {
      const proactive = await getProactiveFollowUp(p);
      if (proactive) {
        const alreadySent = nextMsgs.some((m) => m.content === proactive.text);
        if (!alreadySent) {
          const { text, encrypted } = await encryptText(proactive.text, p.encryptionEnabled !== false);
          const msg: DBChatMessage = {
            id: generateId(),
            role: 'assistant',
            content: text,
            mood: 'calm',
            provider: 'offline',
            encrypted,
            created_at: nowISO(),
          };
          await db.chatMessages.put(msg);
          nextMsgs = [
            ...nextMsgs,
            { ...msg, content: proactive.text, actionLinks: proactive.actionLinks },
          ];
          const today = todayISO();
          await updateKoraProfile({
            lastProactiveAt: nowISO(),
            proactiveCountDate: today,
            proactiveCountToday: (p.proactiveCountDate === today ? p.proactiveCountToday || 0 : 0) + 1,
          });
          if (proactive.memoryId) {
            await db.memories.update(proactive.memoryId, { followUpAsked: true }).catch(() => {});
          }
        }
      }
    }

    setMessages(nextMsgs);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (textOverride?: string) => {
    const raw = (textOverride ?? input).trim();
    if (!raw || !profile || sending) return;
    setSending(true);
    setInput('');

    const useEnc = profile.encryptionEnabled !== false;
    const encUser = await encryptText(raw, useEnc);
    const userMsg: DBChatMessage = {
      id: generateId(),
      role: 'user',
      content: encUser.text,
      encrypted: encUser.encrypted,
      created_at: nowISO(),
    };
    await db.chatMessages.put(userMsg);
    setMessages((prev) => [...prev, { ...userMsg, content: raw }]);

    const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    try {
      const [result] = await Promise.all([
        generateCompanionReply(raw, profile, [...historySnapshot, { role: 'user', content: raw }]),
        new Promise((res) => window.setTimeout(res, 240)),
      ]);
      const encReply = await encryptText(result.reply, useEnc);
      const botMsg: DBChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: encReply.text,
        mood: result.mood,
        provider: 'offline',
        crisisFlag: result.crisisFlag,
        actionSummary: result.actionSummary || (result.savedMemory ? 'Saved to memory' : undefined),
        encrypted: encReply.encrypted,
        created_at: nowISO(),
      };
      await db.chatMessages.put(botMsg);
      const replyLinks =
        result.savedMemory?.followUpDate && !result.actionLinks?.length
          ? [
              { label: 'Plan Focus Prep', href: '/life/planner/', accent: '#3B628A' },
              { label: 'Start Focus', href: '/life/focus/', accent: '#B56338' },
            ]
          : result.actionLinks;
      setMessages((prev) => [...prev, { ...botMsg, content: result.reply, actionLinks: replyLinks }]);
      setMood(result.mood);
      if (result.savedMemory) {
        setMemories((prev) => [result.savedMemory!, ...prev]);
        if (result.savedMemory.followUpDate) {
          scheduleMemoryPrepInPlanner(result.savedMemory, profile)
            .then((plan) => {
              scheduleDayPlannerNotifications().catch(() => {});
              scheduleMemoryFollowUpNotifications().catch(() => {});
              if (plan.created) {
                emitDataUpdated('tasks');
                toast.success(`Added "${plan.title}" to Planner (${plan.dateISO})`);
              }
            })
            .catch(() => {});
        }
      }
    } finally {
      setSending(false);
    }
  };

  const handleSaveCustomize = async () => {
    const cleanName = buddyName.trim() || 'HeyPal';
    const updated = await updateKoraProfile({
      companionName: cleanName,
      companionTone: buddyTone,
      proactiveFrequency: proactiveFreq,
      memoryEnabled: memEnabled,
      encryptionEnabled: encEnabled,
      palette: paletteId,
      aura: frameId,
      accessory: accId,
      eyeStyle: eyeStyleId,
      cheekStyle: cheekStyleId,
      backdrop: backdropId,
      aiProvider: 'offline',
    });
    setProfile(updated);
    setSheet(null);
    scheduleMemoryFollowUpNotifications().catch(() => {});
    toast.success(`${cleanName} updated`);
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemText.trim()) return;
    const rawContent = newMemText.trim();
    const detectedDate = parseEventDateFromText(rawContent);
    const saved = await saveMemorySecure(
      {
        category: newMemCat,
        content: rawContent,
        followUpDate: detectedDate,
      },
      profile?.encryptionEnabled !== false
    );
    setMemories((prev) => [saved, ...prev]);
    setNewMemText('');
    if (saved.followUpDate && profile) {
      await scheduleMemoryPrepInPlanner(saved, profile).catch(() => {});
      await scheduleDayPlannerNotifications().catch(() => {});
      await scheduleMemoryFollowUpNotifications().catch(() => {});
      emitDataUpdated('tasks');
      toast.success(`Saved with prep & follow-up (${saved.followUpDate})`);
    } else {
      toast.success('Memory saved');
    }
  };

  const handleClearChats = async () => {
    await db.chatMessages.clear();
    setMessages([]);
    setSheet(null);
    toast.success('Chat history cleared');
    loadAll();
  };

  const handleClearMemories = async () => {
    await db.memories.clear();
    setMemories([]);
    scheduleMemoryFollowUpNotifications().catch(() => {});
    toast.success('All memories deleted');
  };

  const displayName = profile?.companionName?.trim() || 'HeyPal';
  const toneLabel = TONE_OPTIONS.find((t) => t.id === (profile?.companionTone || 'warm'))?.label || 'Warm Friend';
  const isMinor = isMinorUser(profile?.age);

  return (
    <div className="min-h-screen bg-[#F4ECE4] text-[#3F2C21] flex flex-col pb-24">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#EFE3D6] border-b border-[#E2CFBA] px-4 pt-4 pb-2.5 safe-pt space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={() => appNavigate('/kora/')} className="w-9 h-9 rounded-full bg-white border border-[#E8D2BB] flex items-center justify-center text-[#7A543B] shrink-0 active:scale-95" aria-label="Back to Home">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <KoraBackdrop backdropId={profile?.backdrop || 'none'} className="p-0.5 rounded-xl shrink-0">
              <KoraAvatar
                mood={mood}
                paletteId={profile?.palette}
                auraId={profile?.aura}
                accessoryId={profile?.accessory}
                eyeStyle={profile?.eyeStyle}
                cheekStyle={profile?.cheekStyle}
                size={36}
                interactive={false}
              />
            </KoraBackdrop>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-display font-bold text-base text-[#3F2C21] truncate">{displayName}</h1>
                <span className="px-1.5 py-0.5 rounded-md bg-[#E6D3BE] text-[#8F532E] text-[9px] font-bold uppercase tracking-wide">AI</span>
              </div>
              <p className="text-[11px] text-[#8A6D57] truncate">{toneLabel} • {memories.length} memories</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" onClick={() => setSheet('memory')} className="w-9 h-9 rounded-xl bg-white border border-[#E8D2BB] text-[#6B518A] flex items-center justify-center active:scale-95" aria-label="Manage memories">
              <Brain className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => setSheet('customize')} className="w-9 h-9 rounded-xl bg-white border border-[#E8D2BB] text-[#7A543B] flex items-center justify-center active:scale-95" aria-label="Customize companion">
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clear AI Disclosure Strip */}
        <button
          type="button"
          onClick={() => setSheet('safety')}
          className="w-full rounded-xl bg-[#F4ECE2] border border-[#E4D3C0] px-3 py-1.5 flex items-center justify-between text-left"
        >
          <span className="text-[11px] text-[#6B503B] flex items-center gap-1.5 truncate">
            <Info className="w-3.5 h-3.5 shrink-0 text-[#9B6532]" />
            <span className="truncate">
              AI companion — not a human or therapist{isMinor ? ' • Teen safety on' : ''}
            </span>
          </span>
          <span className="text-[10px] font-bold text-[#9B6532] shrink-0 ml-2">Safety</span>
        </button>
      </header>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto px-4 pt-4 pb-3 space-y-3">
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                m.role === 'user'
                  ? 'bg-[#7A543B] text-white rounded-br-md'
                  : m.crisisFlag
                  ? 'bg-[#FCF1F2] border border-[#E8BFC3] text-[#4F2026] rounded-bl-md'
                  : 'bg-white border border-[#E6D6C5] text-[#3F2C21] rounded-bl-md'
              }`}
            >
              {m.content}
            </div>

            {m.actionSummary && (
              <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#1D7A5F]">
                <Check className="w-3 h-3" /> {m.actionSummary}
              </span>
            )}

            {m.actionLinks && m.actionLinks.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {m.actionLinks.map((lnk) => (
                  <button
                    key={lnk.label}
                    type="button"
                    onClick={() => appNavigate(lnk.href)}
                    className="px-3 py-1 rounded-full text-[11px] font-bold text-white active:scale-95"
                    style={{ backgroundColor: lnk.accent || '#7A543B' }}
                  >
                    {lnk.label}
                  </button>
                ))}
              </div>
            )}

            {/* Crisis Real-Help Card */}
            {m.crisisFlag && (
              <div className="mt-2 w-full max-w-[95%] bg-white border border-[#E5B8BD] rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-[#9E2F3B] text-xs font-bold">
                  <ShieldAlert className="w-4 h-4" /> Free, real human support
                </div>
                <div className="space-y-1.5">
                  {CRISIS_HELPLINES.map((line) => (
                    <div key={line.name} className="flex items-center justify-between gap-2 bg-[#FCF5F6] rounded-xl px-3 py-2 border border-[#F0D8DB]">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#4F2026]">{line.name} <span className="text-[10px] font-medium text-[#8A5A60]">• {line.region}</span></p>
                        <p className="text-[10px] text-[#7A5056]">{line.note}</p>
                      </div>
                      {line.tel ? (
                        <a href={`tel:${line.tel}`} className="px-2.5 py-1.5 rounded-lg bg-[#9E2F3B] text-white text-[11px] font-bold flex items-center gap-1 shrink-0">
                          <Phone className="w-3 h-3" /> {line.contact}
                        </a>
                      ) : (
                        <a href={`https://${line.contact}`} target="_blank" rel="noreferrer" className="px-2.5 py-1.5 rounded-lg bg-[#9E2F3B] text-white text-[11px] font-bold shrink-0">
                          Open
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
        {sending && (
          <div className="flex items-start">
            <div className="bg-white border border-[#E6D6C5] rounded-2xl rounded-bl-md px-3.5 py-2.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B5673B] animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#B5673B] animate-bounce" style={{ animationDelay: '120ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#B5673B] animate-bounce" style={{ animationDelay: '240ms' }} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      {/* Quick suggestions + composer */}
      <div className="px-4 pt-1 pb-2 space-y-2 bg-[#F4ECE4]">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendMessage(q)}
              className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#E6D6C5] text-[11px] font-semibold text-[#7A543B] active:scale-95"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            value={interimVoice ? `${input ? input + ' ' : ''}${interimVoice}` : input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Speak or message ${displayName}...`}
            className="flex-1 rounded-full bg-white border border-[#DFCEBC] px-4 py-2.5 text-sm text-[#3F2C21] outline-none focus:border-[#B5673B]"
          />
          <VoiceMicButton
            accentColor="#7A543B"
            onInterimText={setInterimVoice}
            onFinalText={(spoken) => setInput((prev) => (prev ? `${prev} ${spoken}` : spoken))}
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="w-10 h-10 rounded-full bg-[#B5673B] text-white flex items-center justify-center shrink-0 disabled:opacity-40 active:scale-95"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* MEMORY SHEET */}
      {sheet === 'memory' && (
        <div className="fixed inset-0 z-[120] bg-[#3F2C21]/40 flex items-end justify-center p-4" onClick={() => setSheet(null)}>
          <div className="w-full max-w-md max-h-[82vh] overflow-y-auto bg-white rounded-3xl border border-[#DCD2EB] p-5 space-y-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#342645] flex items-center gap-2"><Brain className="w-5 h-5 text-[#6B518A]" /> Memory</h2>
              <button type="button" onClick={() => setSheet(null)} aria-label="Close memory sheet" className="p-2 rounded-full bg-[#F5F2FA] text-[#6B518A]"><X className="w-4 h-4" /></button>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F2FA] border border-[#DCD2EB]">
              <div>
                <p className="text-xs font-bold text-[#342645]">Save chat memories</p>
                <p className="text-[10px] text-[#7A6394]">Goals, preferences &amp; follow-ups</p>
              </div>
              <button type="button" onClick={async () => {
                const next = !memEnabled;
                setMemEnabled(next);
                const updated = await updateKoraProfile({ memoryEnabled: next });
                setProfile(updated);
              }} className={`w-11 h-6 rounded-full p-0.5 transition-colors ${memEnabled ? 'bg-[#6B518A]' : 'bg-[#CFC5DC]'}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${memEnabled ? 'translate-x-5' : ''}`} />
              </button>
            </div>

            <form onSubmit={handleAddMemory} className="flex gap-2">
              <input value={newMemText} onChange={(e) => setNewMemText(e.target.value)} placeholder="Add something to remember..." className="flex-1 rounded-xl bg-[#F5F2FA] border border-[#DCD2EB] px-3 py-2 text-xs outline-none" />
              <select value={newMemCat} onChange={(e) => setNewMemCat(e.target.value as KoraMemoryCategory)} className="rounded-xl bg-[#F5F2FA] border border-[#DCD2EB] px-2 py-2 text-[11px] font-bold text-[#342645] outline-none">
                <option value="goals">Goal</option>
                <option value="preferences">Pref</option>
                <option value="notes">Event</option>
                <option value="about">About</option>
              </select>
              <button type="submit" className="px-3 rounded-xl bg-[#6B518A] text-white"><Plus className="w-4 h-4" /></button>
            </form>

            <div className="space-y-2">
              {memories.length === 0 ? (
                <p className="text-xs text-[#7A6394] text-center py-4">No saved memories yet.</p>
              ) : (
                memories.map((m) => (
                  <div key={m.id} className="p-3 rounded-2xl bg-[#FAF8FC] border border-[#E5DDF0] flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[#EEE8F7] text-[#6B518A] text-[10px] font-bold capitalize mb-1">
                        {m.category}{m.followUpDate ? ` • follow-up ${m.followUpDate}` : ''}
                      </span>
                      <p className="text-xs text-[#342645]">{m.content}</p>
                      {m.followUpDate && !m.followUpAsked && profile && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await scheduleMemoryPrepInPlanner(m, profile);
                            await scheduleDayPlannerNotifications().catch(() => {});
                            await scheduleMemoryFollowUpNotifications().catch(() => {});
                            emitDataUpdated('tasks');
                            toast.success(
                              res.created
                                ? `Planned "${res.title}" for ${res.dateISO}`
                                : `Already in Planner for ${res.dateISO}`
                            );
                          }}
                          className="mt-2 px-2.5 py-1 rounded-lg bg-[#2A6B4F] text-white text-[10px] font-bold active:scale-95"
                        >
                          Add Focus Prep
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await db.memories.delete(m.id);
                        setMemories((prev) => prev.filter((x) => x.id !== m.id));
                        scheduleMemoryFollowUpNotifications().catch(() => {});
                      }}
                      className="p-1 text-[#9584AB] hover:text-[#9E2F3B]"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {memories.length > 0 && (
              <button type="button" onClick={handleClearMemories} className="w-full py-2.5 rounded-xl bg-[#FCF1F2] border border-[#E8BFC3] text-xs font-bold text-[#9E2F3B]">
                Delete All Memories
              </button>
            )}
          </div>
        </div>
      )}

      {/* CUSTOMIZE SHEET */}
      {sheet === 'customize' && (
        <div className="fixed inset-0 z-[120] bg-[#3F2C21]/40 flex items-end justify-center p-4" onClick={() => setSheet(null)}>
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-3xl border border-[#E8D2BB] p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#3F2C21]">Customize Companion</h2>
              <button type="button" onClick={() => setSheet(null)} aria-label="Close sheet" className="p-2 rounded-full bg-[#FAF6F1] text-[#7A543B]"><X className="w-4 h-4" /></button>
            </div>

            <KoraBackdrop backdropId={backdropId} className="p-3 rounded-2xl">
              <div className="flex items-center gap-3">
                <KoraAvatar
                  mood="happy"
                  paletteId={paletteId}
                  auraId={frameId}
                  accessoryId={accId}
                  eyeStyle={eyeStyleId}
                  cheekStyle={cheekStyleId}
                  size={56}
                  interactive={false}
                />
                <div className="flex-1 bg-white/90 rounded-xl p-2 border border-[#E8CBB0]">
                  <label className="text-[10px] font-bold uppercase text-[#8A6D57]">Buddy Name</label>
                  <input value={buddyName} onChange={(e) => setBuddyName(e.target.value)} maxLength={20} className="w-full mt-0.5 rounded-lg bg-white border border-[#E8CBB0] px-2.5 py-1 text-sm font-bold outline-none" />
                </div>
              </div>
            </KoraBackdrop>

            <div>
              <p className="text-xs font-bold text-[#3F2C21] mb-1.5">Tone &amp; Personality</p>
              <div className="grid grid-cols-2 gap-2">
                {TONE_OPTIONS.map((t) => (
                  <button key={t.id} type="button" onClick={() => setBuddyTone(t.id)} className={`p-2.5 rounded-xl border text-left ${buddyTone === t.id ? 'bg-[#B5673B] border-[#B5673B] text-white' : 'bg-[#FAF6F1] border-[#E3D4C5] text-[#3F2C21]'}`}>
                    <p className="text-xs font-bold">{t.label}</p>
                    <p className={`text-[10px] ${buddyTone === t.id ? 'text-white/85' : 'text-[#8A6D57]'}`}>{t.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-[#3F2C21] mb-1.5">Avatar Style</p>
              <div className="flex gap-1.5 flex-wrap">
                {KORA_PALETTES.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPaletteId(p.id)} className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border flex items-center gap-1.5 ${paletteId === p.id ? 'border-[#3F2C21] bg-[#FAF6F1]' : 'border-[#E3D4C5] bg-white'}`}>
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.fill }} />
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 flex-wrap mt-2">
                {KORA_FRAMES.map((f) => (
                  <button key={f.id} type="button" onClick={() => setFrameId(f.id)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${frameId === f.id ? 'bg-[#7A543B] text-white border-[#7A543B]' : 'bg-white text-[#7A543B] border-[#E3D4C5]'}`}>
                    {f.name}
                  </button>
                ))}
                {KORA_ACCESSORIES.map((a) => (
                  <button key={a.id} type="button" onClick={() => setAccId(a.id)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${accId === a.id ? 'bg-[#B5673B] text-white border-[#B5673B]' : 'bg-white text-[#7A543B] border-[#E3D4C5]'}`}>
                    {a.name}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 flex-wrap mt-2">
                {KORA_EYE_STYLES.map((ey) => (
                  <button key={ey.id} type="button" onClick={() => setEyeStyleId(ey.id)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${eyeStyleId === ey.id ? 'bg-[#2A6B4F] text-white border-[#2A6B4F]' : 'bg-white text-[#2A6B4F] border-[#C9DEC9]'}`}>
                    {ey.name} eyes
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 flex-wrap mt-2">
                {KORA_CHEEK_STYLES.map((ck) => (
                  <button key={ck.id} type="button" onClick={() => setCheekStyleId(ck.id)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${cheekStyleId === ck.id ? 'bg-[#9B5C6E] text-white border-[#9B5C6E]' : 'bg-white text-[#7A543B] border-[#E3D4C5]'}`}>
                    {ck.name} cheeks
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 flex-wrap mt-2">
                {KORA_BACKDROPS.map((bd) => (
                  <button key={bd.id} type="button" onClick={() => setBackdropId(bd.id)} className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${backdropId === bd.id ? 'bg-[#4E3B2B] text-white border-[#4E3B2B]' : 'bg-white text-[#7A543B] border-[#E3D4C5]'}`}>
                    {bd.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-[#3F2C21] mb-1.5">Proactive Follow-Ups</p>
              <div className="grid grid-cols-2 gap-1.5">
                {PROACTIVE_OPTIONS.map((o) => (
                  <button key={o.id} type="button" onClick={() => setProactiveFreq(o.id)} className={`py-2 px-3 rounded-xl text-[11px] font-bold border ${proactiveFreq === o.id ? 'bg-[#1D7A5F] border-[#1D7A5F] text-white' : 'bg-[#EEF7F5] border-[#C7E3DB] text-[#1D7A5F]'}`}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4F7F3] border border-[#CFE3D6]">
              <div className="pr-2">
                <p className="text-xs font-bold text-[#1A382B] flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> Encrypt on device (AES-256)</p>
                <p className="text-[10px] text-[#4B6E5C]">{isWebCryptoAvailable() ? 'Active for new chats & memories' : 'Unavailable on non-HTTPS origin'}</p>
              </div>
              <button type="button" onClick={() => setEncEnabled((v) => !v)} className={`w-11 h-6 rounded-full p-0.5 shrink-0 ${encEnabled ? 'bg-[#1D7A5F]' : 'bg-[#C2D6CC]'}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${encEnabled ? 'translate-x-5' : ''}`} />
              </button>
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={handleClearChats} className="px-4 py-3 rounded-2xl bg-[#FCF1F2] border border-[#E8BFC3] text-xs font-bold text-[#9E2F3B]">
                Clear Chats
              </button>
              <button type="button" onClick={handleSaveCustomize} className="flex-1 py-3 rounded-2xl bg-[#7A543B] text-white text-xs font-bold flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4" /> Save Companion
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAFETY & DISCLOSURE SHEET */}
      {sheet === 'safety' && (
        <div className="fixed inset-0 z-[120] bg-[#3F2C21]/40 flex items-end justify-center p-4" onClick={() => setSheet(null)}>
          <div className="w-full max-w-md max-h-[82vh] overflow-y-auto bg-white rounded-3xl border border-[#E8D2BB] p-5 space-y-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#3F2C21] flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-[#1D7A5F]" /> Safety &amp; Privacy</h2>
              <button type="button" onClick={() => setSheet(null)} aria-label="Close sheet" className="p-2 rounded-full bg-[#FAF6F1] text-[#7A543B]"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-[#594435] leading-relaxed">{getAiDisclosure(displayName, profile?.age)}</p>
            <ul className="space-y-1.5 text-xs text-[#594435]">
              <li>• <strong>No guilt-tripping:</strong> Take breaks anytime. Your data waits quietly without pressure.</li>
              <li>• <strong>Device-only storage:</strong> Chats and memories stay on your device, with AES-256-GCM encryption available.</li>
              <li>• <strong>You control memory:</strong> View, edit, delete, or turn off saved memories anytime.</li>
              <li>• <strong>Age-appropriate limits:</strong> {isMinor ? 'Active (under-18 safety guardrails enabled).' : 'Automatically enabled if profile age is under 18.'}</li>
            </ul>
            <div className="pt-2 border-t border-[#ECE1D5] space-y-1.5">
              <p className="text-xs font-bold text-[#9E2F3B]">Real Help Resources</p>
              {CRISIS_HELPLINES.slice(0, 4).map((line) => (
                <div key={line.name} className="flex items-center justify-between text-xs py-1">
                  <span><strong>{line.name}</strong> ({line.region})</span>
                  {line.tel ? <a href={`tel:${line.tel}`} className="font-bold text-[#9E2F3B] underline">{line.contact}</a> : <span className="text-[#7A543B]">{line.contact}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
