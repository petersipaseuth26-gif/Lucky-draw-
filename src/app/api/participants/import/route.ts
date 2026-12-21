import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

type IncomingRow = {
  full_name: string;
  ticket_code: string;
  contact_info: string;
};

export async function POST(req: Request) {
  try {
    const { rows } = (await req.json()) as { rows?: IncomingRow[] };

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: 'ไม่มีข้อมูลสำหรับนำเข้า' }, { status: 400 });
    }

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('participants')
      .select('ticket_code, contact_info');

    if (fetchError) throw fetchError;

    const existingTickets = new Set(
      (existing ?? []).map((r) => String(r.ticket_code ?? '').toUpperCase())
    );
    const existingContacts = new Set(
      (existing ?? []).map((r) => String(r.contact_info ?? '').replace(/\D/g, ''))
    );

    const toInsert: IncomingRow[] = [];
    const skippedDuplicates: Array<IncomingRow & { reason: string }> = [];

    for (const row of rows) {
      const ticketUpper = row.ticket_code.trim().toUpperCase();
      const contactDigits = row.contact_info.replace(/\D/g, '');

      if (existingTickets.has(ticketUpper)) {
        skippedDuplicates.push({ ...row, reason: 'รหัสตั๋วซ้ำในระบบ' });
        continue;
      }
      if (contactDigits && existingContacts.has(contactDigits)) {
        skippedDuplicates.push({ ...row, reason: 'เบอร์โทรซ้ำในระบบ' });
        continue;
      }

      existingTickets.add(ticketUpper);
      if (contactDigits) existingContacts.add(contactDigits);
      toInsert.push({
        full_name: row.full_name.trim(),
        ticket_code: ticketUpper,
        contact_info: row.contact_info.trim(),
      });
    }

    let insertedCount = 0;
    if (toInsert.length > 0) {
      const { error: insertError } = await supabaseAdmin
        .from('participants')
        .insert(toInsert);

      if (insertError) throw insertError;
      insertedCount = toInsert.length;
    }

    return NextResponse.json({
      insertedCount,
      skippedDuplicates,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'นำเข้าข้อมูลไม่สำเร็จ';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
