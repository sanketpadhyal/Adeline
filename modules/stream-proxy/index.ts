import { requireOptionalNativeModule } from 'expo-modules-core';

type StreamProxyNative = {
  registerStream(
    url: string,
    userAgent: string,
    contentLength: number,
    mimeType: string,
  ): string;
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
