export type MediaKind = 'image' | 'video';

export type ConversionMode = 'direct' | 'transcode' | 'snapshot';

export interface MediaItem {
  id: string;
  title: string;
  originalName: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  conversionMode: ConversionMode;
  views: number;
  createdAt: string;
  viewerPath: string;
  streamPath: string;
}

export interface PlatformStats {
  totalUsers: number;
  totalConversions: number;
  imageConversions: number;
  videoConversions: number;
  videoTranscodes: number;
  totalViews: number;
  updatedAt: string;
}

export interface MediaListResponse {
  items: MediaItem[];
  stats: PlatformStats;
}
