import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET() {
  try {
    const [prizesRes, participantsRes, logsRes] = await Promise.all([
      supabaseAdmin
        .from('prizes')
        .select('id, title, description, total_quantity')
        .order('total_quantity', { ascending: true }),
      supabaseAdmin
        .from('participants')
        .select('id, full_name, ticket_code, contact_info')
        .order('ticket_code', { ascending: true }),
      supabaseAdmin
        .from('draw_logs')
        .select(
          `
          id,
          prize_id,
          participant_id,
          created_at,
          prizes ( title ),
          participants ( full_name, ticket_code, contact_info )
        `
        )
        .order('created_at', { ascending: false }),
    ]);

    if (prizesRes.error) throw prizesRes.error;
    if (participantsRes.error) throw participantsRes.error;
    if (logsRes.error) throw logsRes.error;

    const drawnCountByPrize: Record<string, number> = {};
    const winners = (logsRes.data ?? []).map((row: any) => {
      drawnCountByPrize[row.prize_id] = (drawnCountByPrize[row.prize_id] ?? 0) + 1;
      return {
        winner_log_id: row.id,
        participant_id: row.participant_id,
        full_name: row.participants?.full_name ?? '',
        ticket_code: row.participants?.ticket_code ?? '',
        contact_info: row.participants?.contact_info ?? '',
        prize_title: row.prizes?.title ?? '',
        drawn_at: row.created_at ?? new Date().toISOString(),
      };
    });

    const prizes = (prizesRes.data ?? []).map((p) => ({
      ...p,
      drawn_count: drawnCountByPrize[p.id] ?? 0,
      remaining_quantity: Math.max(
        0,
        (p.total_quantity ?? 0) - (drawnCountByPrize[p.id] ?? 0)
      ),
    }));

    return NextResponse.json({
      prizes,
      participants: participantsRes.data ?? [],
      winners,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load draw data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { prizeId } = await req.json();

    if (!prizeId || typeof prizeId !== 'string') {
      return NextResponse.json({ error: 'Missing prizeId' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin.rpc('draw_random_winner', {
      p_prize_id: prizeId,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const raw = Array.isArray(data) ? data[0] : data;
    if (!raw) {
      return NextResponse.json({ error: 'No winner returned' }, { status: 400 });
    }

    const winner = {
      winner_log_id: raw.winner_log_id,
      participant_id: raw.participant_id,
      full_name: raw.full_name,
      ticket_code: raw.ticket_code,
      contact_info: raw.contact_info,
      prize_title: raw.prize_title,
      drawn_at: new Date().toISOString(),
    };

    return NextResponse.json({ winner });
  } catch {
    return NextResponse.json(
      { error: 'Unexpected error while drawing winner' },
      { status: 500 }
    );
  }
}
