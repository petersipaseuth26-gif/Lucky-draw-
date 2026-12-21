import * as XLSX from 'xlsx';

export type ParsedParticipantRow = {
  rowNumber: number;
  full_name: string;
  ticket_code: string;
  contact_info: string;
  errors: string[];
  isDuplicateInFile: boolean;
};

export function normalizeContact(raw: string): string {
  return String(raw ?? '')
    .replace(/[^\d+]/g, '')
    .trim();
}

function pickField(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.trim().toLowerCase(), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export async function parseParticipantsFile(
  file: File
): Promise<ParsedParticipantRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  const seenTickets = new Set<string>();
  const seenContacts = new Set<string>();

  return rawRows.map((raw, index) => {
    const rowNumber = index + 2;
    const full_name = pickField(raw, ['full_name', 'name', 'ชื่อ', 'ชื่อ-นามสกุล']);
    const ticket_code = pickField(raw, [
      'ticket_code',
      'ticket',
      'code',
      'รหัสตั๋ว',
      'รหัสพนักงาน',
    ]).toUpperCase();
    const rawContact = pickField(raw, [
      'contact_info',
      'phone',
      'tel',
      'เบอร์โทร',
      'เบอร์ติดต่อ',
    ]);
    const contact_info = normalizeContact(rawContact);

    const errors: string[] = [];
    if (!full_name) errors.push('ไม่มีชื่อ');
    if (!ticket_code) errors.push('ไม่มีรหัสตั๋ว');

    const digitsOnly = contact_info.replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      errors.push('เบอร์โทร/ช่องทางติดต่อไม่ถูกต้อง');
    }

    const ticketKey = ticket_code ? `T:${ticket_code}` : '';
    const contactKey = digitsOnly ? `C:${digitsOnly}` : '';

    const isDuplicateInFile =
      (ticketKey !== '' && seenTickets.has(ticketKey)) ||
      (contactKey !== '' && seenContacts.has(contactKey));

    if (ticketKey) seenTickets.add(ticketKey);
    if (contactKey) seenContacts.add(contactKey);

    return {
      rowNumber,
      full_name,
      ticket_code,
      contact_info,
      errors,
      isDuplicateInFile,
    };
  });
}
