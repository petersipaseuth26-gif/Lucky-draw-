export type WinnerRecord = {
  winner_log_id: string;
  participant_id: string;
  full_name: string;
  ticket_code: string;
  contact_info: string;
  prize_title: string;
  drawn_at: string;
};

export function maskContact(contact: string): string {
  const digits = contact.replace(/\D/g, '');
  if (digits.length <= 4) return 'xxxx';
  const keepStart = digits.length >= 9 ? 3 : 2;
  const keepEnd = 2;
  const start = digits.slice(0, keepStart);
  const end = digits.slice(-keepEnd);
  const hiddenLen = Math.max(2, digits.length - keepStart - keepEnd);
  return `${start}${'x'.repeat(hiddenLen)}${end}`;
}

function escapeCsvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function exportWinnersCsv(
  winners: WinnerRecord[],
  options: { masked: boolean; filePrefix?: string }
) {
  const headers = [
    'ลำดับ',
    'รางวัล',
    'ชื่อผู้โชคดี',
    'รหัสตั๋ว (Ticket)',
    options.masked ? 'เบอร์โทร/ติดต่อ (Masked)' : 'เบอร์โทร/ติดต่อ',
    'เวลาที่สุ่มได้',
  ];

  const rows = winners.map((w, idx) => {
    const contactText = options.masked ? maskContact(w.contact_info) : w.contact_info;
    return [
      String(idx + 1),
      w.prize_title,
      w.full_name,
      w.ticket_code,
      contactText,
      new Date(w.drawn_at).toLocaleString('th-TH'),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const suffix = options.masked ? 'masked' : 'full';
  link.href = url;
  link.download = `${options.filePrefix ?? 'random-lucky-draw'}-${suffix}.csv`;
  link.click();

  URL.revokeObjectURL(url);
}
