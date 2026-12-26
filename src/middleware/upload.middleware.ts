import multer from 'multer';
import { AppError } from '../utils/app-error';

export const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel's 4.5 MB payload cap)
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const uploadStudentPhoto = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      callback(
        AppError.badRequest('Only JPEG, PNG, and WebP images are allowed for student photos.')
      );
      return;
    }
    callback(null, true);
  },
}).single('picture');
