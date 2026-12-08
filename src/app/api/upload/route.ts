import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No se recibió ningún archivo.' }, { status: 400 });
    }

    const maxBytes = 10 * 1024 * 1024; // 10MB
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: 'El archivo supera el máximo permitido de 10MB.' },
        { status: 400 }
      );
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
    const fileName = `comprobante-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const supabase = createServiceClient();
    const { error: uploadError } = await supabase.storage
      .from('comprobantes')
      .upload(fileName, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) {
      console.error('Error subiendo comprobante:', uploadError);
      return NextResponse.json(
        { error: 'No se pudo subir el comprobante.' },
        { status: 500 }
      );
    }

    const { data: publicData } = supabase.storage
      .from('comprobantes')
      .getPublicUrl(fileName);

    return NextResponse.json({ url: publicData.publicUrl });
  } catch (err) {
    console.error('Error en /api/upload:', err);
    return NextResponse.json({ error: 'Error interno al subir archivo.' }, { status: 500 });
  }
}

