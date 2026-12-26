import { requireOptionalNativeModule } from 'expo-modules-core';

export type PoTokenResult = {
  playerToken: string;
  videoToken: string;
  visitorData: string;
  userAgent: string;
};

export type DownloadFileResult = {
  localUri: string;
  sizeBytes: number;
  mimeType: string;
};

export type DownloadFileOutcome = {
  file: DownloadFileResult | null;
  errorStatus?: number;
};

export type DownloadProgressEvent = {
  id: string;
  bytesWritten: number;
  totalBytes: number;
};

type StreamProxyNative = {
  registerStream(
    url: string,
    userAgent: string,
    contentLength: number,
    mimeType: string,
    cacheSongId?: string | null,
  ): string;
  completeStreamCache?(songId: string): Promise<DownloadFileResult | null>;
  getPoToken(videoId: string): Promise<PoTokenResult | null>;
  peekPoToken(videoId: string): PoTokenResult | null;
  downloadToFile?(
    id: string,
    url: string,
    userAgent: string,
    bucket: 'downloads' | 'cache',
    mimeType: string,
  ): Promise<(DownloadFileResult & { errorStatus?: number }) | { errorStatus: number } | null>;
  cancelDownload?(id: string): void;
  deleteLocalFile?(localUri: string): boolean;
  fileExists?(localUri: string): boolean;
  clearCacheBucket?(): boolean;
  showNotification?(title: string, body: string): boolean;
  addListener?(
    eventName: 'onDownloadProgress',
    listener: (event: DownloadProgressEvent) => void,
  ): { remove(): void };
};

const NativeProxy = requireOptionalNativeModule<StreamProxyNative>('StreamProxy');

export function getProxiedStreamUrl(
  url: string,
  userAgent: string,
  contentLength: number,
  mimeType: string,
  cacheSongId?: string | null,
): string {
  if (!NativeProxy) return url;
  return NativeProxy.registerStream(url, userAgent, contentLength, mimeType, cacheSongId ?? null);
}

export async function completeStreamCache(songId: string): Promise<DownloadFileResult | null> {
  if (!NativeProxy?.completeStreamCache) return null;
  try {
    return await NativeProxy.completeStreamCache(songId);
  } catch {
    return null;
  }
}

export async function getPoToken(videoId: string): Promise<PoTokenResult | null> {
  if (!NativeProxy) return null;
  try {
    return await NativeProxy.getPoToken(videoId);
  } catch {
    return null;
  }
}

export function peekPoToken(videoId: string): PoTokenResult | null {
  if (!NativeProxy) return null;
  try {
    return NativeProxy.peekPoToken(videoId);
  } catch {
    return null;
  }
}

export async function downloadAudioToFile(
  id: string,
  url: string,
  userAgent: string,
  bucket: 'downloads' | 'cache',
  mimeType: string,
): Promise<DownloadFileResult | null> {
  const outcome = await downloadAudioToFileWithStatus(id, url, userAgent, bucket, mimeType);
  return outcome.file;
}

export async function downloadAudioToFileWithStatus(
  id: string,
  url: string,
  userAgent: string,
  bucket: 'downloads' | 'cache',
  mimeType: string,
): Promise<DownloadFileOutcome> {
  if (!NativeProxy?.downloadToFile) return { file: null };
  try {
    const res = await NativeProxy.downloadToFile(id, url, userAgent, bucket, mimeType);
    if (!res) return { file: null };
    if ('localUri' in res && typeof res.localUri === 'string') {
      return {
        file: {
          localUri: res.localUri,
          sizeBytes: res.sizeBytes,
          mimeType: res.mimeType,
        },
      };
    }
    if (typeof res.errorStatus === 'number') {
      return { file: null, errorStatus: res.errorStatus };
    }
    return { file: null };
  } catch {
    return { file: null };
  }
}

export function cancelAudioDownload(id: string): void {
  NativeProxy?.cancelDownload?.(id);
}

export function deleteLocalAudioFile(localUri: string): boolean {
  try {
    return NativeProxy?.deleteLocalFile?.(localUri) ?? false;
  } catch {
    return false;
  }
}

export function localAudioFileExists(localUri: string): boolean {
  try {
    return NativeProxy?.fileExists?.(localUri) ?? false;
  } catch {
    return false;
  }
}

export function clearAudioCacheBucket(): boolean {
  try {
    return NativeProxy?.clearCacheBucket?.() ?? false;
  } catch {
    return false;
  }
}

export function showSystemNotification(title: string, body: string): void {
  try {
    NativeProxy?.showNotification?.(title, body);
  } catch {
    return;
  }
}

export function subscribeDownloadProgress(
  listener: (event: DownloadProgressEvent) => void,
): { remove(): void } {
  if (!NativeProxy?.addListener) return { remove: () => undefined };
  return NativeProxy.addListener('onDownloadProgress', listener);
}
