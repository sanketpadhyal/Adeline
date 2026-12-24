const FALLBACK_COUNTRY = 'us';
let cachedCountryPromise: Promise<string> | null = null;

export function detectUserCountry(signal: AbortSignal): Promise<string> {
  if (cachedCountryPromise) return cachedCountryPromise;
  cachedCountryPromise = (async () => {
    try {
      const res = await fetch('https://get.geojs.io/v1/ip/country.json', { signal });
      if (!res.ok) return FALLBACK_COUNTRY;
      const data: { country?: unknown } = await res.json();
      if (typeof data.country === 'string' && /^[A-Za-z]{2}$/.test(data.country)) {
        return data.country.toLowerCase();
      }
    } catch {
      cachedCountryPromise = null;
    }
    return FALLBACK_COUNTRY;
  })();
  return cachedCountryPromise;
}
