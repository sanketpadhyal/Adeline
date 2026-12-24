import { requireOptionalNativeModule } from 'expo-modules-core';

export type PoTokenResult = {
  poToken: string;
  visitorData: string;
  userAgent: string;
};

type StreamProxyNative = {
  registerStream(
    url: string,
    userAgent: string,
    contentLength: number,
    mimeType: string,
  ): string;
  getPoToken(videoId: string): Promise<PoTokenResult | null>;
};

const NativeProxy = requireOptionalNativeModule<StreamProxyNative>('StreamProxy');

export function getProxiedStreamUrl(
  url: string,
  userAgent: string,
  contentLength: number,
  mimeType: string,
): string {
  if (!NativeProxy) return url;
  return NativeProxy.registerStream(url, userAgent, contentLength, mimeType);
}

export async function getPoToken(videoId: string): Promise<PoTokenResult | null> {
  if (!NativeProxy) return null;
  try {
    return await NativeProxy.getPoToken(videoId);
  } catch {
    return null;
  }
}
