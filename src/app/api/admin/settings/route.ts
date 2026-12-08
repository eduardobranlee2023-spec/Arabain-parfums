import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createServiceClient } from '@/lib/supabase/server';

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}

export async function PATCH(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await req.json();
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('store_settings')
    .update({
      store_name: body.store_name,
      alias_mp: body.alias_mp,
      cbu_cvu: body.cbu_cvu,
      account_holder: body.account_holder,
      origin_postal_code: body.origin_postal_code,
      shipping_buffer_percent: Number(body.shipping_buffer_percent || 0),
      fallback_branch_price: Number(body.fallback_branch_price || 11500),
      fallback_home_price: Number(body.fallback_home_price || 14800),
    })
    .eq('id', 1)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}

