import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import type { ConversionMode, MediaItem, MediaKind, PlatformStats } from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOAD_DIR = path.resolve(ROOT_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MIME_EXTENSION_MAP: Record<string, { ext: string; kind: MediaKind }> = {
  'image/png': { ext: '.png', kind: 'image' },
  'image/jpeg': { ext: '.jpg', kind: 'image' },
  'image/jpg': { ext: '.jpg', kind: 'image' },
  'image/webp': { ext: '.webp', kind: 'image' },
  'image/gif': { ext: '.gif', kind: 'image' },
  'video/mp4': { ext: '.mp4', kind: 'video' },
  'video/webm': { ext: '.webm', kind: 'video' },
  'video/quicktime': { ext: '.mov', kind: 'video' },
  'video/ogg': { ext: '.ogv', kind: 'video' },
};

interface StoredMediaRecord extends MediaItem {
  storedFilename: string;
}

interface DatabaseSchema {
  stats: PlatformStats;
  visitorHashes: string[];
  media: StoredMediaRecord[];
}

function createInitialDb(): DatabaseSchema {
  return {
    stats: {
      totalUsers: 0,
      totalConversions: 0,
      imageConversions: 0,
      videoConversions: 0,
      videoTranscodes: 0,
      totalViews: 0,
      updatedAt: new Date().toISOString(),
    },
    visitorHashes: [],
    media: [],
  };
}

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const initial = createInitialDb();
      saveDb(initial);
      return initial;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const initial = createInitialDb();
    return {
      stats: { ...initial.stats, ...(parsed.stats ?? {}) },
      visitorHashes: Array.isArray(parsed.visitorHashes) ? parsed.visitorHashes : [],
      media: Array.isArray(parsed.media) ? parsed.media : [],
    };
  } catch {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
}

function saveDb(db: DatabaseSchema): void {
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

let dbState: DatabaseSchema = loadDb();

function publicMedia(record: StoredMediaRecord): MediaItem {
  const { storedFilename: _ignored, ...item } = record;
  return item;
}

function isValidMediaId(id: string): boolean {
  return /^[A-Za-z0-9_-]{6,16}$/.test(id);
}

function sanitizeText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\r\n\t\0<>]/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLength);
}

function parseOptionalPositiveNumber(value: unknown, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > max) return null;
  return Math.round(num * 100) / 100;
}

function parseConversionMode(value: unknown): ConversionMode {
  if (value === 'transcode' || value === 'snapshot' || value === 'direct') {
    return value;
  }
  return 'direct';
}

function normalizeMimeType(rawMime: string): string {
  return rawMime.split(';')[0].trim().toLowerCase();
}

function resolveUploadPath(storedFilename: string): string | null {
  const resolved = path.resolve(UPLOAD_DIR, storedFilename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
      const normalizedMime = normalizeMimeType(file.mimetype || '');
      const allowed = MIME_EXTENSION_MAP[normalizedMime];
      if (!allowed) {
        cb(new Error('Unsupported file type'), '');
        return;
      }
      const id = crypto.randomBytes(6).toString('base64url');
      cb(null, `${id}${allowed.ext}`);
    },
  }),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const normalizedMime = normalizeMimeType(file.mimetype || '');
    if (!MIME_EXTENSION_MAP[normalizedMime]) {
      cb(new Error('รองรับเฉพาะไฟล์รูปภาพ (PNG, JPG, WEBP, GIF) และวิดีโอ (MP4, WEBM, MOV, OGG)'));
      return;
    }
    cb(null, true);
  },
});

function registerVisitor(rawVisitorId: unknown): void {
  if (typeof rawVisitorId !== 'string') return;
  const trimmed = rawVisitorId.trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(trimmed)) return;
  const hash = crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 24);
  if (!dbState.visitorHashes.includes(hash)) {
    dbState.visitorHashes.push(hash);
    if (dbState.visitorHashes.length > 50000) {
      dbState.visitorHashes = dbState.visitorHashes.slice(-50000);
    }
    dbState.stats.totalUsers += 1;
    dbState.stats.updatedAt = new Date().toISOString();
    saveDb(dbState);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'Maieverything' });
  });

  app.get('/api/stats', (_req: Request, res: Response) => {
    res.json(dbState.stats);
  });

  app.post('/api/stats/visit', (req: Request, res: Response) => {
    const visitorId = req.body?.visitorId;
    registerVisitor(visitorId);
    res.json(dbState.stats);
  });

  app.get('/api/media', (req: Request, res: Response) => {
    const filter = req.query.kind;
    const limitParam = Number(req.query.limit || 24);
    const safeLimit = Number.isFinite(limitParam) ? Math.min(Math.max(1, Math.floor(limitParam)), 60) : 24;

    let list = dbState.media;
    if (filter === 'image' || filter === 'video') {
      list = list.filter((item) => item.kind === filter);
    }

    const existingItems: MediaItem[] = [];
    for (const record of list.slice(0, safeLimit)) {
      const filePath = resolveUploadPath(record.storedFilename);
      if (filePath && fs.existsSync(filePath)) {
        existingItems.push(publicMedia(record));
      }
    }

    res.json({
      items: existingItems,
      stats: dbState.stats,
    });
  });

  app.post('/api/media', (req: Request, res: Response) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ';
        res.status(400).json({ error: message });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'กรุณาเลือกไฟล์รูปภาพหรือวิดีโอ' });
        return;
      }

      const normalizedMime = normalizeMimeType(file.mimetype || '');
      const allowed = MIME_EXTENSION_MAP[normalizedMime];
      if (!allowed) {
        const invalidPath = resolveUploadPath(file.filename);
        if (invalidPath && fs.existsSync(invalidPath)) {
          fs.unlinkSync(invalidPath);
        }
        res.status(400).json({ error: 'ชนิดไฟล์ไม่ได้รับอนุญาต' });
        return;
      }

      registerVisitor(req.body?.visitorId);

      const id = path.basename(file.filename, path.extname(file.filename));
      const cleanOriginalName = sanitizeText(file.originalname, `media${allowed.ext}`, 120);
      const defaultTitle = cleanOriginalName.replace(/\.[^/.]+$/, '') || 'สื่ออวกาศ';
      const title = sanitizeText(req.body?.title, defaultTitle, 100);
      const conversionMode = parseConversionMode(req.body?.conversionMode);
      const width = parseOptionalPositiveNumber(req.body?.width, 16384);
      const height = parseOptionalPositiveNumber(req.body?.height, 16384);
      const durationSec = parseOptionalPositiveNumber(req.body?.durationSec, 86400);

      const record: StoredMediaRecord = {
        id,
        title,
        originalName: cleanOriginalName,
        kind: allowed.kind,
        mimeType: normalizedMime,
        sizeBytes: file.size,
        width,
        height,
        durationSec,
        conversionMode,
        views: 0,
        createdAt: new Date().toISOString(),
        viewerPath: `/v/${id}`,
        streamPath: `/m/${id}`,
        storedFilename: file.filename,
      };

      dbState.media.unshift(record);
      if (dbState.media.length > 500) {
        dbState.media = dbState.media.slice(0, 500);
      }

      dbState.stats.totalConversions += 1;
      if (allowed.kind === 'image') {
        dbState.stats.imageConversions += 1;
      } else {
        dbState.stats.videoConversions += 1;
        if (conversionMode === 'transcode') {
          dbState.stats.videoTranscodes += 1;
        }
      }
      dbState.stats.updatedAt = new Date().toISOString();
      saveDb(dbState);

      res.status(201).json({
        item: publicMedia(record),
        stats: dbState.stats,
      });
    });
  });

  app.get('/api/media/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidMediaId(id)) {
      res.status(400).json({ error: 'รหัสลิงก์ไม่ถูกต้อง' });
      return;
    }

    const record = dbState.media.find((item) => item.id === id);
    if (!record) {
      res.status(404).json({ error: 'ไม่พบไฟล์สื่อสำหรับลิงก์นี้' });
      return;
    }

    const filePath = resolveUploadPath(record.storedFilename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'ไฟล์ต้นฉบับถูกลบหรือหมดอายุแล้ว' });
      return;
    }

    const countView = req.query.track !== '0';
    if (countView) {
      record.views += 1;
      dbState.stats.totalViews += 1;
      dbState.stats.updatedAt = new Date().toISOString();
      saveDb(dbState);
    }

    res.json({
      item: publicMedia(record),
      stats: dbState.stats,
    });
  });

  function handleStreamMedia(req: Request, res: Response) {
    const { id } = req.params;
    if (!isValidMediaId(id)) {
      res.status(400).send('Invalid media id');
      return;
    }

    const record = dbState.media.find((item) => item.id === id);
    if (!record) {
      res.status(404).send('Media not found');
      return;
    }

    const filePath = resolveUploadPath(record.storedFilename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).send('Media file missing');
      return;
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    if (req.query.download === '1') {
      const safeDownloadName = record.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    }

    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const start = Number(match[1]);
      const requestedEnd = match[2] ? Number(match[2]) : fileSize - 1;
      const end = Math.min(requestedEnd, fileSize - 1);

      if (start >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': chunkSize,
        'Content-Type': record.mimeType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': record.mimeType,
    });
    fs.createReadStream(filePath).pipe(res);
  }

  app.get('/api/media/:id/stream', handleStreamMedia);
  app.get('/m/:id', handleStreamMedia);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response) => {
      try {
        const htmlPath = path.resolve(ROOT_DIR, 'index.html');
        const template = fs.readFileSync(htmlPath, 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Internal Server Error';
        res.status(500).end(message);
      }
    });
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Maieverything server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
