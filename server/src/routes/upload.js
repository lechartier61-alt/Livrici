import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { mkdirSync, existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? resolve(process.env.UPLOAD_DIR)
  : join(__dirname, '..', '..', 'uploads');
if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });

const router = Router();

// Stockage mémoire pour valider avant écriture
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 }, // protège la mémoire du processus
});

// Magic bytes — images
const IMAGE_MAGIC = {
  'image/jpeg': [[0xFF, 0xD8, 0xFF]],
  'image/png':  [[0x89, 0x50, 0x4E, 0x47]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]], // RIFF…WEBP
  'image/gif':  [[0x47, 0x49, 0x46, 0x38]],
};

// Magic bytes — vidéos courantes
const VIDEO_MAGIC = {
  'video/mp4':  [[0x00, 0x00, 0x00], [0x66, 0x74, 0x79, 0x70]], // ftyp à offset 4
  'video/webm': [[0x1A, 0x45, 0xDF, 0xA3]],
  'video/quicktime': [[0x00, 0x00, 0x00]],
};

const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};

function detectImageType(buffer) {
  for (const [type, sigs] of Object.entries(IMAGE_MAGIC)) {
    for (const sig of sigs) {
      if (sig.every((byte, i) => buffer[i] === byte)) {
        if (type === 'image/webp') {
          if (buffer.slice(8, 12).toString('ascii') !== 'WEBP') continue;
        }
        return type;
      }
    }
  }
  return null;
}

function detectVideoType(buffer) {
  // MP4 : "ftyp" box à offset 4
  if (buffer.slice(4, 8).toString('ascii') === 'ftyp') return 'video/mp4';
  // WebM : EBML header
  if (buffer[0] === 0x1A && buffer[1] === 0x45 && buffer[2] === 0xDF && buffer[3] === 0xA3) return 'video/webm';
  // MOV : "ftyp" ou "moov" / "free" / "wide" à offset 4
  const box4 = buffer.slice(4, 8).toString('ascii');
  if (['moov','free','wide','skip','pnot','PICT'].includes(box4)) return 'video/quicktime';
  return null;
}

/**
 * POST /api/upload — image ou vidéo (admin ou restaurateur).
 */
router.post('/', requireRole('admin', 'restaurant'), upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier fourni.' });

  const buf = req.file.buffer;
  // Détecte le vrai type
  const imageType = detectImageType(buf);
  const videoType = !imageType ? detectVideoType(buf) : null;
  const realType = imageType || videoType;

  if (!realType) {
    return res.status(400).json({ error: 'Format non reconnu. Images : JPEG, PNG, WebP, GIF. Vidéos : MP4, WebM, MOV.' });
  }

  const filename = `${crypto.randomBytes(16).toString('hex')}.${EXT[realType]}`;
  await writeFile(join(UPLOAD_DIR, filename), buf);

  const url = `${req.protocol}://${req.get('host')}/uploads/${filename}`;
  res.status(201).json({ url, type: realType, size: req.file.size });
}));

export { UPLOAD_DIR };
export default router;
