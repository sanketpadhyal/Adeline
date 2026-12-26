import { useSyncExternalStore } from 'react';
import {
  cancelApkUpdate,
  downloadApkUpdate,
  getInstalledAppVersion,
  installDownloadedApk,
  subscribeUpdateProgress,
} from '../../modules/stream-proxy';

export const GITHUB_LATEST_RELEASE_URL = 'https://api.github.com/repos/sanketpadhyal/Adeline/releases/latest';

export type UpdateRelease = {
  version: string;
  tagName: string;
  name: string;
  notes: string;
  apkUrl: string;
  apkName: string;
  apkSizeBytes: number;
  htmlUrl: string;
};

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'noRelease'
  | 'available'
  | 'downloading'
  | 'readyToInstall'
  | 'permissionRequired'
  | 'error';

export type UpdateState = {
  status: UpdateStatus;
  currentVersion: string;
  release: UpdateRelease | null;
  bytesWritten: number;
  totalBytes: number;
  progress: number;
  localApkUri: string | null;
  errorMessage: string | null;
};

type Listener = () => void;

const listeners = new Set<Listener>();
let progressSub: { remove(): void } | null = null;
let inFlightCheck: Promise<void> | null = null;
let autoChecked = false;
let downloadRunId = 0;

let state: UpdateState = {
  status: 'idle',
  currentVersion: getInstalledAppVersion().versionName,
  release: null,
  bytesWritten: 0,
  totalBytes: 0,
  progress: 0,
  localApkUri: null,
  errorMessage: null,
};

function emit(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function normalizeVersion(raw: string): number[] {
  const clean = raw.trim().replace(/^v/i, '').split('-')[0] ?? '0';
  return clean.split('.').map(part => {
    const n = Number.parseInt(part.replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  });
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = normalizeVersion(latest);
  const b = normalizeVersion(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

function ensureProgressListener() {
  if (progressSub) return;
  progressSub = subscribeUpdateProgress(event => {
    const safeWritten = Number.isFinite(event.bytesWritten) && event.bytesWritten >= 0 ? event.bytesWritten : 0;
    const fallbackTotal = state.release?.apkSizeBytes ?? 0;
    const safeTotal = Number.isFinite(event.totalBytes) && event.totalBytes > 0 ? event.totalBytes : fallbackTotal;
    const progress = safeTotal > 0 ? Math.min(1, safeWritten / safeTotal) : 0;
    emit({
      bytesWritten: safeWritten,
      totalBytes: safeTotal,
      progress,
    });
  });
}

type GithubAsset = {
  name?: string;
  size?: number;
  browser_download_url?: string;
};

type GithubRelease = {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  assets?: GithubAsset[];
};

function pickApkAsset(assets: GithubAsset[] = []): GithubAsset | null {
  const apks = assets.filter(
    asset =>
      typeof asset.browser_download_url === 'string' &&
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk'),
  );
  if (apks.length === 0) return null;
  const preferred = apks.find(asset => /release|universal|adeline/i.test(asset.name ?? ''));
  return preferred ?? apks[0];
}

export async function checkForAppUpdate(options?: { force?: boolean; silent?: boolean }): Promise<void> {
  if (state.status === 'downloading') return;
  if (!options?.force && autoChecked && options?.silent) return;
  if (inFlightCheck) return inFlightCheck;

  autoChecked = true;
  const currentVersion = getInstalledAppVersion().versionName;
  if (!options?.silent) {
    emit({
      status: 'checking',
      currentVersion,
      errorMessage: null,
    });
  } else {
    emit({ currentVersion });
  }

  inFlightCheck = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const requestUrl = options?.force
        ? `${GITHUB_LATEST_RELEASE_URL}?t=${Date.now()}`
        : GITHUB_LATEST_RELEASE_URL;
      const response = await fetch(requestUrl, {
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'Cache-Control': 'no-cache',
        },
      });
      if (response.status === 404) {
        emit({ status: 'noRelease', release: null, localApkUri: null, errorMessage: null, totalBytes: 0, bytesWritten: 0, progress: 0 });
        return;
      }
      if (!response.ok) {
        if (!options?.silent) {
          emit({ status: 'error', errorMessage: `GitHub returned HTTP ${response.status}.` });
        }
        return;
      }
      const data = (await response.json()) as GithubRelease;
      const tagName = (data.tag_name ?? '').trim();
      const cleanVersion = tagName.replace(/^v/i, '') || tagName;
      const asset = pickApkAsset(data.assets);
      if (!tagName || !asset?.browser_download_url) {
        if (!options?.silent) {
          emit({ status: 'noRelease', release: null, errorMessage: null });
        }
        return;
      }
      const release: UpdateRelease = {
        version: cleanVersion,
        tagName,
        name: (data.name ?? tagName).trim(),
        notes: (data.body ?? '').trim(),
        apkUrl: asset.browser_download_url,
        apkName: asset.name ?? 'app-release.apk',
        apkSizeBytes: Number(asset.size ?? 0),
        htmlUrl: data.html_url ?? 'https://github.com/sanketpadhyal/Adeline/releases',
      };
      if (isNewerVersion(release.version, currentVersion)) {
        emit({
          status: state.localApkUri && state.release?.version === release.version ? 'readyToInstall' : 'available',
          release,
          errorMessage: null,
          totalBytes: release.apkSizeBytes,
        });
      } else {
        emit({
          status: 'upToDate',
          release,
          errorMessage: null,
          localApkUri: null,
        });
      }
    } catch {
      if (!options?.silent) {
        emit({
          status: 'error',
          errorMessage: 'Unable to reach GitHub. Check your connection and try again.',
        });
      }
    } finally {
      clearTimeout(timer);
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

export async function startAppUpdateDownload(): Promise<void> {
  const release = state.release;
  if (!release || state.status === 'downloading') return;
  const runId = ++downloadRunId;
  ensureProgressListener();
  emit({
    status: 'downloading',
    bytesWritten: 0,
    totalBytes: release.apkSizeBytes,
    progress: 0,
    localApkUri: null,
    errorMessage: null,
  });

  const result = await downloadApkUpdate(release.apkUrl);
  if (runId !== downloadRunId) return;
  if (!result?.localUri) {
    emit({
      status: 'error',
      errorMessage: 'Update download failed or was canceled.',
    });
    return;
  }

  emit({
    status: 'readyToInstall',
    localApkUri: result.localUri,
    bytesWritten: result.sizeBytes,
    totalBytes: result.sizeBytes,
    progress: 1,
    errorMessage: null,
  });
  triggerInstallDownloadedApk();
}

export function cancelAppUpdateDownload(): void {
  downloadRunId += 1;
  cancelApkUpdate();
  if (state.release) {
    emit({
      status: 'available',
      bytesWritten: 0,
      progress: 0,
      errorMessage: null,
    });
  } else {
    emit({ status: 'idle', bytesWritten: 0, progress: 0 });
  }
}

export function triggerInstallDownloadedApk(): void {
  if (!state.localApkUri) return;
  const result = installDownloadedApk(state.localApkUri);
  if (result === 'permission_required') {
    emit({ status: 'permissionRequired' });
  } else if (result === 'launched') {
    emit({ status: 'readyToInstall' });
  } else {
    emit({
      status: 'error',
      localApkUri: null,
      errorMessage: 'Could not launch Android installer. Please try downloading again.',
    });
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): UpdateState {
  return state;
}

export function useAppUpdate(): UpdateState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
