import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { MediaItem, PlatformStats } from '../types';
import {
  buildFullUrl,
  copyTextToClipboard,
  extractMediaDimensions,
  formatBytes,
  formatDuration,
  uploadMediaFile,
  type MediaDimensions,
} from '../utils/mediaClient';

interface MediaLinkUploaderProps {
  onMediaCreated: (item: MediaItem, stats: PlatformStats) => void;
  onOpenViewer: (id: string) => void;
  onSendToVideoStudio: (file: File) => void;
}

const SAMPLE_NEBULA_URL = '/src/assets/images/nebula_sample_preview_1796984232739.jpg';

const ACCEPTED_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
];

export const MediaLinkUploader: React.FC<MediaLinkUploaderProps> = ({
  onMediaCreated,
  onOpenViewer,
  onSendToVideoStudio,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<MediaDimensions>({
    width: null,
    height: null,
    durationSec: null,
  });
  const [title, setTitle] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdItem, setCreatedItem] = useState<MediaItem | null>(null);
  const [copiedField, setCopiedField] = useState<'viewer' | 'stream' | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelected = useCallback(async (file: File) => {
    setErrorMsg(null);
    setCreatedItem(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrorMsg('รองรับเฉพาะไฟล์รูปภาพ (PNG, JPG, WEBP, GIF) และวิดีโอ (MP4, WEBM, MOV, OGG)');
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setErrorMsg('ขนาดไฟล์ต้องไม่เกิน 100 MB');
      return;
    }

    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setSelectedFile(file);
    setTitle(file.name.replace(/\.[^/.]+$/, '') || 'สื่ออวกาศ');

    const meta = await extractMediaDimensions(file);
    setDimensions(meta);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void handleFileSelected(file);
      }
    },
    [handleFileSelected],
  );

  const handleConvertToLink = async () => {
    if (!selectedFile || isUploading) return;
    setIsUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);

    try {
      const result = await uploadMediaFile(
        {
          file: selectedFile,
          filename: selectedFile.name,
          title: title.trim() || selectedFile.name,
          conversionMode: 'direct',
          width: dimensions.width,
          height: dimensions.height,
          durationSec: dimensions.durationSec,
        },
        (pct) => setUploadProgress(pct),
      );
      setCreatedItem(result.item);
      onMediaCreated(result.item, result.stats);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างลิงก์');
    } finally {
      setIsUploading(false);
    }
  };

  const handleTrySampleImage = async () => {
    setErrorMsg(null);
    try {
      const response = await fetch(SAMPLE_NEBULA_URL);
      if (!response.ok) throw new Error('ไม่สามารถโหลดภาพตัวอย่างได้');
      const blob = await response.blob();
      const sampleFile = new File([blob], 'nebula_cluster_observatory.jpg', {
        type: 'image/jpeg',
      });
      await handleFileSelected(sampleFile);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถโหลดภาพตัวอย่างได้');
    }
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setTitle('');
    setCreatedItem(null);
    setErrorMsg(null);
    setUploadProgress(0);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleCopy = async (kind: 'viewer' | 'stream', pathValue: string) => {
    const ok = await copyTextToClipboard(buildFullUrl(pathValue));
    if (ok) {
      setCopiedField(kind);
      window.setTimeout(() => setCopiedField(null), 2000);
    }
  };

  const isVideo = selectedFile?.type.startsWith('video/') ?? false;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left: Dropzone & Upload Controls */}
      <div className="lg:col-span-6 bg-[#0B101B] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="text-lg font-semibold text-slate-100">
              นำเข้าไฟล์สื่อเพื่อสร้างลิงก์
            </h3>
            <button
              type="button"
              onClick={() => void handleTrySampleImage()}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ใช้ภาพตัวอย่างเนบิวลา
            </button>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`group relative rounded-lg border border-dashed p-8 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              dragActive
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700 bg-[#070A12] hover:border-slate-500'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileSelected(file);
              }}
            />

            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-800 bg-[#111827] text-cyan-400">
              <Upload className="h-5 w-5" />
            </div>

            <p className="text-sm font-medium text-slate-200">
              ลากและวางไฟล์รูปภาพหรือวิดีโอที่นี่ หรือคลิกเพื่อเลือกไฟล์
            </p>
            <p className="mt-1.5 text-xs text-slate-400 font-mono">
              PNG · JPG · WEBP · GIF · MP4 · WEBM · MOV · สูงสุด 100 MB
            </p>
          </div>

          {selectedFile && (
            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="media-title-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  ชื่อลิงก์ / คำอธิบายสื่อ
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="media-title-input"
                    type="text"
                    maxLength={100}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="ตั้งชื่อให้รูปภาพหรือวิดีโอของคุณ"
                    className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleReset}
                    aria-label="ล้างไฟล์ที่เลือก"
                    className="shrink-0 rounded-lg border border-slate-700 bg-[#111827] p-2.5 text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                <span>{isVideo ? 'วิดีโอ' : 'รูปภาพ'}</span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(selectedFile.size)}</span>
                {dimensions.width && dimensions.height && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {dimensions.width}×{dimensions.height} px
                    </span>
                  </>
                )}
                {dimensions.durationSec !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(dimensions.durationSec)}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          {isUploading ? (
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-cyan-300 tabular-nums">
                <span>กำลังส่งข้อมูลเข้าสู่สถานี Maieverything...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              {isVideo && selectedFile ? (
                <button
                  type="button"
                  onClick={() => onSendToVideoStudio(selectedFile)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>แปลงไฟล์ในสตูดิโอก่อน</span>
                </button>
              ) : (
                <span className="text-xs text-slate-500">
                  สร้างลิงก์ถาวรพร้อมสตรีมมิงทันที
                </span>
              )}

              <button
                type="button"
                disabled={!selectedFile}
                onClick={() => void handleConvertToLink()}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="h-4 w-4" />
                <span>แปลงเป็นลิงก์ทันที</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Right: Preview Stage & Generated Link Output */}
      <div className="lg:col-span-6 bg-[#0B101B] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="text-lg font-semibold text-slate-100">
              ตัวอย่างสื่อและลิงก์ที่ได้
            </h3>
            {createdItem && (
              <span className="text-xs font-medium text-emerald-400 font-mono">
                พร้อมแชร์แล้ว
              </span>
            )}
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-800 bg-[#05070C] flex items-center justify-center">
            {previewUrl ? (
              isVideo ? (
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={title || 'ตัวอย่างรูปภาพ'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              )
            ) : (
              <div className="flex flex-col items-center justify-center px-6 text-center">
                <div className="mb-3 flex items-center gap-3 text-slate-600">
                  <ImageIcon className="h-6 w-6" />
                  <Film className="h-6 w-6" />
                </div>
                <p className="text-sm text-slate-400">
                  ยังไม่มีไฟล์ที่เลือก ตัวอย่างรูปภาพหรือวิดีโอจะแสดงในหน้าจอนี้
                </p>
              </div>
            )}
          </div>
        </div>

        {createdItem ? (
          <div className="mt-5 space-y-3 pt-4 border-t border-slate-800/80">
            <div>
              <span className="block text-xs text-slate-400 mb-1">
                ลิงก์หน้าแสดงผล (แชร์ให้ผู้อื่นเปิดดูได้ทันที)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={buildFullUrl(createdItem.viewerPath)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3 py-2 text-xs font-mono text-cyan-300 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy('viewer', createdItem.viewerPath)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedField === 'viewer' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>คัดลอก</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenViewer(createdItem.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>เปิดดู</span>
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs text-slate-400 mb-1">
                ลิงก์ไฟล์สื่อโดยตรง (Direct Stream URL)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={buildFullUrl(createdItem.streamPath)}
                  className="w-full rounded-lg border border-slate-800 bg-[#070A12] px-3 py-2 text-xs font-mono text-slate-300 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy('stream', createdItem.streamPath)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedField === 'stream' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>คัดลอก</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>รองรับสตรีมวิดีโอแบบเลื่อนเวลา (HTTP Range)</span>
            </span>
            <span className="font-mono">Maieverything Relay</span>
          </div>
        )}
      </div>
    </div>
  );
};
