import type { MediaItem, PlatformStats } from '../types';

const VISITOR_STORAGE_KEY = 'maieverything_visitor_id';

export function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `v_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function buildFullUrl(relativePath: string): string {
  if (typeof window === 'undefined') return relativePath;
  return `${window.location.origin}${relativePath.startsWith('/') ? relativePath : `/${relativePath}`}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[idx]}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatThaiDate(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

export interface MediaDimensions {
  width: number | null;
  height: number | null;
  durationSec: number | null;
}

export async function extractMediaDimensions(file: File): Promise<MediaDimensions> {
  const objectUrl = URL.createObjectURL(file);
  try {
    if (file.type.startsWith('image/')) {
      return await new Promise<MediaDimensions>((resolve) => {
        const img = new Image();
        img.onload = () => {
          resolve({
            width: img.naturalWidth || null,
            height: img.naturalHeight || null,
            durationSec: null,
          });
        };
        img.onerror = () => resolve({ width: null, height: null, durationSec: null });
        img.src = objectUrl;
      });
    }

    if (file.type.startsWith('video/')) {
      return await new Promise<MediaDimensions>((resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
          resolve({
            width: video.videoWidth || null,
            height: video.videoHeight || null,
            durationSec: Number.isFinite(video.duration) ? video.duration : null,
          });
        };
        video.onerror = () => resolve({ width: null, height: null, durationSec: null });
        video.src = objectUrl;
      });
    }

    return { width: null, height: null, durationSec: null };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface UploadMediaParams {
  file: File | Blob;
  filename: string;
  title?: string;
  conversionMode: 'direct' | 'transcode' | 'snapshot';
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
}

export interface UploadMediaResponse {
  item: MediaItem;
  stats: PlatformStats;
}

export function uploadMediaFile(
  params: UploadMediaParams,
  onProgress?: (percent: number) => void,
): Promise<UploadMediaResponse> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', params.file, params.filename);
    formData.append('visitorId', getOrCreateVisitorId());
    formData.append('conversionMode', params.conversionMode);
    if (params.title) formData.append('title', params.title);
    if (params.width) formData.append('width', String(params.width));
    if (params.height) formData.append('height', String(params.height));
    if (params.durationSec !== undefined && params.durationSec !== null) {
      formData.append('durationSec', String(params.durationSec));
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media', true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data as UploadMediaResponse);
        } else {
          reject(new Error(data?.error || 'อัปโหลดไม่สำเร็จ'));
        }
      } catch {
        reject(new Error('ไม่สามารถอ่านผลลัพธ์จากเซิร์ฟเวอร์ได้'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('การเชื่อมต่อเครือข่ายขัดข้องระหว่างอัปโหลด'));
    };

    xhr.send(formData);
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
