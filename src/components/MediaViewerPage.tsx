import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { MediaItem, PlatformStats } from '../types';
import {
  buildFullUrl,
  copyTextToClipboard,
  formatBytes,
  formatDuration,
  formatThaiDate,
} from '../utils/mediaClient';

interface MediaViewerPageProps {
  mediaId: string;
  onBackHome: () => void;
  onStatsUpdated: (stats: PlatformStats) => void;
}

export const MediaViewerPage: React.FC<MediaViewerPageProps> = ({
  mediaId,
  onBackHome,
  onStatsUpdated,
}) => {
  const [item, setItem] = useState<MediaItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [zoomActual, setZoomActual] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'viewer' | 'stream' | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setImgFailed(false);

    fetch(`/api/media/${encodeURIComponent(mediaId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'ไม่พบสื่อสำหรับลิงก์นี้');
        }
        return data as { item: MediaItem; stats: PlatformStats };
      })
      .then((data) => {
        if (!active) return;
        setItem(data.item);
        onStatsUpdated(data.stats);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดสื่อได้');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mediaId, onStatsUpdated]);

  const handleCopy = async (key: 'viewer' | 'stream', pathValue: string) => {
    const ok = await copyTextToClipboard(buildFullUrl(pathValue));
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0B101B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>กลับสู่หน้าหลัก Maieverything</span>
        </button>

        {item && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy('viewer', item.viewerPath)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'viewer' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>คัดลอกลิงก์แล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>คัดลอกลิงก์หน้านี้</span>
                </>
              )}
            </button>

            <a
              href={`${item.streamPath}?download=1`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>ดาวน์โหลดไฟล์</span>
            </a>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-16 text-center">
          <p className="text-sm text-slate-400 font-mono">กำลังดึงสัญญาณสื่อจากคลังอวกาศ...</p>
        </div>
      ) : errorMsg || !item ? (
        <div className="rounded-xl border border-rose-500/30 bg-[#0B101B] p-14 text-center space-y-4">
          <h1 className="text-xl font-semibold text-slate-100">ไม่พบลิงก์สื่อที่ต้องการ</h1>
          <p className="text-sm text-slate-400">{errorMsg || 'ลิงก์นี้อาจไม่ถูกต้องหรือถูกลบออกแล้ว'}</p>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
          >
            สร้างลิงก์ใหม่บน Maieverything
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#0B101B] overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-800 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h1 className="text-2xl font-semibold text-slate-100 break-words">
                {item.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                <span>{item.kind === 'video' ? 'วิดีโอ' : 'รูปภาพ'}</span>
                <span aria-hidden="true">·</span>
                <span>{item.mimeType}</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(item.sizeBytes)}</span>
                {item.width && item.height && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.width}×{item.height} px
                    </span>
                  </>
                )}
                {item.durationSec !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(item.durationSec)}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>เปิดดูแล้ว {item.views.toLocaleString('th-TH')} ครั้ง</span>
                <span aria-hidden="true">·</span>
                <span>{formatThaiDate(item.createdAt)}</span>
              </div>
            </div>

            {item.kind === 'image' && (
              <button
                type="button"
                onClick={() => setZoomActual((z) => !z)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {zoomActual ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>พอดีหน้าจอ</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>ขยายขนาดจริง</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="bg-[#04060B] p-4 sm:p-6 flex items-center justify-center min-h-[380px] overflow-auto">
            {item.kind === 'video' ? (
              <video
                src={item.streamPath}
                controls
                autoPlay
                playsInline
                className="max-h-[72vh] w-full max-w-5xl rounded-lg border border-slate-800/80 bg-black"
              />
            ) : imgFailed ? (
              <div className="flex flex-col items-center justify-center p-12 text-center border border-slate-800 rounded-lg bg-[#0B101B]">
                <p className="text-sm text-slate-300">{item.title}</p>
                <p className="text-xs text-slate-500 mt-1">ไม่สามารถแสดงตัวอย่างภาพได้</p>
              </div>
            ) : (
              <img
                src={item.streamPath}
                alt={item.title}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={
                  zoomActual
                    ? 'max-w-none rounded-lg border border-slate-800/80'
                    : 'max-h-[72vh] w-auto max-w-full object-contain rounded-lg border border-slate-800/80'
                }
              />
            )}
          </div>

          <div className="px-6 py-4 border-t border-slate-800 bg-[#080C15] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-1 min-w-[260px]">
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">Direct URL:</span>
              <input
                type="text"
                readOnly
                value={buildFullUrl(item.streamPath)}
                className="w-full rounded-md border border-slate-800 bg-[#05080F] px-3 py-1.5 text-xs font-mono text-slate-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopy('stream', item.streamPath)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedKey === 'stream' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'stream' ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
              </button>
            </div>

            <a
              href={item.streamPath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>เปิดไฟล์ต้นฉบับในแท็บใหม่</span>
            </a>
          </div>
        </div>
      )}
    </main>
  );
};
