import crypto from 'node:crypto';
import { env } from '../config/env';
import { getSupabaseClient } from '../config/supabase';
import { AppError } from '../utils/app-error';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface UploadPhotoResult {
  url: string;
  storagePath: string;
}

export async function uploadPhotoToStorage(
  file: Express.Multer.File,
  folder = 'applications'
): Promise<UploadPhotoResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw AppError.serviceUnavailable(
      'Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the backend environment.'
    );
  }

  const ext = MIME_TO_EXT[file.mimetype] ?? 'jpg';
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const storagePath = `${folder}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
      cacheControl: '3600',
    });

  if (uploadError) {
    console.error('Supabase Storage upload error:', uploadError);
    throw AppError.serviceUnavailable(
      `Failed to upload student picture to storage: ${uploadError.message}`
    );
  }

  const { data } = supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .getPublicUrl(storagePath);

  return {
    url: data.publicUrl,
    storagePath,
  };
}

export async function removePhotoFromStorage(pictureUrl: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || !env.SUPABASE_URL) return;

  const marker = `/storage/v1/object/public/${env.SUPABASE_STORAGE_BUCKET}/`;
  const index = pictureUrl.indexOf(marker);
  if (index === -1) return;

  const storagePath = pictureUrl.slice(index + marker.length);
  if (!storagePath) return;

  const { error } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .remove([storagePath]);

  if (error) {
    console.warn('Could not clean up old photo from storage:', error.message);
  }
}
