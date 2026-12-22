'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Plus, Check, Trash2, Bell } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { useKoraGsapEntrance } from '@/components/KoraGsapMotion';
import { db, generateId, nowISO, todayISO, type DBRecurringBill } from '@/lib/db';
import { currencySymbol, ensureKoraProfile } from '@/lib/koraStore';
import { cancelNotificationById, makeNumericId, scheduleBillReminder } from '@/lib/koraNotifications';
import toast from 'react-hot-toast';

export default function RecurringBillsPage() {
  const [bills, setBills] = useState<DBRecurringBill[]>([]);
  const [currency, setCurrency] = useState('₹');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('1');
  const [category, setCategory] = useState('Rent');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const scopeRef = useKoraGsapEntrance([]);

  const monthKey = todayISO().slice(0, 7);
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  const load = useCallback(async () => {
    const [p, list] = await Promise.all([
      ensureKoraProfile(),
      db.recurringBills.orderBy('dueDay').toArray().catch(() => []),
    ]);
    setCurrency(currencySymbol(p.currency));
    setBills(list);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !parseFloat(amount)) {
      toast.error('Enter bill name and amount.');
      return;
    }
    const bill: DBRecurringBill = {
      id: generateId(),
      name: name.trim(),
      amount: parseFloat(amount),
      dueDay: Math.max(1, Math.min(31, parseInt(dueDay, 10) || 1)),
      category,
      paidMonths: [],
      reminderEnabled,
      notifId: makeNumericId(),
      created_at: nowISO(),
    };
    await db.recurringBills.put(bill);
    await scheduleBillReminder(bill);
    setName('');
    setAmount('');
    toast.success('Recurring bill saved');
    load();
  };

  const togglePaid = async (b: DBRecurringBill) => {
    const paid = b.paidMonths?.includes(monthKey);
    const next = paid ? b.paidMonths.filter((m) => m !== monthKey) : [...(b.paidMonths || []), monthKey];
    await db.recurringBills.update(b.id, { paidMonths: next });
    toast.success(paid ? 'Marked unpaid' : `Marked paid for ${monthKey}`);
    load();
  };

  const remove = async (b: DBRecurringBill) => {
    await cancelNotificationById(b.notifId);
    await db.recurringBills.delete(b.id);
    load();
  };

  const dueDays = new Set(bills.map((b) => Math.min(daysInMonth, b.dueDay)));
  const paidDays = new Set(
    bills.filter((b) => b.paidMonths?.includes(monthKey)).map((b) => Math.min(daysInMonth, b.dueDay))
  );
  const totalDue = bills.reduce((s, b) => s + b.amount, 0);
  const totalPaid = bills.filter((b) => b.paidMonths?.includes(monthKey)).reduce((s, b) => s + b.amount, 0);

  return (
    <div ref={scopeRef} className="min-h-screen bg-[#F4F7F4] text-[#1D3529] pb-28 pt-12">
      <div className="px-4 pt-3 space-y-4">
        <header data-gsap="hero">
          <h1 className="font-display font-bold text-2xl text-[#1D3529] flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#2D5241]" /> Recurring Bills
          </h1>
          <p className="text-xs text-[#546B5D] mt-0.5">
            {currency}{totalPaid.toLocaleString()} paid of {currency}{totalDue.toLocaleString()} this month
          </p>
        </header>

        {/* Dot Calendar */}
        <div className="bg-white border border-[#CFE0D4] rounded-3xl p-4" data-gsap="card">
          <p className="text-xs font-bold text-[#2D5241] mb-2.5">
            {now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </p>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const hasBill = dueDays.has(day);
              const allPaid = hasBill && paidDays.has(day);
              const isToday = day === now.getDate();
              return (
                <div
                  key={day}
                  className={`h-9 rounded-lg flex flex-col items-center justify-center text-[11px] font-semibold border ${
                    isToday ? 'border-[#2D5241] bg-[#E6EFE9] text-[#1D3529]' : 'border-transparent bg-[#F4F7F4] text-[#455E50]'
                  }`}
                >
                  <span>{day}</span>
                  {hasBill && (
                    <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${allPaid ? 'bg-[#5E7E68]' : 'bg-[#B85C5C]'}`} />
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-[#546B5D] mt-2.5">Red dot = bill due • Green dot = paid</p>
        </div>

        {/* Add Bill Form */}
        <form onSubmit={handleAdd} className="bg-white border border-[#CFE0D4] rounded-3xl p-4 space-y-2.5" data-gsap="card">
          <h2 className="text-sm font-bold text-[#1D3529]">Add Monthly Bill</h2>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Bill name (e.g. Wi-Fi, Rent, Phone)" className="w-full rounded-xl bg-[#F4F7F4] border border-[#CFE0D4] px-3 py-2.5 text-xs text-[#1D3529] outline-none" />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="rounded-xl bg-[#F4F7F4] border border-[#CFE0D4] px-3 py-2 text-xs text-[#1D3529] outline-none" />
            <input type="number" min="1" max="31" value={dueDay} onChange={(e) => setDueDay(e.target.value)} placeholder="Due day" className="rounded-xl bg-[#F4F7F4] border border-[#CFE0D4] px-3 py-2 text-xs text-[#1D3529] outline-none" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl bg-[#F4F7F4] border border-[#CFE0D4] px-2 py-2 text-xs text-[#1D3529] outline-none">
              <option>Rent</option>
              <option>Phone</option>
              <option>Wi-Fi</option>
              <option>Utilities</option>
              <option>Subscription</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#455E50] font-medium pt-0.5">
            <input type="checkbox" checked={reminderEnabled} onChange={(e) => setReminderEnabled(e.target.checked)} />
            <Bell className="w-3.5 h-3.5 text-[#2D5241]" /> Notify me on the due date
          </label>
          <button type="submit" className="w-full py-2.5 rounded-2xl bg-[#2D5241] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98]">
            <Plus className="w-4 h-4" /> Save Bill
          </button>
        </form>

        {/* List */}
        <div className="space-y-2" data-gsap="card">
          {bills.length === 0 && (
            <div className="bg-white border border-[#CFE0D4] rounded-2xl p-5 text-center text-xs text-[#546B5D]">
              No recurring bills added yet.
            </div>
          )}
          {bills.map((b) => {
            const paid = b.paidMonths?.includes(monthKey);
            return (
              <div key={b.id} className="bg-white border border-[#CFE0D4] rounded-2xl p-3.5 flex items-center gap-3">
                <button type="button" onClick={() => togglePaid(b)} className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${paid ? 'bg-[#2D5241] border-[#2D5241] text-white' : 'border-[#A5C2AE] bg-[#F4F7F4]'}`} aria-label="Toggle paid">
                  {paid && <Check className="w-3.5 h-3.5" />}
                </button>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-bold truncate ${paid ? 'line-through text-[#6E8B7A]' : 'text-[#1D3529]'}`}>{b.name}</p>
                  <p className="text-[11px] text-[#546B5D]">{b.category} • Due day {b.dueDay} • {currency}{b.amount.toLocaleString()}</p>
                </div>
                <button type="button" onClick={() => remove(b)} className="p-1.5 text-[#7A9182] hover:text-[#8B3A3A]" aria-label="Delete bill">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <BottomNav />
    </div>
  );
}
