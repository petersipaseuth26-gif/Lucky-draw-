'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ParticipantsImporter } from '@/components/ParticipantsImporter';
import {
  exportWinnersCsv,
  maskContact,
  type WinnerRecord,
} from '@/lib/luckyDrawExport';

type ParticipantRow = {
  id: string;
  full_name: string;
  ticket_code: string;
  contact_info: string;
};

type PrizeRow = {
  id: string;
  title: string;
  description: string | null;
  total_quantity: number;
  drawn_count: number;
  remaining_quantity: number;
};

const DRAW_DURATION_MS = 3000;

export default function LuckyDrawPage() {
  const [prizes, setPrizes] = useState<PrizeRow[]>([]);
  const [selectedPrizeId, setSelectedPrizeId] = useState<string>('');
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [winners, setWinners] = useState<WinnerRecord[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isDrawing, setIsDrawing] = useState(false);
  const [displayItem, setDisplayItem] = useState<ParticipantRow | null>(null);
  const [latestWinner, setLatestWinner] = useState<WinnerRecord | null>(null);
  const [maskContacts, setMaskContacts] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const animTimerRef = useRef<number | null>(null);

  const loadDrawData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/draw', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดข้อมูลไม่สำเร็จ');

      const loadedPrizes: PrizeRow[] = json.prizes ?? [];
      const loadedParticipants: ParticipantRow[] = json.participants ?? [];
      const loadedWinners: WinnerRecord[] = json.winners ?? [];

      setPrizes(loadedPrizes);
      setParticipants(loadedParticipants);
      setWinners(loadedWinners);

      if (loadedPrizes.length > 0) {
        setSelectedPrizeId((prev) =>
          loadedPrizes.some((p) => p.id === prev) ? prev : loadedPrizes[0].id
        );
      }
      if (loadedParticipants.length > 0) {
        setDisplayItem((prev) => prev ?? loadedParticipants[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDrawData();
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, [loadDrawData]);

  const activePrize = useMemo(
    () => prizes.find((p) => p.id === selectedPrizeId) ?? prizes[0],
    [prizes, selectedPrizeId]
  );

  const wonParticipantIds = useMemo(
    () => new Set(winners.map((w) => w.participant_id)),
    [winners]
  );

  const eligiblePool = useMemo(() => {
    const filtered = participants.filter((p) => !wonParticipantIds.has(p.id));
    return filtered.length > 0 ? filtered : participants;
  }, [participants, wonParticipantIds]);

  function runSpinAnimation(finalWinner: WinnerRecord): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      const candidates =
        eligiblePool.length > 0
          ? eligiblePool
          : [
              {
                id: finalWinner.participant_id,
                full_name: finalWinner.full_name,
                ticket_code: finalWinner.ticket_code,
                contact_info: finalWinner.contact_info,
              },
            ];

      let idx = 0;

      const step = () => {
        const elapsed = performance.now() - start;
        const progress = Math.min(elapsed / DRAW_DURATION_MS, 1);

        if (progress >= 1) {
          setDisplayItem({
            id: finalWinner.participant_id,
            full_name: finalWinner.full_name,
            ticket_code: finalWinner.ticket_code,
            contact_info: finalWinner.contact_info,
          });
          resolve();
          return;
        }

        idx = (idx + 1) % candidates.length;
        setDisplayItem(candidates[idx]);

        const delay = Math.round(50 + Math.pow(progress, 2.2) * 210);
        animTimerRef.current = window.setTimeout(step, delay);
      };

      step();
    });
  }

  async function handleDraw() {
    if (isDrawing || !activePrize) return;
    setErrorMsg(null);
    setIsDrawing(true);

    try {
      const res = await fetch('/api/draw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prizeId: activePrize.id }),
      });

      const json = await res.json();
      if (!res.ok || !json.winner) {
        throw new Error(json.error || 'ไม่สามารถสุ่มรางวัลได้');
      }

      const winner: WinnerRecord = json.winner;
      await runSpinAnimation(winner);

      setLatestWinner(winner);
      await loadDrawData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setIsDrawing(false);
    }
  }

  const formatContact = (contact: string) =>
    maskContacts ? maskContact(contact) : contact;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold">Random Lucky Draw</h1>
          <p className="text-sm text-neutral-500">
            ผู้เข้าร่วมทั้งหมด {participants.length} คน · เหลือสิทธิ์สุ่ม{' '}
            {Math.max(0, participants.length - wonParticipantIds.size)} คน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMaskContacts((v) => !v)}
            className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-neutral-50"
          >
            {maskContacts ? 'แสดงเบอร์เต็ม (Admin)' : 'ซ่อนเบอร์โทร (Mask)'}
          </button>

          <button
            type="button"
            disabled={winners.length === 0}
            onClick={() => exportWinnersCsv(winners, { masked: maskContacts })}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40"
          >
            Export CSV ({winners.length})
          </button>
        </div>
      </header>

      <section className="rounded-2xl border bg-neutral-950 p-8 text-center text-white shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-center gap-3">
          <select
            value={selectedPrizeId}
            disabled={isDrawing || isLoading || prizes.length === 0}
            onChange={(e) => setSelectedPrizeId(e.target.value)}
            className="rounded-lg bg-neutral-800 px-4 py-2 text-sm text-white outline-none ring-1 ring-neutral-700"
          >
            {prizes.map((p) => (
              <option key={p.id} value={p.id} disabled={p.remaining_quantity <= 0}>
                {p.title}
                {p.description ? ` (${p.description})` : ''} — คงเหลือ {p.remaining_quantity}/
                {p.total_quantity}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={
              isDrawing ||
              isLoading ||
              !activePrize ||
              activePrize.remaining_quantity <= 0
            }
            onClick={handleDraw}
            className="rounded-lg bg-amber-400 px-6 py-2 text-sm font-bold text-neutral-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {isDrawing ? 'กำลังสุ่ม (3s)...' : 'เริ่มสุ่มรางวัล'}
          </button>
        </div>

        <div className="my-6 rounded-xl border border-neutral-800 bg-neutral-900 px-6 py-10">
          <p className="text-xs uppercase tracking-widest text-amber-300">
            {latestWinner && !isDrawing
              ? `ผู้โชคดี: ${latestWinner.prize_title}`
              : 'รายชื่อที่กำลังสุ่ม'}
          </p>
          <div className="mt-3 text-4xl font-extrabold tracking-tight">
            {isLoading
              ? 'กำลังโหลด...'
              : displayItem
                ? displayItem.full_name
                : 'ไม่มีรายชื่อ'}
          </div>
          <div className="mt-2 font-mono text-xl text-amber-200">
            {displayItem ? `ตั๋ว: ${displayItem.ticket_code}` : ''}
          </div>
          <div className="mt-1 font-mono text-lg text-neutral-300">
            {displayItem ? formatContact(displayItem.contact_info) : '-'}
          </div>
        </div>

        {errorMsg && (
          <p className="rounded-lg bg-red-950/70 px-4 py-2 text-sm text-red-200">
            {errorMsg}
          </p>
        )}
      </section>

      <ParticipantsImporter onImported={loadDrawData} />

      <section className="rounded-xl border bg-white p-5">
        <h2 className="mb-3 text-lg font-semibold">ประวัติผู้ถูกรางวัล (draw_logs)</h2>
        {winners.length === 0 ? (
          <p className="text-sm text-neutral-500">ยังไม่มีการสุ่มรางวัล</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-neutral-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">รางวัล</th>
                  <th className="py-2 pr-3">ชื่อ</th>
                  <th className="py-2 pr-3">ตั๋ว</th>
                  <th className="py-2 pr-3">เบอร์โทร/ติดต่อ</th>
                  <th className="py-2">เวลา</th>
                </tr>
              </thead>
              <tbody>
                {winners.map((w, i) => (
                  <tr key={w.winner_log_id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3">{winners.length - i}</td>
                    <td className="py-2.5 pr-3 font-medium">{w.prize_title}</td>
                    <td className="py-2.5 pr-3">{w.full_name}</td>
                    <td className="py-2.5 pr-3 font-mono">{w.ticket_code}</td>
                    <td className="py-2.5 pr-3 font-mono">
                      {formatContact(w.contact_info)}
                    </td>
                    <td className="py-2.5 text-neutral-500">
                      {new Date(w.drawn_at).toLocaleTimeString('th-TH')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
