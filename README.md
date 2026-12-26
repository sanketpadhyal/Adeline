<p align="center">
  <a href="https://github.com/sanketpadhyal/Adeline">
    <img src="docs/adeline-logo-rounded.png" alt="Adeline logo" width="150" />
  </a>
</p>

<h1 align="center">the adeline</h1>

<p align="center">
  A fast, free, offline-first music streaming app for Android with background playback, real offline downloads, smart chunk-tee audio caching, synced lyrics, and local-first cloud sync.
</p>

<p align="center">
  <a href="../../releases/latest"><strong>Download Android APK (v1.0.0)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#terms-and-conditions">Terms &amp; Conditions</a>
  &nbsp;&middot;&nbsp;
  <a href="../../releases">All Releases</a>
  &nbsp;&middot;&nbsp;
  <a href="../../issues">Report a Problem</a>
</p>

<p align="center">
  <a href="../../releases/latest">
    <img src="https://img.shields.io/badge/Adeline-v1.0.0-111111?style=for-the-badge" alt="Adeline v1.0.0" />
  </a>
  <a href="../../releases/latest">
    <img src="https://img.shields.io/badge/APK-~77_MB_(Universal)-B8F22E?style=for-the-badge&labelColor=111111" alt="APK size ~77 MB" />
  </a>
  <img src="https://img.shields.io/badge/Refresh_Rate-120_FPS-22C55E?style=for-the-badge" alt="120 FPS" />
  <img src="https://img.shields.io/badge/Platform-Android-F59E0B?style=for-the-badge" alt="Android platform" />
</p>

> [!IMPORTANT]
> Adeline ships as a **universal Android APK** (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`) compatible with Android phones, tablets, and emulators. Guest mode stays **100% on-device** with zero cloud reads or writes. Google Sign-In enables optional two-way **Firebase Firestore** sync for your likes, listening history, and exact play-time stats.

---

## App Preview

| Welcome | Home | Search |
| :---: | :---: | :---: |
| <img src="docs/screenshots/welcome.webp" alt="Adeline Welcome screen" width="220" /> | <img src="docs/screenshots/home.webp" alt="Adeline Home dashboard" width="220" /> | <img src="docs/screenshots/search.webp" alt="Adeline Search screen" width="220" /> |

| Now Playing | Cached Songs | Downloads |
| :---: | :---: | :---: |
| <img src="docs/screenshots/player.webp" alt="Adeline Now Playing screen" width="220" /> | <img src="docs/screenshots/cached.webp" alt="Adeline Cached songs screen" width="220" /> | <img src="docs/screenshots/downloads.webp" alt="Adeline Downloads screen" width="220" /> |

---

## How Adeline Works

<p align="center">
  <img src="docs/adeline-architecture.jpg" alt="How Adeline Works - Architecture and Data Flow Diagram" width="100%" />
</p>

Adeline acts as its own music client, localhost HTTP range proxy, cache manager, and offline database directly on your phone — with zero custom paid media servers required.

1. **Discovery & Queue (`src/youtube/*`)**
   - Queries **YouTube Music InnerTube** (`WEB_REMIX`) directly from the device with in-flight request deduplication, TTL LRU caching, timeouts, and a 60s circuit breaker on `403`/`429`.
   - Search includes a fast **iTunes Search API** fallback so results stay responsive.
   - Tapping any song from **Search**, **Home**, or **Continue listening** fetches its real YouTube Music **Up Next radio queue** instead of trapping you in a search result list.
   - Pulls both time-coded synced lyrics (LRC) and plain lyrics.

2. **Instant Streaming & Localhost Proxy (`streamResolver.ts` + `StreamProxyModule.kt`)**
   - Rotates across Innertube playback clients (`IOS_PRODUCER` first, then `VISIONOS_0_1`, `ANDROID`, `IOS`) with health tracking and automatic failover.
   - `IOS_PRODUCER` streams go **directly** into `expo-audio` / **ExoPlayer** with background playback and lock-screen controls.
   - Proxied streams route through a native localhost HTTP `Range` proxy (`127.0.0.1`) that verifies the initial `64 KB` chunk **before** sending HTTP `206` headers (preventing truncated stalls), followed by `512 KB` chunks, bounded prefetching, and transient retries.
   - Includes a native WebView-backed Proof-of-Origin token minter (`PoTokenMinter.kt`).

3. **Smart Caching & Real Offline Downloads (`mediaManager.ts`)**
   - Resolves playback in **Downloads → Cached → Online** priority order for zero-data offline replay.
   - **Chunk-Tee Auto Cache**: Records played byte ranges into a `.part` file while streaming. Once you listen past **1/3 of the song** (avoiding wasted data on quick skips), missing ranges finish filling and atomically move into **Cached songs**.
   - **Serialized Offline Downloads**: Queued on `Dispatchers.IO` behind a single-permit `Mutex` using `512 KB` `Range` chunks, retries, real-time Material 3 wavy progress, drag-down cancel/delete confirmations, and automatic background-cache yielding so downloads never stall the next song.

4. **Local-First Sync Engine (`src/config/*`)**
   - Likes, liked albums, listening history, offline metadata, and an exact **1-second** unified foreground + background play timer always write to local storage first.
   - **Guest mode**: Strictly isolated to `'guest'` local storage with zero cloud traffic.
   - **Google Sign-In**: Two-way merge sync with **Firebase Firestore** automatically every ~2.5 hours (only when changes are pending) or on demand via the header Cloud sync panel.

5. **120 FPS Native UI**
   - `MainActivity.kt` requests the display's highest supported refresh rate (`90/120/144Hz`) at native resolution.
   - Native Material 3 wavy progress bar & off-thread artwork color palette extraction (`modules/m3-wavy-progress`).
   - Scroll handlers run natively on the UI thread (`useNativeDriver: true`), live Android `dimezisBlurView` passes are replaced by feathered gradients to eliminate frame drops, and download progress subscriptions are isolated to leaf components.

---

## Feature Overview

| Feature | Details |
| --- | --- |
| **Streaming & Queue** | YouTube Music InnerTube with `IOS_PRODUCER` direct streaming, localhost `Range` failover proxy, and automatic **Up Next** radio queue |
| **Offline Downloads** | Real on-device `512 KB` range-chunk downloads with `Mutex`-serialized worker queue, live M3 wavy progress bar, and drag-down Cancel / Delete confirmation sheets |
| **Auto Audio Cache** | Zero-duplicate chunk-tee caching triggered after 1/3 track duration with offline playback and cache-clear controls |
| **Synced Lyrics** | Inline and fullscreen synced LRC lyrics with tap-to-seek and auto-scroll |
| **Library & History** | Dedicated **Recent**, **Liked**, **Cached**, and **Downloads** tabs with albums, playlists, and smooth spring heart animations |
| **Local-First Sync** | Instant local persistence, exact 1s foreground + background play-time counter, and optional 2-way Firestore sync (auto every ~2.5h + manual drag-down panel) |
| **Guest Privacy** | Guest storage strictly isolated on-device with zero Firestore reads/writes |
| **Display & Responsiveness** | Native 120Hz display mode selection, responsive `BottomNavbar` (`320dp`–tablets/foldables), and dynamic artwork-driven player palettes |
| **Tech Stack** | Expo `58` · React Native `0.88.2` · React `19.3` · TypeScript `6.0` · Kotlin · `expo-audio` · Firebase Auth & Firestore |

---

## Project Structure

```text
adeline/
├── App.tsx                       # Root app shell, auth gate, permission gate
├── modules/
│   ├── stream-proxy/             # Native localhost HTTP Range proxy, downloads, PoToken & notifications
│   ├── m3-wavy-progress/         # Native Material 3 wavy progress bar, loader & artwork palette extractor
│   └── account-picker/           # Native Android Google account picker
├── src/
│   ├── auth/                     # Google Sign-In & Guest onboarding
│   ├── bottom-navbar/            # Responsive sliding-pill BottomNavbar (320dp+)
│   ├── config/                   # Local-first storage, merge engine, Firestore sync & mediaManager
│   ├── dashboard/                # Home, Search, Recent, Liked, Cached, Downloads & AmbientBackground
│   ├── panel/                    # Universal drag-down sheets & CloudSyncPanel
│   ├── player/                   # PlayerSheet, modals, lyrics, queue & playback persistence
│   └── youtube/                  # InnerTube client, search, browse, queue, lyrics & streamResolver
├── firestore.rules               # Owner-scoped Firestore rules with clock-skew tolerance
└── docs/                         # Architecture diagram & live app screenshots
```

---

## Download & Install

1. Download the latest universal `app-release.apk` (`~77 MB`) from the [Releases page](../../releases).
2. Open the `.apk` on your Android device and allow installation if prompted.
3. Choose **Continue with Google** (for optional Firestore cloud sync) or **Continue as guest** (100% local).
4. Grant **Notifications** and **Background Play** permissions when prompted, then start streaming or downloading.

---

## Development

```bash
npm install
npx tsc --noEmit
npx expo start --dev-client
```

To build a universal Android release APK:

```bash
cd android
./gradlew assembleRelease -PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64
```

Output: `android/app/build/outputs/apk/release/app-release.apk`

---

## Terms and Conditions

By downloading, installing, or using **the adeline**, you agree to the following terms:

1. **Personal, Non-Commercial Use:** Adeline is provided free of charge for personal music listening and library management only. You may not redistribute, sell, or monetize third-party audio streams accessed through the app.
2. **Third-Party Content & Services:** Audio streams, album artwork, metadata, lyrics, and search results are retrieved directly from third-party services (such as YouTube Music and iTunes Search) on your device. Adeline does not host, own, or store copyrighted music on any central server. You are responsible for complying with the terms of those services and applicable local laws.
3. **Offline Downloads & Caching:** Downloads and cached tracks are stored locally in the app's private storage on your device for convenient offline playback. Deleting the app or clearing app storage permanently removes those files.
4. **Account & Availability:** Google Sign-In and Firebase cloud sync are optional. Features that rely on third-party APIs may change, become temporarily rate-limited, or stop working without notice.
5. **No Warranty:** Adeline is provided **"as is"** without warranties of any kind. To the maximum extent permitted by law, the developer is not liable for any damages, data loss, or service interruptions resulting from your use of the app.
6. **Updates to Terms:** These terms may be updated periodically on this page. Continued use of the app after changes means you accept the updated terms.

## Privacy Policy

- **Guest Mode (100% Local):** When you choose **Continue as guest**, all listening history, likes, cached tracks, downloads, and listening-time stats stay strictly inside your device's local storage. Adeline makes **zero** cloud database reads or writes in guest mode.
- **Google Sign-In & Cloud Sync:** If you sign in with Google, Firebase Authentication provides your account UID, display name, and profile photo URL solely to identify your private cloud document in **Firebase Firestore** and sync your library (liked songs, liked albums, recent history, and listening duration). Your data is protected by owner-only Firestore security rules — no other user can read or write it.
- **No Ad Tracking or Data Selling:** Adeline does not run third-party advertising SDKs, sell personal information, or track you across other apps.
- **Data Deletion:** You can clear cached songs or delete downloaded tracks at any time inside the app. Uninstalling the app removes all local data. To request deletion of your synced Firestore account document, contact **sanketpadhyal3@gmail.com**.

## Cookie Use

Adeline is a native Android application and does **not** use traditional browser advertising cookies. Small local storage entries (such as AsyncStorage) and an internal WebView session may be used strictly for essential app functionality, including keeping your sign-in session active, saving local preferences/library state, and generating playback verification tokens.

---

## License & Open Source Terms

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Developer

- **Developer:** Sanket Padhyal
- **Website:** https://www.sanketpadhyal.site
- **Support:** sanketpadhyal3@gmail.com

## Disclaimer

> [!WARNING]
> **the adeline** is an independent, non-commercial, open-source project built strictly for educational and personal use.

- **No Hosted Media:** Adeline does **not** host, upload, store, or distribute any copyrighted audio or video files on any server. Firebase Firestore is used solely for optional user library sync (likes, listening history, and play-time statistics).
- **Third-Party Ownership:** All audio streams, lyrics, artwork, metadata, brand names, and trademarks belong to their respective copyright holders and remain subject to the terms of service of their source platforms.
- **No Affiliation:** Adeline is not affiliated with, endorsed by, or sponsored by YouTube, Google, Apple, or Spotify.
- **User Responsibility:** Cached and downloaded tracks are stored solely inside the app's private device storage and are not intended for redistribution. Users are solely responsible for ensuring their use complies with applicable local laws and third-party terms of service.
- **No Ads or Monetization:** Adeline contains no ads, paid tiers, or monetization of any kind.
- **Rights Holders / Takedown Requests:** If you are a copyright owner or authorized representative and have concerns regarding this repository, please contact **sanketpadhyal3@gmail.com** and it will be addressed promptly.
