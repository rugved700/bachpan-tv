import { useEffect, useRef, useState } from 'react';
import { formatChannelNumber } from '../data/channels';
import { createDemoBroadcastStream } from '../utils/demoBroadcast';
import { ScreenEffects, StaticNoiseCanvas } from './ScreenEffects';
import { TVOverlay } from './TVOverlay';

export function Television({
  eraConfig,
  era,
  powerState,
  playbackState,
  inputMode,
  localVideoUrl,
  localVideoName,
  currentChannel,
  volume,
  isMuted,
  pictureMode,
  sleepMinutes,
  osdEvent,
  numericBuffer,
  showInfo,
  onToggleAv1,
  onVideoError
}) {
  const videoRef = useRef(null);
  const [demoFallback, setDemoFallback] = useState(false);

  const isPlayingAv1 = powerState === 'on' && playbackState === 'playing' && inputMode === 'av1';
  const directVideoSrc =
    powerState === 'on' && playbackState === 'playing'
      ? inputMode === 'av2'
        ? localVideoUrl
        : inputMode === 'tv'
          ? currentChannel?.video || null
          : null
      : null;

  // Bind AV1 original retro broadcast <canvas> stream to real <video>
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!isPlayingAv1 || !videoEl) {
      setDemoFallback(false);
      return undefined;
    }

    const { stream, stop } = createDemoBroadcastStream(
      era,
      currentChannel?.name || 'BACHPAN.TV'
    );

    if (!stream) {
      setDemoFallback(true);
      return () => stop();
    }

    setDemoFallback(false);
    videoEl.srcObject = stream;
    videoEl.muted = isMuted;
    videoEl.volume = Math.max(0, Math.min(1, volume / 100));
    videoEl.play().catch(() => {
      // Autoplay policies may require muted start
      videoEl.muted = true;
      videoEl.play().catch(() => {});
    });

    return () => {
      if (videoEl) {
        videoEl.srcObject = null;
      }
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingAv1, era, currentChannel?.name]);

  // Keep <video> element volume and mute synced
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    try {
      videoEl.volume = Math.max(0, Math.min(1, volume / 100));
      videoEl.muted = isMuted;
    } catch {
      // Ignore
    }
  }, [volume, isMuted, directVideoSrc, isPlayingAv1]);

  const picClass =
    pictureMode === 'retro'
      ? 'tv-screen--pic-retro'
      : pictureMode === 'warm'
        ? 'tv-screen--pic-warm'
        : '';

  return (
    <section
      className={`tv-screen tv-screen--${eraConfig.tvType} ${picClass}`}
      style={eraConfig.screenRect}
      aria-label={`${era} television display`}
    >
      {powerState === 'off' && <div className="tv-off-surface" aria-hidden="true" />}

      {powerState === 'power-on' && (
        <div className="tv-power-anim" aria-hidden="true">
          <div
            className={`tv-power-beam ${eraConfig.tvType === 'lcd' ? 'tv-power-beam--lcd' : ''}`}
          />
        </div>
      )}

      {powerState === 'power-off' && (
        <div className="tv-power-anim" aria-hidden="true">
          <div className="tv-power-collapse" />
        </div>
      )}

      {powerState === 'on' && (
        <div className="tv-media-layer">
          {playbackState === 'idle' && <div className="tv-off-surface" />}

          {playbackState === 'loading' && (
            <div className="tv-tuning-screen">
              <StaticNoiseCanvas opacity={0.9} />
              <div className="tv-tuning-badge">
                {inputMode === 'av1'
                  ? 'TUNING AV1...'
                  : inputMode === 'av2'
                    ? 'LOADING AV2...'
                    : currentChannel
                      ? `CH ${formatChannelNumber(currentChannel.number)} • TUNING`
                      : 'SCANNING...'}
              </div>
            </div>
          )}

          {playbackState === 'playing' && isPlayingAv1 && !demoFallback && (
            <video
              ref={videoRef}
              className="tv-video"
              autoPlay
              playsInline
              loop
              muted={isMuted}
            />
          )}

          {playbackState === 'playing' && isPlayingAv1 && demoFallback && (
            <div className="tv-demo-fallback">
              <div className="tv-nosignal-ch">BACHPAN.TV</div>
              <div className="tv-nosignal-title">{era.toUpperCase()} • AV1 DEMO</div>
            </div>
          )}

          {playbackState === 'playing' && directVideoSrc && (
            <video
              ref={videoRef}
              className="tv-video"
              src={directVideoSrc}
              autoPlay
              playsInline
              loop={currentChannel?.playback?.loop !== false}
              muted={isMuted}
              onError={onVideoError}
            />
          )}

          {playbackState === 'no-signal' && (
            <div className={`tv-nosignal tv-nosignal--${eraConfig.tvType}`}>
              {eraConfig.tvType === 'crt' && <StaticNoiseCanvas opacity={0.42} />}
              <div className="tv-nosignal-card">
                <div className="tv-nosignal-ch">
                  {inputMode === 'av2'
                    ? 'AV2 INPUT'
                    : currentChannel
                      ? `CH ${formatChannelNumber(currentChannel.number)}`
                      : era.toUpperCase()}
                </div>
                <div className="tv-nosignal-title">
                  {inputMode === 'av2'
                    ? 'No Local File Loaded'
                    : currentChannel
                      ? currentChannel.name
                      : 'No Channels Added Yet'}
                </div>
                <div className="tv-nosignal-status">NO SIGNAL</div>
                <button
                  type="button"
                  className="tv-nosignal-hint"
                  onClick={onToggleAv1}
                >
                  Press AV for Demo Broadcast
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {powerState === 'on' && (
        <TVOverlay
          era={era}
          currentChannel={currentChannel}
          inputMode={inputMode}
          localVideoName={localVideoName}
          volume={volume}
          isMuted={isMuted}
          sleepMinutes={sleepMinutes}
          osdEvent={osdEvent}
          numericBuffer={numericBuffer}
          showInfo={showInfo}
        />
      )}

      {powerState !== 'off' && <ScreenEffects tvType={eraConfig.tvType} />}
    </section>
  );
}
