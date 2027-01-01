const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const base = path.join(root, 'node_modules', 'expo-audio');

const androidResDrawable = path.join(root, 'android', 'app', 'src', 'main', 'res', 'drawable');
if (fs.existsSync(androidResDrawable)) {
  const iconXml = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="100"
    android:viewportHeight="100">
    <path
        android:pathData="M17,50C28,20 39,20 50,50S72,80 83,50"
        android:strokeWidth="10"
        android:strokeColor="#FFFFFF"
        android:strokeLineCap="round"
        android:strokeLineJoin="round" />
</vector>
`;
  const iconDest = path.join(androidResDrawable, 'ic_notification_logo.xml');
  if (!fs.existsSync(iconDest) || fs.readFileSync(iconDest, 'utf8') !== iconXml) {
    fs.writeFileSync(iconDest, iconXml);
  }
}

if (!fs.existsSync(base)) {
  process.exit(0);
}

function patchFile(relPath, apply) {
  const fullPath = path.join(base, relPath);
  if (!fs.existsSync(fullPath)) {
    return;
  }
  const before = fs.readFileSync(fullPath, 'utf8');
  const after = apply(before);
  if (after !== before) {
    fs.writeFileSync(fullPath, after, 'utf8');
  }
}

function replaceOnce(src, target, replacement) {
  if (src.includes(replacement)) {
    return src;
  }
  if (!src.includes(target)) {
    throw new Error(`Target not found in expo-audio patch:\n${target}`);
  }
  return src.replace(target, replacement);
}

patchFile('expo-module.config.json', (src) => {
  const parsed = JSON.parse(src);
  if (parsed.android && parsed.android.publication) {
    delete parsed.android.publication;
    return `${JSON.stringify(parsed, null, 2)}\n`;
  }
  return src;
});

patchFile(
  'android/src/main/java/expo/modules/audio/AudioRecords.kt',
  (src) => {
    const metadataWithLike = `class Metadata(\n  @Field val title: String?,\n  @Field val artist: String?,\n  @Field val albumTitle: String?,\n  @Field val artworkUrl: URL?,\n  @Field val isLiked: Boolean? = null\n) : Record`;
    const metadataWithDuration = `class Metadata(\n  @Field val title: String?,\n  @Field val artist: String?,\n  @Field val albumTitle: String?,\n  @Field val artworkUrl: URL?,\n  @Field val isLiked: Boolean? = null,\n  @Field val durationMs: Double? = null\n) : Record`;
    let out = src.includes(metadataWithDuration)
      ? src
      : src.includes(metadataWithLike)
        ? src.replace(metadataWithLike, metadataWithDuration)
        : replaceOnce(
            src,
            `class Metadata(\n  @Field val title: String?,\n  @Field val artist: String?,\n  @Field val albumTitle: String?,\n  @Field val artworkUrl: URL?\n) : Record`,
            metadataWithDuration,
          );
    out = replaceOnce(
      out,
      `  @Field val showNextTrack: Boolean = false,\n  @Field val showPreviousTrack: Boolean = false,`,
      `  @Field val showNextTrack: Boolean = false,\n  @Field val showPreviousTrack: Boolean = false,\n  @Field val showLike: Boolean = false,`
    );
    return out;
  }
);

patchFile(
  'android/src/main/java/expo/modules/audio/LockScreenPlayable.kt',
  (src) =>
    replaceOnce(
      src,
      `  fun nextTrack() = Unit\n\n  fun previousTrack() = Unit`,
      `  fun nextTrack() = Unit\n\n  fun previousTrack() = Unit\n\n  fun toggleLike() = Unit`
    )
);

patchFile(
  'android/src/main/java/expo/modules/audio/AudioPlayer.kt',
  (src) => {
    let out = replaceOnce(
      src,
      `private const val PLAYBACK_STATUS_UPDATE = "playbackStatusUpdate"\nprivate const val AUDIO_SAMPLE_UPDATE = "audioSampleUpdate"`,
      `private const val PLAYBACK_STATUS_UPDATE = "playbackStatusUpdate"\nprivate const val AUDIO_SAMPLE_UPDATE = "audioSampleUpdate"\nprivate const val REMOTE_NEXT = "remoteNext"\nprivate const val REMOTE_PREVIOUS = "remotePrevious"\nprivate const val REMOTE_TOGGLE_LIKE = "remoteToggleLike"`
    );
    out = replaceOnce(
      out,
      `    .setAudioAttributes(AudioAttributes.DEFAULT, false)`,
      `    .setAudioAttributes(\n      AudioAttributes.Builder()\n        .setUsage(C.USAGE_MEDIA)\n        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)\n        .build(),\n      false\n    )\n    .setWakeMode(C.WAKE_MODE_NETWORK)`
    );
    out = replaceOnce(
      out,
      `  override val isLive: Boolean\n    get() = ref.isCurrentMediaItemLive`,
      `  override val isLive: Boolean\n    get() = ref.isCurrentMediaItemLive\n\n  override val supportsNextTrack: Boolean\n    get() = true\n\n  override val supportsPreviousTrack: Boolean\n    get() = true\n\n  override fun nextTrack() {\n    emit(REMOTE_NEXT, emptyMap<String, Any?>())\n  }\n\n  override fun previousTrack() {\n    emit(REMOTE_PREVIOUS, emptyMap<String, Any?>())\n  }\n\n  override fun toggleLike() {\n    emit(REMOTE_TOGGLE_LIKE, emptyMap<String, Any?>())\n  }`
    );
    return out;
  }
);

patchFile(
  'android/src/main/java/expo/modules/audio/service/MetadataInjectingPlayer.kt',
  (src) => {
    let out = replaceOnce(
      src,
      `import androidx.media3.common.FlagSet\nimport androidx.media3.common.ForwardingPlayer\nimport androidx.media3.common.MediaMetadata\nimport androidx.media3.common.Player`,
      `import androidx.media3.common.C\nimport androidx.media3.common.FlagSet\nimport androidx.media3.common.ForwardingPlayer\nimport androidx.media3.common.MediaMetadata\nimport androidx.media3.common.Player\nimport androidx.media3.common.Timeline`
    );
    out = replaceOnce(
      out,
      `  private var injectedMetadata: Metadata? = null`,
      `  private var injectedMetadata: Metadata? = null\n  private var lastNotifiedDurationMs: Long? = null`
    );
    const metadataWithoutDuration = `  override fun getMediaMetadata(): MediaMetadata {\n    val metadata = injectedMetadata\n    return super.getMediaMetadata()\n      .buildUpon()\n      .setTitle(metadata?.title)\n      .setArtist(metadata?.artist)\n      .setAlbumTitle(metadata?.albumTitle)\n      .setArtworkUri(metadata?.artworkUrl?.toString()?.toUri())\n      .setArtworkData(null, null)\n      .build()\n  }`;
    const metadataWithNativeDuration = `  override fun getMediaMetadata(): MediaMetadata {\n    val metadata = injectedMetadata\n    val validDuration = duration.takeIf { it > 0 && it != C.TIME_UNSET } ?: lastNotifiedDurationMs\n    if (duration > 0 && duration != C.TIME_UNSET) {\n      lastNotifiedDurationMs = duration\n    }\n    return super.getMediaMetadata()\n      .buildUpon()\n      .setTitle(metadata?.title)\n      .setArtist(metadata?.artist)\n      .setAlbumTitle(metadata?.albumTitle)\n      .setArtworkUri(metadata?.artworkUrl?.toString()?.toUri())\n      .setArtworkData(null, null)\n      .apply {\n        if (validDuration != null && validDuration > 0) {\n          setDurationMs(validDuration)\n        }\n      }\n      .build()\n  }`;
    const metadataWithFallbackDuration = `  override fun getMediaMetadata(): MediaMetadata {\n    val metadata = injectedMetadata\n    val validDuration = duration.takeIf { it > 0 && it != C.TIME_UNSET }\n      ?: metadata?.durationMs?.toLong()?.takeIf { it > 0 }\n      ?: lastNotifiedDurationMs\n    if (duration > 0 && duration != C.TIME_UNSET) {\n      lastNotifiedDurationMs = duration\n    }\n    return super.getMediaMetadata()\n      .buildUpon()\n      .setTitle(metadata?.title)\n      .setArtist(metadata?.artist)\n      .setAlbumTitle(metadata?.albumTitle)\n      .setArtworkUri(metadata?.artworkUrl?.toString()?.toUri())\n      .setArtworkData(null, null)\n      .apply {\n        if (validDuration != null && validDuration > 0) {\n          setDurationMs(validDuration)\n        }\n      }\n      .build()\n  }`;
    const durationOverride = `  override fun getDuration(): Long {\n    val actualDuration = super.getDuration()\n    if (actualDuration > 0 && actualDuration != C.TIME_UNSET) {\n      return actualDuration\n    }\n    return injectedMetadata?.durationMs?.toLong()?.takeIf { it > 0 } ?: C.TIME_UNSET\n  }\n\n`;
    if (out.includes(`${durationOverride}${metadataWithFallbackDuration}`)) {
      out = out.replace(`${durationOverride}${metadataWithFallbackDuration}`, metadataWithFallbackDuration);
    }
    const metadataPrefix = out.includes(durationOverride) ? '' : durationOverride;
    if (out.includes(metadataWithNativeDuration)) {
      out = out.replace(metadataWithNativeDuration, `${metadataPrefix}${metadataWithFallbackDuration}`);
    } else if (out.includes(metadataWithFallbackDuration)) {
      if (metadataPrefix) out = out.replace(metadataWithFallbackDuration, `${metadataPrefix}${metadataWithFallbackDuration}`);
    } else {
      out = replaceOnce(out, metadataWithoutDuration, `${metadataPrefix}${metadataWithFallbackDuration}`);
    }
    out = replaceOnce(
      out,
      `  private inner class MetadataForwardingListener(\n    private val listener: Player.Listener\n  ) : Player.Listener by listener {\n    override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) {\n      listener.onMediaMetadataChanged(this@MetadataInjectingPlayer.mediaMetadata)\n    }\n\n    override fun onEvents(player: Player, events: Player.Events) {\n      listener.onEvents(this@MetadataInjectingPlayer, events)\n    }\n  }`,
      `  private fun notifyMetadataRefresh() {\n    val currentDuration = duration.takeIf { it > 0 && it != C.TIME_UNSET } ?: return\n    if (currentDuration == lastNotifiedDurationMs) {\n      return\n    }\n    lastNotifiedDurationMs = currentDuration\n    val newMetadata = mediaMetadata\n    val events = Player.Events(\n      FlagSet.Builder()\n        .add(Player.EVENT_MEDIA_METADATA_CHANGED)\n        .build()\n    )\n    val currentListeners = synchronized(listeners) {\n      listeners.keys.toList()\n    }\n    currentListeners.forEach { it.onMediaMetadataChanged(newMetadata) }\n    currentListeners.forEach { it.onEvents(this, events) }\n  }\n\n  private inner class MetadataForwardingListener(\n    private val listener: Player.Listener\n  ) : Player.Listener by listener {\n    override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) {\n      listener.onMediaMetadataChanged(this@MetadataInjectingPlayer.mediaMetadata)\n    }\n\n    override fun onTimelineChanged(timeline: Timeline, reason: Int) {\n      listener.onTimelineChanged(timeline, reason)\n      notifyMetadataRefresh()\n    }\n\n    override fun onPlaybackStateChanged(playbackState: Int) {\n      listener.onPlaybackStateChanged(playbackState)\n      if (playbackState == Player.STATE_READY) {\n        notifyMetadataRefresh()\n      }\n    }\n\n    override fun onEvents(player: Player, events: Player.Events) {\n      listener.onEvents(this@MetadataInjectingPlayer, events)\n    }\n  }`
    );
    return out;
  }
);

patchFile(
  'android/src/main/java/expo/modules/audio/service/AudioMediaSessionCallback.kt',
  (src) => {
    let out = replaceOnce(
      src,
      `      val availableSessionCommands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()\n        .add(SessionCommand(AudioControlsService.ACTION_SEEK_BACKWARD, Bundle.EMPTY))\n        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))`,
      `      val availableSessionCommands = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()\n        .add(SessionCommand(AudioControlsService.ACTION_SEEK_BACKWARD, Bundle.EMPTY))\n        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))\n        .add(SessionCommand(AudioControlsService.ACTION_TOGGLE_LIKE, Bundle.EMPTY))`
    );
    out = replaceOnce(
      out,
      `      AudioControlsService.ACTION_PREVIOUS_TRACK -> {\n        service.previousTrack()\n        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))\n      }`,
      `      AudioControlsService.ACTION_PREVIOUS_TRACK -> {\n        service.previousTrack()\n        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))\n      }\n      AudioControlsService.ACTION_TOGGLE_LIKE -> {\n        service.toggleLike()\n        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))\n      }`
    );
    return out;
  }
);

patchFile(
  'android/src/main/java/expo/modules/audio/service/AudioControlsService.kt',
  (src) => {
    let out = src.includes('resolveSmallIcon()')
      ? src
      : src.replaceAll(
          '.setSmallIcon(androidx.media3.session.R.drawable.media3_icon_circular_play)',
          '.setSmallIcon(resolveSmallIcon())'
        );
    out = replaceOnce(
      out,
      `  private fun createNotificationChannelIfNeeded() {`,
      `  private fun resolveSmallIcon(): Int {\n    val custom = resources.getIdentifier("ic_notification_logo", "drawable", packageName)\n    return if (custom != 0) custom else androidx.media3.session.R.drawable.media3_icon_circular_play\n  }\n\n  private fun createNotificationChannelIfNeeded() {`
    );
    out = replaceOnce(
      out,
      `        ACTION_NEXT_TRACK -> nextTrack()\n        ACTION_PREVIOUS_TRACK -> previousTrack()`,
      `        ACTION_NEXT_TRACK -> nextTrack()\n        ACTION_PREVIOUS_TRACK -> previousTrack()\n        ACTION_TOGGLE_LIKE -> toggleLike()`
    );
    out = replaceOnce(
      out,
      `    if (currentOptions?.showPreviousTrack == true && playable?.supportsPreviousTrack == true) {\n      mediaButtons.add(\n        CommandButton.Builder(CommandButton.ICON_PREVIOUS)\n          .setDisplayName("Previous Track")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_PREVIOUS_TRACK, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_BACK)\n          .build()\n      )\n    } else if (currentOptions?.showSeekBackward == true) {\n      val backwardSeconds = seekIntervalMs(currentOptions?.seekBackwardIntervalSeconds) / 1000.0\n      mediaButtons.add(\n        CommandButton.Builder(skipBackIcon(backwardSeconds))\n          .setDisplayName("Seek Backward")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_SEEK_BACKWARD, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_BACK)\n          .build()\n      )\n    }`,
      `    val isLiked = currentMetadata?.isLiked == true\n\n    if (currentOptions?.showPreviousTrack == true && playable?.supportsPreviousTrack == true) {\n      mediaButtons.add(\n        CommandButton.Builder(CommandButton.ICON_PREVIOUS)\n          .setDisplayName("Previous Track")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_PREVIOUS_TRACK, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_BACK)\n          .build()\n      )\n    } else if (currentOptions?.showLike == true) {\n      mediaButtons.add(\n        CommandButton.Builder(\n          if (isLiked) CommandButton.ICON_HEART_FILLED else CommandButton.ICON_HEART_UNFILLED\n        )\n          .setDisplayName(if (isLiked) "Unlike" else "Like")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_TOGGLE_LIKE, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_BACK)\n          .build()\n      )\n    } else if (currentOptions?.showSeekBackward == true) {\n      val backwardSeconds = seekIntervalMs(currentOptions?.seekBackwardIntervalSeconds) / 1000.0\n      mediaButtons.add(\n        CommandButton.Builder(skipBackIcon(backwardSeconds))\n          .setDisplayName("Seek Backward")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_SEEK_BACKWARD, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_BACK)\n          .build()\n      )\n    }`
    );
    out = replaceOnce(
      out,
      `    } else if (currentOptions?.showSeekForward == true) {\n      val forwardSeconds = seekIntervalMs(currentOptions?.seekForwardIntervalSeconds) / 1000.0\n      mediaButtons.add(\n        CommandButton.Builder(skipForwardIcon(forwardSeconds))\n          .setDisplayName("Seek Forward")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_SEEK_FORWARD, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_FORWARD)\n          .build()\n      )\n    }\n\n    session.setCustomLayout(mediaButtons)`,
      `    } else if (currentOptions?.showSeekForward == true) {\n      val forwardSeconds = seekIntervalMs(currentOptions?.seekForwardIntervalSeconds) / 1000.0\n      mediaButtons.add(\n        CommandButton.Builder(skipForwardIcon(forwardSeconds))\n          .setDisplayName("Seek Forward")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_SEEK_FORWARD, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_FORWARD)\n          .build()\n      )\n    }\n\n    if (currentOptions?.showLike == true && currentOptions?.showPreviousTrack == true) {\n      mediaButtons.add(\n        CommandButton.Builder(\n          if (isLiked) CommandButton.ICON_HEART_FILLED else CommandButton.ICON_HEART_UNFILLED\n        )\n          .setDisplayName(if (isLiked) "Unlike" else "Like")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_TOGGLE_LIKE, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_FORWARD_SECONDARY)\n          .build()\n      )\n    }\n\n    session.setCustomLayout(mediaButtons)`
    );
    out = replaceOnce(
      out,
      `  private fun resolveSessionPlayer(playable: LockScreenPlayable, options: AudioLockScreenOptions?): Player {\n    val player = PlayRequestingPlayer(playable.player) { playable.requestPlay() }\n    val isLive = options?.isLiveStream ?: playable.isLive\n    val forwardMs = seekIntervalMs(options?.seekForwardIntervalSeconds)\n    val backwardMs = seekIntervalMs(options?.seekBackwardIntervalSeconds)\n\n    return object : ForwardingPlayer(player) {\n      override fun getSeekForwardIncrement(): Long = forwardMs\n\n      override fun getSeekBackIncrement(): Long = backwardMs\n\n      override fun seekForward() {\n        seekTo(currentPosition + forwardMs)\n      }\n\n      override fun seekBack() {\n        seekTo((currentPosition - backwardMs).coerceAtLeast(0))\n      }\n\n      override fun getAvailableCommands(): Player.Commands {\n        val commands = super.getAvailableCommands().buildUpon()\n        if (isLive) {\n          commands.remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)\n        }\n        return commands.build()\n      }\n    }\n  }`,
      `  private fun resolveSessionPlayer(playable: LockScreenPlayable, options: AudioLockScreenOptions?): Player {\n    val player = PlayRequestingPlayer(playable.player) { playable.requestPlay() }\n    val isLive = options?.isLiveStream ?: playable.isLive\n    val forwardMs = seekIntervalMs(options?.seekForwardIntervalSeconds)\n    val backwardMs = seekIntervalMs(options?.seekBackwardIntervalSeconds)\n    val allowNext = options?.showNextTrack == true && playable.supportsNextTrack\n    val allowPrev = options?.showPreviousTrack == true && playable.supportsPreviousTrack\n\n    return object : ForwardingPlayer(player) {\n      override fun getSeekForwardIncrement(): Long = forwardMs\n\n      override fun getSeekBackIncrement(): Long = backwardMs\n\n      override fun seekForward() {\n        seekTo(currentPosition + forwardMs)\n      }\n\n      override fun seekBack() {\n        seekTo((currentPosition - backwardMs).coerceAtLeast(0))\n      }\n\n      override fun hasNextMediaItem(): Boolean = allowNext || super.hasNextMediaItem()\n\n      override fun hasPreviousMediaItem(): Boolean = allowPrev || super.hasPreviousMediaItem()\n\n      override fun seekToNext() {\n        if (allowNext) nextTrack() else super.seekToNext()\n      }\n\n      override fun seekToNextMediaItem() {\n        if (allowNext) nextTrack() else super.seekToNextMediaItem()\n      }\n\n      override fun seekToPrevious() {\n        if (allowPrev) previousTrack() else super.seekToPrevious()\n      }\n\n      override fun seekToPreviousMediaItem() {\n        if (allowPrev) previousTrack() else super.seekToPreviousMediaItem()\n      }\n\n      override fun getAvailableCommands(): Player.Commands {\n        val commands = super.getAvailableCommands().buildUpon()\n        if (isLive) {\n          commands.remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)\n        } else {\n          commands.add(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)\n        }\n        if (allowNext) {\n          commands.add(Player.COMMAND_SEEK_TO_NEXT)\n          commands.add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)\n        }\n        if (allowPrev) {\n          commands.add(Player.COMMAND_SEEK_TO_PREVIOUS)\n          commands.add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)\n        }\n        return commands.build()\n      }\n    }\n  }`
    );
    out = replaceOnce(
      out,
      `  private fun updateMetadataInternal(playable: LockScreenPlayable, metadata: Metadata?) {\n    if (playable != currentPlayable || metadata == currentMetadata) {\n      return\n    }\n    currentMetadata = metadata\n    sessionMetadataPlayer?.updateMetadata(metadata)\n    updateArtwork(metadata)\n  }`,
      `  private fun updateMetadataInternal(playable: LockScreenPlayable, metadata: Metadata?) {\n    if (playable != currentPlayable || metadata == currentMetadata) {\n      return\n    }\n    currentMetadata = metadata\n    sessionMetadataPlayer?.updateMetadata(metadata)\n    updateSessionCustomLayout(playable.player.isPlaying)\n    updateArtwork(metadata)\n  }`
    );
    out = replaceOnce(
      out,
      `  fun supportsNextTrack(): Boolean {\n    return currentPlayable?.supportsNextTrack == true\n  }\n\n  fun supportsPreviousTrack(): Boolean {\n    return currentPlayable?.supportsPreviousTrack == true\n  }`,
      `  fun toggleLike() {\n    val playable = currentPlayable ?: return\n    playable.toggleLike()\n    val nextLiked = !(currentMetadata?.isLiked ?: false)\n    currentMetadata?.let {\n      currentMetadata = Metadata(it.title, it.artist, it.albumTitle, it.artworkUrl, nextLiked)\n      updateSessionCustomLayout(playable.player.isPlaying)\n      postOrStartForegroundNotification(startInForeground = false)\n    }\n  }\n\n  fun supportsNextTrack(): Boolean {\n    return currentOptions?.showNextTrack == true && currentPlayable?.supportsNextTrack == true\n  }\n\n  fun supportsPreviousTrack(): Boolean {\n    return currentOptions?.showPreviousTrack == true && currentPlayable?.supportsPreviousTrack == true\n  }`
    );
    out = replaceOnce(
      out,
      `    const val ACTION_NEXT_TRACK = "expo.modules.audio.action.NEXT_TRACK"\n    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"`,
      `    const val ACTION_NEXT_TRACK = "expo.modules.audio.action.NEXT_TRACK"\n    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"\n    const val ACTION_TOGGLE_LIKE = "expo.modules.audio.action.TOGGLE_LIKE"`
    );
    return out;
  }
);

patchFile(
  'android/src/main/java/expo/modules/audio/AudioModule.kt',
  (src) => {
    let out = replaceOnce(
      src,
      `        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {\n          if (interruptionMode == InterruptionMode.DUCK_OTHERS) {`,
      `        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {\n          if (interruptionMode == InterruptionMode.DUCK_OTHERS || interruptionMode == InterruptionMode.DO_NOT_MIX_PERSISTENT) {`
    );
    out = replaceOnce(
      out,
      `        setAudioAttributes(\n          AudioAttributes.Builder()\n            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)\n            .build()\n        )`,
      `        setAudioAttributes(\n          AudioAttributes.Builder()\n            .setUsage(AudioAttributes.USAGE_MEDIA)\n            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)\n            .build()\n        )`
    );
    return out;
  }
);

patchFile('src/Audio.types.ts', (src) =>
  replaceOnce(
    src,
    `export type AudioMetadata = {\n  title?: string;\n  artist?: string;\n  albumTitle?: string;\n  artworkUrl?: string;\n};`,
    `export type AudioMetadata = {\n  title?: string;\n  artist?: string;\n  albumTitle?: string;\n  artworkUrl?: string;\n  isLiked?: boolean;\n};`
  )
);

patchFile('build/Audio.types.d.ts', (src) =>
  replaceOnce(
    src,
    `export type AudioMetadata = {\n    title?: string;\n    artist?: string;\n    albumTitle?: string;\n    artworkUrl?: string;\n};`,
    `export type AudioMetadata = {\n    title?: string;\n    artist?: string;\n    albumTitle?: string;\n    artworkUrl?: string;\n    isLiked?: boolean;\n};`
  )
);

patchFile('src/AudioConstants.ts', (src) =>
  replaceOnce(
    src,
    `  showPreviousTrack?: boolean;`,
    `  showPreviousTrack?: boolean;\n  showLike?: boolean;`
  )
);

patchFile('build/AudioConstants.d.ts', (src) =>
  replaceOnce(
    src,
    `    showPreviousTrack?: boolean;`,
    `    showPreviousTrack?: boolean;\n    showLike?: boolean;`
  )
);

patchFile('src/AudioModule.types.ts', (src) =>
  replaceOnce(
    src,
    `  audioSampleUpdate(data: AudioSample): void;\n};`,
    `  audioSampleUpdate(data: AudioSample): void;\n  remoteNext(): void;\n  remotePrevious(): void;\n  remoteToggleLike(): void;\n};`
  )
);

patchFile('build/AudioModule.types.d.ts', (src) =>
  replaceOnce(
    src,
    `    audioSampleUpdate(data: AudioSample): void;\n};`,
    `    audioSampleUpdate(data: AudioSample): void;\n    remoteNext(): void;\n    remotePrevious(): void;\n    remoteToggleLike(): void;\n};`
  )
);
