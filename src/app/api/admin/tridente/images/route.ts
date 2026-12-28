import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createTridenteServiceClient } from '@/lib/supabase/tridente';

const BUCKET = 'tridente-product-images';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function detectImageType(bytes: Uint8Array): { mimeType: string; extension: string } | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  if (bytes.length >= 6) {
    const gifHeader = Buffer.from(bytes.subarray(0, 6)).toString('ascii');
    if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
      return { mimeType: 'image/gif', extension: 'gif' };
    }
  }
  return null;
}

async function ensurePublicBucket(supabase: NonNullable<ReturnType<typeof createTridenteServiceClient>>) {
  const { data: existingBucket, error: getError } = await supabase.storage.getBucket(BUCKET);
  if (!getError) {
    return existingBucket.public
      ? null
      : 'El espacio de imágenes de Tridente existe, pero no es público.';
  }

  const { error: createError } = await supabase.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: MAX_FILE_BYTES,
    allowedMimeTypes: ALLOWED_MIME_TYPES,
  });
  if (!createError) return null;

  const { data: createdByAnotherRequest, error: verifyError } = await supabase.storage.getBucket(BUCKET);
  if (!verifyError && createdByAnotherRequest.public) return null;

  console.error('Tridente image bucket provisioning failed:', createError.name);
  return 'No se pudo preparar el espacio para imágenes de Tridente.';
}

export async function POST(request: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const supabase = createTridenteServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Falta configurar la conexión privada con Tridente.' }, { status: 503 });
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_FILE_BYTES + 64 * 1024) {
    return NextResponse.json({ error: 'La imagen supera el máximo permitido de 10 MB.' }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'No se pudo leer el archivo de imagen.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Seleccioná una imagen válida.' }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'La imagen supera el máximo permitido de 10 MB.' }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const imageType = detectImageType(bytes);
  if (!imageType || (file.type && file.type !== imageType.mimeType)) {
    return NextResponse.json({ error: 'Usá una imagen JPG, PNG, WebP o GIF válida.' }, { status: 415 });
  }

  const bucketError = await ensurePublicBucket(supabase);
  if (bucketError) {
    return NextResponse.json({ error: bucketError }, { status: 503 });
  }

  const filePath = `${randomUUID()}.${imageType.extension}`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, Buffer.from(bytes), {
      contentType: imageType.mimeType,
      upsert: false,
    });

  if (uploadError) {
    console.error('Tridente image upload failed:', uploadError.name);
    return NextResponse.json({ error: 'No se pudo guardar la imagen en Supabase Tridente.' }, { status: 500 });
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
  return NextResponse.json({ url: data.publicUrl }, { status: 201 });
}
