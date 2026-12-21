'use client';

import React, { useMemo, useState } from 'react';
import {
  parseParticipantsFile,
  type ParsedParticipantRow,
} from '@/lib/importParticipants';

type Props = {
  onImported?: () => void;
};

export function ParticipantsImporter({ onImported }: Props) {
  const [rows, setRows] = useState<ParsedParticipantRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const validRows = useMemo(
    () => rows.filter((r) => r.errors.length === 0 && !r.isDuplicateInFile),
    [rows]
  );

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setSummary(null);
    setIsParsing(true);

    try {
      const parsed = await parseParticipantsFile(file);
      setRows(parsed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อ่านไฟล์ไม่สำเร็จ');
    } finally {
      setIsParsing(false);
    }
  }

  async function handleImport() {
    if (validRows.length === 0 || isSubmitting) return;
    setErrorMsg(null);
    setSummary(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/participants/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: validRows.map((r) => ({
            full_name: r.full_name,
            ticket_code: r.ticket_code,
            contact_info: r.contact_info,
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'นำเข้าข้อมูลไม่สำเร็จ');

      const dupCount = Array.isArray(json.skippedDuplicates)
        ? json.skippedDuplicates.length
        : 0;
      setSummary(
        `นำเข้าสำเร็จ ${json.insertedCount} รายการ · ข้ามแถวซ้ำในระบบ ${dupCount} รายการ`
      );
      onImported?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">นำเข้ารายชื่อจาก CSV / Excel</h2>
          <p className="text-xs text-neutral-500">
            รองรับคอลัมน์: full_name (ชื่อ), ticket_code (รหัสตั๋ว), contact_info (เบอร์โทร)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileChange}
            disabled={isParsing || isSubmitting}
            className="text-sm"
          />
          <button
            type="button"
            disabled={validRows.length === 0 || isSubmitting}
            onClick={handleImport}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40"
          >
            {isSubmitting ? 'กำลังนำเข้า...' : `นำเข้า (${validRows.length})`}
          </button>
        </div>
      </div>

      {summary && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {summary}
        </p>
      )}
      {errorMsg && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorMsg}
        </p>
      )}

      {rows.length > 0 && (
        <div className="max-h-72 overflow-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-neutral-100 text-neutral-600">
              <tr>
                <th className="p-2">แถว</th>
                <th className="p-2">ชื่อ</th>
                <th className="p-2">ตั๋ว</th>
                <th className="p-2">เบอร์โทร/ติดต่อ</th>
                <th className="p-2">สถานะ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const statusText =
                  r.errors.length > 0
                    ? r.errors.join(', ')
                    : r.isDuplicateInFile
                      ? 'ซ้ำในไฟล์'
                      : 'พร้อมนำเข้า';
                const isBad = r.errors.length > 0 || r.isDuplicateInFile;

                return (
                  <tr
                    key={`${r.rowNumber}-${r.ticket_code}`}
                    className={isBad ? 'bg-amber-50/70' : ''}
                  >
                    <td className="border-t p-2">{r.rowNumber}</td>
                    <td className="border-t p-2">{r.full_name || '-'}</td>
                    <td className="border-t p-2 font-mono">{r.ticket_code || '-'}</td>
                    <td className="border-t p-2 font-mono">{r.contact_info || '-'}</td>
                    <td
                      className={`border-t p-2 font-medium ${
                        isBad ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {statusText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
