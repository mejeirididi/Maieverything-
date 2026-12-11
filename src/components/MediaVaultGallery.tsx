import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Film, Image as ImageIcon } from 'lucide-react';
import type { MediaItem } from '../types';
import {
  buildFullUrl,
  copyTextToClipboard,
  formatBytes,
  formatDuration,
} from '../utils/mediaClient';

interface MediaVaultGalleryProps {
  items: MediaItem[];
  onOpenViewer: (id: string) => void;
}

type GalleryFilter = 'all' | 'video' | 'image';

export const MediaVaultGallery: React.FC<MediaVaultGalleryProps> = ({
  items,
  onOpenViewer,
}) => {
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filteredItems = items.filter((item) => {
    if (filter === 'all') return true;
    return item.kind === filter;
  });

  const handleCopyLink = async (item: MediaItem) => {
    const ok = await copyTextToClipboard(buildFullUrl(item.viewerPath));
    if (ok) {
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <section id="gallery" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-100">
            คลังลิงก์ล่าสุดบน Maieverything
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            ไฟล์รูปภาพและวิดีโอที่ถูกแปลงเป็นลิงก์แล้ว สามารถเปิดดูซ้ำหรือคัดลอกลิงก์ไปแชร์ต่อได้ทันที
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B101B] p-1">
          {[
            { id: 'all' as const, label: 'ทั้งหมด' },
            { id: 'video' as const, label: 'วิดีโอ' },
            { id: 'image' as const, label: 'รูปภาพ' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-12 text-center">
          <p className="text-sm text-slate-400">
            ยังไม่มีสื่อในหมวดนี้ อัปโหลดรูปภาพหรือวิดีโอข้างบนเพื่อสร้างลิงก์แรกของคุณ
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-800 bg-[#0B101B] overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-700"
            >
              <button
                type="button"
                onClick={() => onOpenViewer(item.id)}
                className="relative aspect-video w-full bg-[#05070C] overflow-hidden text-left cursor-pointer group"
              >
                {item.kind === 'video' ? (
                  <video
                    src={item.streamPath}
                    muted
                    preload="metadata"
                    playsInline
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                ) : failedImages[item.id] ? (
                  <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B101B] to-[#05070C] p-4">
                    <ImageIcon className="h-7 w-7 text-slate-600 mb-2" />
                    <span className="text-xs text-slate-400 truncate max-w-full">
                      {item.title}
                    </span>
                  </div>
                ) : (
                  <img
                    src={item.streamPath}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                    }
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
                <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-200">
                  <span className="inline-flex items-center gap-1">
                    {item.kind === 'video' ? (
                      <Film className="h-3 w-3 text-cyan-400" />
                    ) : (
                      <ImageIcon className="h-3 w-3 text-cyan-400" />
                    )}
                    <span>{item.kind === 'video' ? 'VIDEO' : 'IMAGE'}</span>
                  </span>
                  {item.durationSec !== null && (
                    <span>{formatDuration(item.durationSec)}</span>
                  )}
                </div>
              </button>

              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 truncate">
                    {item.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{formatBytes(item.sizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>ดู {item.views.toLocaleString('th-TH')} ครั้ง</span>
                    {item.conversionMode === 'transcode' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyan-400">แปลงวิดีโอ</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>คัดลอกแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>คัดลอกลิงก์</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenViewer(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>เปิดดู</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
