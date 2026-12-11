import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MediaItem, PlatformStats } from '../types';
import {
  buildFullUrl,
  copyTextToClipboard,
  formatBytes,
  formatDuration,
  uploadMediaFile,
} from '../utils/mediaClient';

interface VideoConverterStudioProps {
  incomingFile: File | null;
  onMediaCreated: (item: MediaItem, stats: PlatformStats) => void;
  onOpenViewer: (id: string) => void;
}

type ResolutionPreset = 'original' | '1080' | '720' | '480' | '360';
type FormatPreset = 'video/webm;codecs=vp9,opus' | 'video/webm;codecs=vp8,opus' | 'video/mp4';

interface CodecOption {
  id: FormatPreset;
  label: string;
  extension: string;
  supported: boolean;
}

export const VideoConverterStudio: React.FC<VideoConverterStudioProps> = ({
  incomingFile,
  onMediaCreated,
  onOpenViewer,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceMeta, setSourceMeta] = useState<{
    width: number;
    height: number;
    duration: number;
  }>({ width: 0, height: 0, duration: 0 });

  const [resolution, setResolution] = useState<ResolutionPreset>('720');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [muteAudio, setMuteAudio] = useState<boolean>(false);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(0);
  const [outputTitle, setOutputTitle] = useState<string>('');

  const codecOptions = useMemo<CodecOption[]>(() => {
    const canRecord = typeof MediaRecorder !== 'undefined';
    const check = (mime: string) =>
      canRecord && typeof MediaRecorder.isTypeSupported === 'function'
        ? MediaRecorder.isTypeSupported(mime)
        : false;
    return [
      {
        id: 'video/webm;codecs=vp9,opus',
        label: 'WebM (VP9 ความคมชัดสูง)',
        extension: 'webm',
        supported: check('video/webm;codecs=vp9,opus') || check('video/webm'),
      },
      {
        id: 'video/webm;codecs=vp8,opus',
        label: 'WebM (VP8 มาตรฐาน)',
        extension: 'webm',
        supported: check('video/webm;codecs=vp8,opus') || check('video/webm'),
      },
      {
        id: 'video/mp4',
        label: 'MP4 (H.264)',
        extension: 'mp4',
        supported: check('video/mp4') || check('video/mp4;codecs=avc1'),
      },
    ];
  }, []);

  const [selectedCodec, setSelectedCodec] = useState<FormatPreset>(() => {
    return codecOptions.find((c) => c.supported)?.id ?? 'video/webm;codecs=vp9,opus';
  });

  const [isConverting, setIsConverting] = useState(false);
  const [convertProgress, setConvertProgress] = useState(0);
  const [statusPhase, setStatusPhase] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [convertedResult, setConvertedResult] = useState<{
    blobUrl: string;
    sizeBytes: number;
    width: number;
    height: number;
    durationSec: number;
    extension: string;
    item: MediaItem;
  } | null>(null);

  const [snapshotItem, setSnapshotItem] = useState<MediaItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (incomingFile && incomingFile.type.startsWith('video/')) {
      loadVideoFile(incomingFile);
    }
  }, [incomingFile]);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (convertedResult?.blobUrl) URL.revokeObjectURL(convertedResult.blobUrl);
    };
  }, [sourceUrl, convertedResult]);

  const loadVideoFile = (file: File) => {
    setErrorMsg(null);
    setSnapshotItem(null);
    setConvertedResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
    setSourceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setSourceFile(file);
    setOutputTitle(`${file.name.replace(/\.[^/.]+$/, '') || 'video'}_converted`);
  };

  const handleVideoLoadedMetadata = () => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
    setSourceMeta({
      width: vid.videoWidth || 1280,
      height: vid.videoHeight || 720,
      duration: dur,
    });
    setTrimStart(0);
    setTrimEnd(dur);
  };

  const computeTargetDimensions = () => {
    const origW = sourceMeta.width || 1280;
    const origH = sourceMeta.height || 720;
    if (resolution === 'original') {
      return { width: origW, height: origH };
    }
    const targetH = Number(resolution);
    const scale = targetH / origH;
    const width = Math.max(2, Math.round((origW * scale) / 2) * 2);
    const height = Math.max(2, Math.round(targetH / 2) * 2);
    return { width, height };
  };

  const handleCopy = async (id: string, pathVal: string) => {
    const ok = await copyTextToClipboard(buildFullUrl(pathVal));
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleCaptureSnapshot = async () => {
    const vid = previewVideoRef.current;
    if (!vid || !sourceFile || isConverting) return;
    setErrorMsg(null);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = vid.videoWidth || 1280;
      canvas.height = vid.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('ไม่สามารถเข้าถึง Canvas ได้');
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!blob) throw new Error('ไม่สามารถสกัดภาพจากเฟรมนี้ได้');

      const baseName = sourceFile.name.replace(/\.[^/.]+$/, '') || 'frame';
      const result = await uploadMediaFile({
        file: blob,
        filename: `${baseName}_frame.png`,
        title: `${outputTitle || baseName} (ภาพสกัดจากวิดีโอ)`,
        conversionMode: 'snapshot',
        width: canvas.width,
        height: canvas.height,
      });

      setSnapshotItem(result.item);
      onMediaCreated(result.item, result.stats);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'สกัดภาพเฟรมไม่สำเร็จ');
    }
  };

  const handleConvertAndGenerateLink = async () => {
    if (!sourceFile || !sourceUrl || isConverting) return;
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('เบราว์เซอร์นี้ไม่รองรับการแปลงวิดีโอผ่าน MediaRecorder');
      return;
    }

    const startSec = Math.max(0, Math.min(trimStart, sourceMeta.duration));
    const endSec = Math.max(startSec + 0.2, Math.min(trimEnd || sourceMeta.duration, sourceMeta.duration));
    if (endSec - startSec < 0.2) {
      setErrorMsg('ช่วงเวลาวิดีโอที่เลือกสั้นเกินไป (อย่างน้อย 0.2 วินาที)');
      return;
    }

    setIsConverting(true);
    setConvertProgress(0);
    setErrorMsg(null);
    setStatusPhase('กำลังเตรียมเอนจินประมวลผลวิดีโอ...');

    const hiddenVideo = document.createElement('video');
    hiddenVideo.src = sourceUrl;
    hiddenVideo.playsInline = true;
    hiddenVideo.crossOrigin = 'anonymous';
    hiddenVideo.muted = muteAudio;

    let audioCtx: AudioContext | null = null;
    let rafId = 0;

    try {
      await new Promise<void>((resolve, reject) => {
        hiddenVideo.onloadedmetadata = () => resolve();
        hiddenVideo.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์วิดีโอต้นฉบับได้'));
      });

      const { width, height } = computeTargetDimensions();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('ไม่สามารถสร้าง Canvas สำหรับแปลงวิดีโอได้');

      const canvasStream = canvas.captureStream(30);
      const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      if (!muteAudio) {
        try {
          const AudioContextCtor =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioContextCtor) {
            audioCtx = new AudioContextCtor();
            const sourceNode = audioCtx.createMediaElementSource(hiddenVideo);
            const destNode = audioCtx.createMediaStreamDestination();
            sourceNode.connect(destNode);
            destNode.stream.getAudioTracks().forEach((t) => combinedTracks.push(t));
          }
        } catch {
          // Proceed video-only if audio stream capture is unavailable
        }
      }

      const finalStream = new MediaStream(combinedTracks);
      const chosenOption =
        codecOptions.find((c) => c.id === selectedCodec && c.supported) ||
        codecOptions.find((c) => c.supported);

      const mimeToUse =
        chosenOption && MediaRecorder.isTypeSupported(chosenOption.id)
          ? chosenOption.id
          : MediaRecorder.isTypeSupported('video/webm')
            ? 'video/webm'
            : '';

      const recorder = mimeToUse
        ? new MediaRecorder(finalStream, {
            mimeType: mimeToUse,
            videoBitsPerSecond: width >= 1920 ? 5_000_000 : width >= 1280 ? 2_800_000 : 1_500_000,
          })
        : new MediaRecorder(finalStream);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const recordingDone = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => {
          const finalMime = recorder.mimeType || mimeToUse || 'video/webm';
          resolve(new Blob(chunks, { type: finalMime.split(';')[0] }));
        };
        recorder.onerror = () => reject(new Error('เกิดข้อผิดพลาดระหว่างเข้ารหัสวิดีโอ'));
      });

      hiddenVideo.currentTime = startSec;
      await new Promise<void>((resolve) => {
        hiddenVideo.onseeked = () => resolve();
      });

      hiddenVideo.playbackRate = playbackRate;
      setStatusPhase('กำลังเรนเดอร์และเข้ารหัสเฟรมวิดีโอ...');
      recorder.start(250);
      await hiddenVideo.play();

      const clipSpan = endSec - startSec;
      await new Promise<void>((resolve) => {
        const renderLoop = () => {
          if (hiddenVideo.paused || hiddenVideo.ended || hiddenVideo.currentTime >= endSec) {
            ctx.drawImage(hiddenVideo, 0, 0, width, height);
            setConvertProgress(85);
            if (recorder.state === 'recording') {
              recorder.stop();
            }
            hiddenVideo.pause();
            resolve();
            return;
          }
          ctx.drawImage(hiddenVideo, 0, 0, width, height);
          const elapsed = Math.max(0, hiddenVideo.currentTime - startSec);
          const pct = Math.min(84, Math.round((elapsed / clipSpan) * 84));
          setConvertProgress(pct);
          rafId = requestAnimationFrame(renderLoop);
        };
        rafId = requestAnimationFrame(renderLoop);
      });

      const outputBlob = await recordingDone;
      const ext = outputBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const safeName = `${(outputTitle || 'video').replace(/[^a-zA-Z0-9ก-๙_-]/g, '_')}.${ext}`;
      const convertedDuration = Math.round(((endSec - startSec) / playbackRate) * 100) / 100;

      setStatusPhase('กำลังอัปโหลดวิดีโอที่แปลงแล้วเพื่อสร้างลิงก์...');
      const uploadRes = await uploadMediaFile(
        {
          file: outputBlob,
          filename: safeName,
          title: outputTitle.trim() || safeName,
          conversionMode: 'transcode',
          width,
          height,
          durationSec: convertedDuration,
        },
        (uploadPct) => {
          setConvertProgress(85 + Math.round(uploadPct * 0.15));
        },
      );

      const blobUrl = URL.createObjectURL(outputBlob);
      setConvertedResult((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return {
          blobUrl,
          sizeBytes: outputBlob.size,
          width,
          height,
          durationSec: convertedDuration,
          extension: ext,
          item: uploadRes.item,
        };
      });

      onMediaCreated(uploadRes.item, uploadRes.stats);
      setStatusPhase('แปลงวิดีโอและสร้างลิงก์สำเร็จ');
      setConvertProgress(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถแปลงวิดีโอได้');
    } finally {
      cancelAnimationFrame(rafId);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
      setIsConverting(false);
    }
  };

  const targetDims = computeTargetDimensions();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Control & Parameter Column */}
      <div className="lg:col-span-5 bg-[#0B101B] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-slate-100">
              ตั้งค่าการแปลงวิดีโอ
            </h3>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 text-cyan-400" />
              <span>{sourceFile ? 'เปลี่ยนวิดีโอ' : 'เลือกไฟล์วิดีโอ'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/ogg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) loadVideoFile(file);
              }}
            />
          </div>

          <div>
            <label htmlFor="studio-title" className="block text-xs font-medium text-slate-300 mb-1.5">
              ชื่อวิดีโอปลายทาง
            </label>
            <input
              id="studio-title"
              type="text"
              maxLength={100}
              value={outputTitle}
              onChange={(e) => setOutputTitle(e.target.value)}
              placeholder="เช่น mission_orbit_clip"
              className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="codec-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                ฟอร์แมตไฟล์
              </label>
              <select
                id="codec-select"
                value={selectedCodec}
                onChange={(e) => setSelectedCodec(e.target.value as FormatPreset)}
                className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                {codecOptions.map((opt) => (
                  <option key={opt.id} value={opt.id} disabled={!opt.supported}>
                    {opt.label} {opt.supported ? '' : '(เบราว์เซอร์ไม่รองรับ)'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                ความละเอียด (Resolution)
              </label>
              <select
                id="res-select"
                value={resolution}
                onChange={(e) => setResolution(e.target.value as ResolutionPreset)}
                className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="original">เท่าต้นฉบับ</option>
                <option value="1080">1080p (Full HD)</option>
                <option value="720">720p (HD แนะนำ)</option>
                <option value="480">480p (ประหยัดพื้นที่)</option>
                <option value="360">360p (ไฟล์เล็กพิเศษ)</option>
              </select>
            </div>
          </div>

          {/* Trim Range */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">ตัดช่วงเวลา (Trim)</span>
              <span className="font-mono tabular-nums text-cyan-400">
                {formatDuration(trimStart)} – {formatDuration(trimEnd)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="trim-start" className="block text-[11px] text-slate-400 mb-1">
                  เริ่มต้น (วินาที)
                </label>
                <input
                  id="trim-start"
                  type="range"
                  min={0}
                  max={Math.max(0, sourceMeta.duration - 0.5)}
                  step={0.1}
                  disabled={!sourceFile}
                  value={trimStart}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setTrimStart(val);
                    if (val >= trimEnd) setTrimEnd(Math.min(sourceMeta.duration, val + 0.5));
                  }}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <label htmlFor="trim-end" className="block text-[11px] text-slate-400 mb-1">
                  สิ้นสุด (วินาที)
                </label>
                <input
                  id="trim-end"
                  type="range"
                  min={Math.min(sourceMeta.duration, trimStart + 0.2)}
                  max={Math.max(0.2, sourceMeta.duration)}
                  step={0.1}
                  disabled={!sourceFile}
                  value={trimEnd}
                  onChange={(e) => setTrimEnd(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Speed & Audio */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">ความเร็ววิดีโอ</span>
              <div className="inline-flex items-center gap-1 rounded-lg bg-[#070A12] border border-slate-800 p-1">
                {[0.5, 1, 1.5, 2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackRate(spd)}
                    className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      playbackRate === spd
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">เสียงประกอบ</span>
              <button
                type="button"
                onClick={() => setMuteAudio((m) => !m)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  muteAudio
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-slate-700 bg-[#070A12] text-slate-200 hover:border-slate-500'
                }`}
              >
                {muteAudio ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{muteAudio ? 'ปิดเสียง' : 'คงเสียงเดิม'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Bottom Execution Bar */}
        <div className="mt-6 pt-4 border-t border-slate-800/80 space-y-3">
          {isConverting && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-cyan-300">
                <span className="truncate">{statusPhase}</span>
                <span className="font-mono tabular-nums">{convertProgress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-cyan-400 transition-all duration-150"
                  style={{ width: `${convertProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={!sourceFile || isConverting}
              onClick={() => void handleCaptureSnapshot()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>สกัดเฟรมเป็นลิงก์รูป</span>
            </button>

            <button
              type="button"
              disabled={!sourceFile || isConverting}
              onClick={() => void handleConvertAndGenerateLink()}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isConverting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>กำลังแปลงวิดีโอ...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>แปลงวิดีโอและสร้างลิงก์</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Right Main Viewport / Canvas Stage */}
      <div className="lg:col-span-7 bg-[#0B101B] border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
              <h3 className="text-lg font-semibold text-slate-100">
                หน้าจอมอนิเตอร์สตูดิโอวิดีโอ
              </h3>
            </div>
            {sourceFile && (
              <div className="text-xs font-mono tabular-nums text-slate-400">
                ต้นฉบับ {sourceMeta.width}×{sourceMeta.height} · ปลายทาง {targetDims.width}×{targetDims.height}
              </div>
            )}
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-800 bg-[#05070C] flex items-center justify-center">
            {sourceUrl ? (
              <video
                ref={previewVideoRef}
                src={sourceUrl}
                controls
                playsInline
                onLoadedMetadata={handleVideoLoadedMetadata}
                className="h-full w-full object-contain"
              />
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center p-8 text-center group cursor-pointer"
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-800 bg-[#111827] text-cyan-400 group-hover:border-cyan-400 transition-colors">
                  <Film className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-slate-200">
                  คลิกเพื่อเลือกวิดีโอเข้าสู่สตูดิโอแปลงไฟล์
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  สามารถปรับความละเอียด ตัดช่วงเวลา เปลี่ยนความเร็ว และสร้างลิงก์แชร์ได้ในทันที
                </p>
              </button>
            )}
          </div>
        </div>

        {/* Result Outputs */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 space-y-3">
          {convertedResult ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-300">
                <span>
                  แปลงสำเร็จ: {convertedResult.width}×{convertedResult.height} ·{' '}
                  {formatDuration(convertedResult.durationSec)} ·{' '}
                  {formatBytes(convertedResult.sizeBytes)}
                  {sourceFile ? ` (จาก ${formatBytes(sourceFile.size)})` : ''}
                </span>
                <a
                  href={convertedResult.blobUrl}
                  download={`${outputTitle || 'maieverything_video'}.${convertedResult.extension}`}
                  className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>ดาวน์โหลดไฟล์</span>
                </a>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={buildFullUrl(convertedResult.item.viewerPath)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3 py-2 text-xs font-mono text-cyan-300 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy(convertedResult.item.id, convertedResult.item.viewerPath)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedId === convertedResult.item.id ? (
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
                  onClick={() => onOpenViewer(convertedResult.item.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>เปิดดู</span>
                </button>
              </div>
            </div>
          ) : snapshotItem ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={buildFullUrl(snapshotItem.viewerPath)}
                className="w-full rounded-lg border border-slate-700 bg-[#070A12] px-3 py-2 text-xs font-mono text-cyan-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopy(snapshotItem.id, snapshotItem.viewerPath)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === snapshotItem.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>คัดลอกลิงก์ภาพ</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenViewer(snapshotItem.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>เปิดดู</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>ผลลัพธ์การแปลงวิดีโอและลิงก์สำหรับแชร์จะแสดงที่นี่</span>
              {sourceFile && (
                <span className="font-mono tabular-nums">
                  ไฟล์ต้นฉบับ: {formatBytes(sourceFile.size)} · {formatDuration(sourceMeta.duration)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
