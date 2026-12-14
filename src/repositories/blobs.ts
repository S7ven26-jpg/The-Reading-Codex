import { db } from '../db/db';
import type { ID, StoredBlob } from '../domain/types';
import { newId, nowISO } from '../domain/util';

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'];

export interface PreparedImage {
  data: Blob;
  mime: string;
  width?: number;
  height?: number;
}

export function validateImageFile(file: Blob): string | null {
  if (file.size > MAX_IMAGE_BYTES) return 'La imagen supera los 15 MB.';
  if (file.type && !ACCEPTED.includes(file.type)) return 'Formato de imagen no admitido (usa JPG, PNG o WebP).';
  return null;
}

/**
 * Reduce la imagen (lado mayor ≤ maxSide) y la recomprime a JPEG.
 * Se ejecuta FUERA de las transacciones de IndexedDB (las operaciones asíncronas
 * no relacionadas con la base de datos cerrarían la transacción).
 * También elimina metadatos EXIF (ubicación, etc.) al redibujar.
 */
export async function prepareImage(file: Blob, maxSide = 900): Promise<PreparedImage> {
  const problem = validateImageFile(file);
  if (problem) throw new Error(problem);
  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') throw new Error('sin canvas');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('sin contexto 2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const data = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (!data) throw new Error('no se pudo comprimir');
    return { data, mime: 'image/jpeg', width: w, height: h };
  } catch {
    return { data: file, mime: file.type || 'application/octet-stream' };
  }
}

export async function addBlob(img: PreparedImage, opts: { isDemo?: boolean; source?: string } = {}): Promise<ID> {
  const record: StoredBlob = {
    id: newId(),
    createdAt: nowISO(),
    mime: img.mime,
    data: img.data,
    width: img.width,
    height: img.height,
    source: opts.source,
    ...(opts.isDemo ? { isDemo: true } : {})
  };
  await db.blobs.add(record);
  return record.id;
}
