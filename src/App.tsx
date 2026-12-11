import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Film, Image as ImageIcon, Link2, Users } from 'lucide-react';
import { MediaLinkUploader } from './components/MediaLinkUploader';
import { MediaVaultGallery } from './components/MediaVaultGallery';
import { MediaViewerPage } from './components/MediaViewerPage';
import { VideoConverterStudio } from './components/VideoConverterStudio';
import type { MediaItem, MediaListResponse, PlatformStats } from './types';
import { getOrCreateVisitorId } from './utils/mediaClient';

const HERO_RELAY_IMG = '/src/assets/images/hero_orbital_relay_1796984231377.jpg';

type WorkspaceMode = 'link-uploader' | 'video-studio';

function parseViewerIdFromPath(pathname: string): string | null {
  const match = /^\/v\/([A-Za-z0-9_-]{6,16})\/?$/.exec(pathname);
  return match ? match[1] : null;
}

const INITIAL_STATS: PlatformStats = {
  totalUsers: 0,
  totalConversions: 0,
  imageConversions: 0,
  videoConversions: 0,
  videoTranscodes: 0,
  totalViews: 0,
  updatedAt: '',
};

export default function App() {
  const workspaceRef = useRef<HTMLElement | null>(null);

  const [viewerMediaId, setViewerMediaId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseViewerIdFromPath(window.location.pathname) : null,
  );
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('link-uploader');
  const [studioIncomingFile, setStudioIncomingFile] = useState<File | null>(null);
  const [stats, setStats] = useState<PlatformStats>(INITIAL_STATS);
  const [recentItems, setRecentItems] = useState<MediaItem[]>([]);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      setViewerMediaId(parseViewerIdFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const visitorId = getOrCreateVisitorId();
      await fetch('/api/stats/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId }),
      });

      const res = await fetch('/api/media?limit=18');
      if (!res.ok) return;
      const data = (await res.json()) as MediaListResponse;
      setRecentItems(data.items);
      setStats(data.stats);
    } catch {
      // Keep UI resilient if background stats fetch fails
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const navigateToViewer = useCallback((id: string) => {
    const nextPath = `/v/${id}`;
    window.history.pushState({}, '', nextPath);
    setViewerMediaId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateHome = useCallback(() => {
    window.history.pushState({}, '', '/');
    setViewerMediaId(null);
    void refreshData();
  }, [refreshData]);

  const handleMediaCreated = useCallback((item: MediaItem, nextStats: PlatformStats) => {
    setStats(nextStats);
    setRecentItems((prev) => [item, ...prev.filter((existing) => existing.id !== item.id)]);
  }, []);

  const scrollToWorkspace = (mode: WorkspaceMode) => {
    if (viewerMediaId) {
      navigateHome();
    }
    setWorkspaceMode(mode);
    window.setTimeout(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleSendToVideoStudio = (file: File) => {
    setStudioIncomingFile(file);
    setWorkspaceMode('video-studio');
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 starfield-subtle flex flex-col">
      {/* Top Bar: Strict 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#07090E]/90 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateHome();
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-cyan-300 transition-colors"
          >
            Maieverything
          </a>

          {/* Zone 2: 4 clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#workspace"
              onClick={(e) => {
                e.preventDefault();
                scrollToWorkspace('link-uploader');
              }}
              className="hover:text-cyan-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              แปลงเป็นลิงก์
            </a>
            <a
              href="#converter"
              onClick={(e) => {
                e.preventDefault();
                scrollToWorkspace('video-studio');
              }}
              className="hover:text-cyan-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              แปลงวิดีโอ
            </a>
            <a
              href="#stats"
              onClick={(e) => {
                if (viewerMediaId) {
                  e.preventDefault();
                  navigateHome();
                }
              }}
              className="hover:text-cyan-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              สถิติการใช้งาน
            </a>
            <a
              href="#gallery"
              onClick={(e) => {
                if (viewerMediaId) {
                  e.preventDefault();
                  navigateHome();
                }
              }}
              className="hover:text-cyan-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              คลังลิงก์ล่าสุด
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => scrollToWorkspace('link-uploader')}
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              อัปโหลดสื่อ
            </button>
          </div>
        </div>
      </header>

      {viewerMediaId ? (
        <div className="flex-1">
          <MediaViewerPage
            mediaId={viewerMediaId}
            onBackHome={navigateHome}
            onStatsUpdated={setStats}
          />
        </div>
      ) : (
        <main className="flex-1 space-grid-bg">
          <div className="mx-auto max-w-7xl px-6 py-10 sm:py-14 space-y-14">
            {/* Hero Asymmetric Split + Full-Width 4-Column KPI Strip */}
            <section className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-xs font-mono tracking-wider text-cyan-400 uppercase">
                    Orbital Media Relay · Maieverything
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.15] [text-wrap:balance]">
                    แปลงรูปภาพและวิดีโอเป็นลิงก์ พร้อมดูได้ทันทีในห้วงอวกาศ
                  </h1>
                  <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                    ส่งรูปภาพหรือไฟล์วิดีโอขึ้นระบบเพื่อรับลิงก์สำหรับเปิดดูและแชร์ได้ทันที
                    มาพร้อมสตูดิโอแปลงวิดีโอ ปรับความละเอียด ตัดช่วงเวลา และตัวนับสถิติการใช้งานจริงแบบเรียลไทม์
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => scrollToWorkspace('link-uploader')}
                      className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Link2 className="h-4 w-4" />
                      <span>เริ่มแปลงไฟล์เป็นลิงก์</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToWorkspace('video-studio')}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0B101B] px-5 py-3 text-sm font-medium text-slate-200 hover:border-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Film className="h-4 w-4 text-cyan-400" />
                      <span>เปิดสตูดิโอแปลงวิดีโอ</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="relative h-full min-h-[260px] lg:min-h-[340px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0B101B]">
                    {heroImgFailed ? (
                      <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B101B] via-[#0F172A] to-[#05070C] p-8 text-center">
                        <span className="font-display text-2xl font-bold text-cyan-400">
                          Maieverything Relay
                        </span>
                        <p className="mt-2 text-xs text-slate-400 font-mono">
                          ORBITAL MEDIA CONVERSION &amp; STREAMING
                        </p>
                      </div>
                    ) : (
                      <img
                        src={HERO_RELAY_IMG}
                        alt="ดาวเทียมส่งสัญญาณสื่ออวกาศ Maieverything"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090E]/90 via-[#07090E]/20 to-transparent" />
                    <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-200">
                      <span>รองรับภาพ &amp; วิดีโอสูงสุด 100 MB</span>
                      <span className="text-cyan-300 tabular-nums">
                        ยอดเปิดดูลิงก์ทั้งหมด {stats.totalViews.toLocaleString('th-TH')} ครั้ง
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Column Full-Width Telemetry KPI Row */}
              <div
                id="stats"
                className="grid grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>จำนวนผู้ใช้งานทั้งหมด</span>
                    <Users className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 flex items-baseline">
                    <span className="text-3xl font-mono font-semibold tabular-nums text-slate-50">
                      {stats.totalUsers.toLocaleString('th-TH')}
                    </span>
                    <span className="ml-2 text-xs font-mono text-slate-400">คน</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>แปลงเป็นลิงก์ไปแล้วทั้งหมด</span>
                    <Link2 className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 flex items-baseline">
                    <span className="text-3xl font-mono font-semibold tabular-nums text-cyan-400">
                      {stats.totalConversions.toLocaleString('th-TH')}
                    </span>
                    <span className="ml-2 text-xs font-mono text-slate-400">ครั้ง</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>วิดีโอที่แปลงแล้ว</span>
                    <Film className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 flex items-baseline">
                    <span className="text-3xl font-mono font-semibold tabular-nums text-slate-50">
                      {stats.videoConversions.toLocaleString('th-TH')}
                    </span>
                    <span className="ml-2 text-xs font-mono text-slate-400">
                      ไฟล์ (แปลงฟอร์แมต {stats.videoTranscodes.toLocaleString('th-TH')})
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>รูปภาพที่แปลงแล้ว</span>
                    <ImageIcon className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 flex items-baseline">
                    <span className="text-3xl font-mono font-semibold tabular-nums text-slate-50">
                      {stats.imageConversions.toLocaleString('th-TH')}
                    </span>
                    <span className="ml-2 text-xs font-mono text-slate-400">ไฟล์</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive Workspace Console */}
            <section
              id="workspace"
              ref={workspaceRef}
              className="space-y-5 scroll-mt-20"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 pb-4">
                <div>
                  <h2 className="text-2xl font-semibold text-slate-100">
                    ศูนย์ปฏิบัติการแปลงไฟล์สื่อ Maieverything
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    เลือกระหว่างอัปโหลดรูปภาพ/วิดีโอเพื่อแปลงเป็นลิงก์ทันที หรือเข้าสู่สตูดิโอแปลงไฟล์วิดีโอ
                  </p>
                </div>

                <div
                  id="converter"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B101B] p-1"
                >
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('link-uploader')}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      workspaceMode === 'link-uploader'
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    อัปโหลดและแปลงเป็นลิงก์
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('video-studio')}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      workspaceMode === 'video-studio'
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    สตูดิโอแปลงวิดีโอ
                  </button>
                </div>
              </div>

              {workspaceMode === 'link-uploader' ? (
                <MediaLinkUploader
                  onMediaCreated={handleMediaCreated}
                  onOpenViewer={navigateToViewer}
                  onSendToVideoStudio={handleSendToVideoStudio}
                />
              ) : (
                <VideoConverterStudio
                  incomingFile={studioIncomingFile}
                  onMediaCreated={handleMediaCreated}
                  onOpenViewer={navigateToViewer}
                />
              )}
            </section>

            {/* Recent Shared Links Gallery */}
            <MediaVaultGallery
              items={recentItems}
              onOpenViewer={navigateToViewer}
            />
          </div>
        </main>
      )}

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-800/90 bg-[#07090E]">
        <div className="mx-auto max-w-7xl px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-slate-300">Maieverything</span>
            <span aria-hidden="true">·</span>
            <span>บริการแปลงรูปภาพและวิดีโอเป็นลิงก์โทนอวกาศ</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => scrollToWorkspace('link-uploader')}
              className="inline-flex items-center gap-1 hover:text-cyan-400 transition-colors cursor-pointer"
            >
              <span>อัปโหลดใหม่</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollToWorkspace('video-studio')}
              className="inline-flex items-center gap-1 hover:text-cyan-400 transition-colors cursor-pointer"
            >
              <span>แปลงวิดีโอ</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
