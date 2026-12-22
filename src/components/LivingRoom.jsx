import { useEffect, useRef, useState } from 'react';
import { ERA_LIST, ERAS } from '../data/eras';
import { Television } from './Television';
import { RemoteControl } from './RemoteControl';

function RoomBackgroundLayer({ eraItem, isActive, ambientMotion }) {
  const videoRef = useRef(null);
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isActive && ambientMotion) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [isActive, ambientMotion]);

  return (
    <div
      className={`room-layer ${isActive ? 'is-active' : ''}`}
      aria-hidden={!isActive}
    >
      <img
        src={eraItem.bgImage}
        alt={isActive ? eraItem.description : ''}
        className="room-bg-image"
        draggable="false"
      />
      {ambientMotion && (
        <video
          ref={videoRef}
          className={`room-bg-video ${videoReady ? 'is-ready' : ''}`}
          src={eraItem.bgVideo}
          autoPlay
          loop
          muted
          playsInline
          preload={isActive ? 'auto' : 'metadata'}
          onCanPlay={() => setVideoReady(true)}
          onError={() => setVideoReady(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export function LivingRoom({ tv, activeButtonId, onPressButton }) {
  const eraConfig = ERAS[tv.era] || ERAS['2010s'];
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const allowMotion = tv.ambientMotion && !prefersReducedMotion;
  const ledStateClass =
    tv.powerState === 'on' || tv.powerState === 'power-on' ? 'is-on' : 'is-off';

  return (
    <div className={`scene-viewport scene-viewport--${tv.era}`}>
      <div className={`scene-stage scene-stage--${tv.era}`}>
        {ERA_LIST.map((item) => (
          <RoomBackgroundLayer
            key={item.id}
            eraItem={item}
            isActive={item.id === tv.era}
            ambientMotion={allowMotion}
          />
        ))}

        <Television
          eraConfig={eraConfig}
          era={tv.era}
          powerState={tv.powerState}
          playbackState={tv.playbackState}
          inputMode={tv.inputMode}
          localVideoUrl={tv.localVideoUrl}
          localVideoName={tv.localVideoName}
          currentChannel={tv.currentChannel}
          volume={tv.volume}
          isMuted={tv.isMuted}
          pictureMode={tv.pictureMode}
          sleepMinutes={tv.sleepMinutes}
          osdEvent={tv.osdEvent}
          numericBuffer={tv.numericBuffer}
          showInfo={tv.showInfo}
          onToggleAv1={tv.toggleAv1}
          onVideoError={tv.handleVideoError}
        />

        {eraConfig.doilyOverlay && (
          <img
            src={eraConfig.doilyOverlay.src}
            alt=""
            className="tv-doily-overlay"
            style={eraConfig.doilyOverlay.rect}
            draggable="false"
            aria-hidden="true"
          />
        )}

        <span
          className={`tv-power-led tv-power-led--${eraConfig.tvType} ${ledStateClass}`}
          style={eraConfig.ledPos}
          aria-hidden="true"
        />

        <RemoteControl
          eraConfig={eraConfig}
          activeButtonId={activeButtonId}
          onPressButton={onPressButton}
        />
      </div>
    </div>
  );
}
