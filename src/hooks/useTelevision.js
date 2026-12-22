import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CHANNELS_BY_ERA,
  formatChannelNumber,
} from '../data/channels';
import { fetchAllChannels, isApiConfigured } from '../services/channelsApi';
import {
  playPowerOff,
  playPowerOn,
  playStaticBurst,
  startAmbientSignalAudio,
  stopAmbientSignalAudio,
  updateSignalVolume
} from '../utils/soundEngine';

const SLEEP_OPTIONS = [0, 15, 30, 60];
const PICTURE_MODES = ['standard', 'retro', 'warm'];

export function useTelevision() {
  const [channelsByEra, setChannelsByEra] = useState(CHANNELS_BY_ERA);
  const [era, setEraState] = useState('2010s');
  const [powerState, setPowerState] = useState('off'); // 'off' | 'power-on' | 'on' | 'power-off'
  const [playbackState, setPlaybackState] = useState('idle'); // 'idle' | 'loading' | 'playing' | 'no-signal'
  const [inputMode, setInputMode] = useState('tv'); // 'tv' | 'av1' | 'av2'
  const [localVideoUrl, setLocalVideoUrl] = useState(null);
  const [localVideoName, setLocalVideoName] = useState('');
  const [channelIndex, setChannelIndex] = useState(0);
  const [volume, setVolume] = useState(65);
  const [isMuted, setIsMuted] = useState(false);
  const [pictureMode, setPictureMode] = useState('standard');
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [ambientMotion, setAmbientMotion] = useState(true);
  const [isChannelListOpen, setIsChannelListOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [osdEvent, setOsdEvent] = useState(null);
  const [numericBuffer, setNumericBuffer] = useState('');
  const [announcement, setAnnouncement] = useState('Television is powered off.');

  const channels = useMemo(
    () => (Array.isArray(channelsByEra[era]) ? channelsByEra[era] : []),
    [channelsByEra, era]
  );
  const safeChannelIndex =
    channels.length > 0 ? Math.min(channelIndex, channels.length - 1) : 0;
  const currentChannel = channels[safeChannelIndex] || null;

  const applyChannelData = useCallback((data) => {
    if (!data || typeof data !== 'object') return;
    setChannelsByEra((prev) => ({
      '2010s': Array.isArray(data['2010s']) ? data['2010s'] : prev['2010s'],
      '1990s': Array.isArray(data['1990s']) ? data['1990s'] : prev['1990s'],
    }));
  }, []);

  const refreshChannels = useCallback(async () => {
    if (!isApiConfigured()) return;
    try {
      const data = await fetchAllChannels();
      applyChannelData(data);
    } catch {
      // Keep cached/fallback channel list on transient network failure
    }
  }, [applyChannelData]);

  useEffect(() => {
    refreshChannels();
  }, [refreshChannels]);

  const powerTimerRef = useRef(null);
  const tuneTimerRef = useRef(null);
  const osdTimerRef = useRef(null);
  const infoTimerRef = useRef(null);
  const digitTimerRef = useRef(null);
  const sleepTimerRef = useRef(null);
  const localVideoUrlRef = useRef(null);

  const isOnOrBooting = powerState === 'on' || powerState === 'power-on';
  const isPoweredOn = powerState === 'on';

  const clearTuneTimer = () => {
    if (tuneTimerRef.current) {
      window.clearTimeout(tuneTimerRef.current);
      tuneTimerRef.current = null;
    }
  };

  const clearPowerTimer = () => {
    if (powerTimerRef.current) {
      window.clearTimeout(powerTimerRef.current);
      powerTimerRef.current = null;
    }
  };

  const clearDigitTimer = () => {
    if (digitTimerRef.current) {
      window.clearTimeout(digitTimerRef.current);
      digitTimerRef.current = null;
    }
  };

  const pushOsd = useCallback((type, text, subtext = '', durationMs = 3000) => {
    if (osdTimerRef.current) {
      window.clearTimeout(osdTimerRef.current);
    }
    setOsdEvent({ type, text, subtext, timestamp: Date.now() });
    osdTimerRef.current = window.setTimeout(() => {
      setOsdEvent(null);
      osdTimerRef.current = null;
    }, durationMs);
  }, []);

  const flashInfo = useCallback(() => {
    if (infoTimerRef.current) {
      window.clearTimeout(infoTimerRef.current);
    }
    setShowInfo(true);
    infoTimerRef.current = window.setTimeout(() => {
      setShowInfo(false);
      infoTimerRef.current = null;
    }, 4500);
  }, []);

  const startTuning = useCallback(
    (targetEra, targetChannel, targetInputMode, targetLocalUrl, vol, muted, delayMs = 520) => {
      clearTuneTimer();
      stopAmbientSignalAudio();
      setPlaybackState('loading');
      playStaticBurst(Math.min(delayMs, 380), vol, muted);

      const label =
        targetInputMode === 'av1'
          ? 'AV1 • DEMO BROADCAST'
          : targetInputMode === 'av2'
            ? `AV2 • ${targetLocalUrl ? 'LOCAL VIDEO' : 'NO FILE'}`
            : targetChannel
              ? `CH ${formatChannelNumber(targetChannel.number)} • ${targetChannel.name}`
              : 'NO CHANNELS';

      pushOsd('channel', label, targetEra.toUpperCase(), 3200);
      setAnnouncement(`Tuning to ${label}`);

      tuneTimerRef.current = window.setTimeout(() => {
        tuneTimerRef.current = null;
        const hasRealVideo =
          targetInputMode === 'av1' ||
          (targetInputMode === 'av2' && Boolean(targetLocalUrl)) ||
          (targetInputMode === 'tv' && Boolean(targetChannel?.video));

        if (hasRealVideo) {
          setPlaybackState('playing');
          setAnnouncement(`Now playing ${label}`);
        } else {
          setPlaybackState('no-signal');
          setAnnouncement(`${label} — No signal`);
        }
      }, delayMs);
    },
    [pushOsd]
  );

  // Sync ambient Web Audio with current playback state
  useEffect(() => {
    if (powerState !== 'on') {
      stopAmbientSignalAudio();
      return;
    }

    if (playbackState === 'playing' && inputMode === 'av1') {
      startAmbientSignalAudio('av1', era, volume, isMuted);
    } else if (playbackState === 'no-signal') {
      startAmbientSignalAudio('no-signal', era, volume, isMuted);
    } else {
      stopAmbientSignalAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [powerState, playbackState, inputMode, era]);

  // Keep ambient audio volume synced without restarting oscillators
  useEffect(() => {
    updateSignalVolume(volume, isMuted);
  }, [volume, isMuted]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      clearPowerTimer();
      clearTuneTimer();
      clearDigitTimer();
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
      if (infoTimerRef.current) window.clearTimeout(infoTimerRef.current);
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
      stopAmbientSignalAudio();
      if (localVideoUrlRef.current) {
        URL.revokeObjectURL(localVideoUrlRef.current);
      }
    };
  }, []);

  // Power off helper (used by togglePower & sleep timer)
  const powerOff = useCallback(() => {
    clearPowerTimer();
    clearTuneTimer();
    clearDigitTimer();
    stopAmbientSignalAudio();
    setNumericBuffer('');
    setShowInfo(false);
    setOsdEvent(null);
    setPlaybackState('idle');
    setPowerState('power-off');
    playPowerOff();
    setAnnouncement('Television powering off.');

    powerTimerRef.current = window.setTimeout(() => {
      powerTimerRef.current = null;
      setPowerState('off');
      setAnnouncement('Television is powered off.');
    }, 280);
  }, []);

  const powerOn = useCallback(() => {
    clearPowerTimer();
    clearTuneTimer();
    setPowerState('power-on');
    setPlaybackState('idle');
    playPowerOn(era);
    setAnnouncement(`Turning on ${era} television.`);

    powerTimerRef.current = window.setTimeout(() => {
      powerTimerRef.current = null;
      setPowerState('on');
      startTuning(era, currentChannel, inputMode, localVideoUrl, volume, isMuted, 520);
    }, 480);
  }, [era, currentChannel, inputMode, localVideoUrl, volume, isMuted, startTuning]);

  const togglePower = useCallback(() => {
    if (powerState === 'off' || powerState === 'power-off') {
      powerOn();
    } else {
      powerOff();
    }
  }, [powerState, powerOn, powerOff]);

  const ensurePoweredOnForAction = useCallback(() => {
    if (powerState === 'off' || powerState === 'power-off') {
      return false;
    }
    return true;
  }, [powerState]);

  const selectChannelByIndex = useCallback(
    (nextIndex) => {
      if (channels.length === 0) {
        pushOsd('error', 'NO CHANNELS', `${era.toUpperCase()} EMPTY`, 2400);
        setAnnouncement(`No channels added in ${era} yet.`);
        return;
      }
      const safeIndex = ((nextIndex % channels.length) + channels.length) % channels.length;
      const target = channels[safeIndex];
      setChannelIndex(safeIndex);
      setInputMode('tv');
      setNumericBuffer('');
      clearDigitTimer();

      if (!ensurePoweredOnForAction()) {
        setPowerState('power-on');
        playPowerOn(era);
        clearPowerTimer();
        powerTimerRef.current = window.setTimeout(() => {
          powerTimerRef.current = null;
          setPowerState('on');
          startTuning(era, target, 'tv', localVideoUrl, volume, isMuted, 480);
        }, 420);
        return;
      }

      startTuning(era, target, 'tv', localVideoUrl, volume, isMuted, 520);
    },
    [channels, ensurePoweredOnForAction, era, localVideoUrl, volume, isMuted, pushOsd, startTuning]
  );

  const nextChannel = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    if (channels.length === 0) {
      pushOsd('error', 'NO CHANNELS', `${era.toUpperCase()} EMPTY`, 2200);
      return;
    }
    selectChannelByIndex(safeChannelIndex + 1);
  }, [ensurePoweredOnForAction, channels.length, era, pushOsd, safeChannelIndex, selectChannelByIndex]);

  const prevChannel = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    if (channels.length === 0) {
      pushOsd('error', 'NO CHANNELS', `${era.toUpperCase()} EMPTY`, 2200);
      return;
    }
    selectChannelByIndex(safeChannelIndex - 1);
  }, [ensurePoweredOnForAction, channels.length, era, pushOsd, safeChannelIndex, selectChannelByIndex]);

  const commitNumericBuffer = useCallback(
    (digits) => {
      clearDigitTimer();
      setNumericBuffer('');
      if (channels.length === 0) {
        pushOsd('error', 'NO CHANNELS', `${era.toUpperCase()} EMPTY`, 2200);
        return;
      }
      const num = parseInt(digits, 10);
      if (Number.isNaN(num) || num <= 0) {
        pushOsd('error', 'INVALID CH', 'CH 01–' + formatChannelNumber(channels.length), 2200);
        return;
      }
      const matchIdx = channels.findIndex((ch) => Number(ch.number) === num);
      if (matchIdx >= 0) {
        selectChannelByIndex(matchIdx);
      } else {
        pushOsd(
          'error',
          `CH ${formatChannelNumber(num)}`,
          `NOT FOUND`,
          2400
        );
        setAnnouncement(`Channel ${num} is not available in ${era}.`);
      }
    },
    [channels, era, pushOsd, selectChannelByIndex]
  );

  const inputDigit = useCallback(
    (digit) => {
      if (!ensurePoweredOnForAction()) return;
      clearDigitTimer();
      const next = (numericBuffer + String(digit)).slice(-2);
      setNumericBuffer(next);

      if (next.length === 2) {
        digitTimerRef.current = window.setTimeout(() => {
          commitNumericBuffer(next);
        }, 280);
      } else {
        digitTimerRef.current = window.setTimeout(() => {
          commitNumericBuffer(next);
        }, 1250);
      }
    },
    [ensurePoweredOnForAction, numericBuffer, commitNumericBuffer]
  );

  const volumeUp = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    setIsMuted(false);
    setVolume((prev) => {
      const next = Math.min(100, prev + 5);
      pushOsd('volume', `VOL ${next}`, next, 2400);
      setAnnouncement(`Volume ${next} percent`);
      return next;
    });
  }, [ensurePoweredOnForAction, pushOsd]);

  const volumeDown = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    setIsMuted(false);
    setVolume((prev) => {
      const next = Math.max(0, prev - 5);
      pushOsd('volume', `VOL ${next}`, next, 2400);
      setAnnouncement(`Volume ${next} percent`);
      return next;
    });
  }, [ensurePoweredOnForAction, pushOsd]);

  const toggleMute = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    setIsMuted((prev) => {
      const next = !prev;
      pushOsd('mute', next ? 'MUTE ON' : `VOL ${volume}`, next ? 'AUDIO OFF' : volume, 2400);
      setAnnouncement(next ? 'Audio muted' : `Audio unmuted, volume ${volume} percent`);
      return next;
    });
  }, [ensurePoweredOnForAction, volume, pushOsd]);

  const toggleAv1 = useCallback(() => {
    if (!ensurePoweredOnForAction()) {
      setPowerState('power-on');
      setInputMode('av1');
      playPowerOn(era);
      clearPowerTimer();
      powerTimerRef.current = window.setTimeout(() => {
        powerTimerRef.current = null;
        setPowerState('on');
        startTuning(era, currentChannel, 'av1', localVideoUrl, volume, isMuted, 480);
      }, 420);
      return;
    }

    const nextMode = inputMode === 'av1' ? 'tv' : 'av1';
    setInputMode(nextMode);
    startTuning(era, currentChannel, nextMode, localVideoUrl, volume, isMuted, 450);
  }, [ensurePoweredOnForAction, inputMode, era, currentChannel, localVideoUrl, volume, isMuted, startTuning]);

  const loadLocalVideoFile = useCallback(
    (file) => {
      if (!file) return;
      if (localVideoUrlRef.current) {
        URL.revokeObjectURL(localVideoUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      localVideoUrlRef.current = url;
      setLocalVideoUrl(url);
      setLocalVideoName(file.name);
      setInputMode('av2');

      if (!ensurePoweredOnForAction()) {
        setPowerState('power-on');
        playPowerOn(era);
        clearPowerTimer();
        powerTimerRef.current = window.setTimeout(() => {
          powerTimerRef.current = null;
          setPowerState('on');
          startTuning(era, currentChannel, 'av2', url, volume, isMuted, 420);
        }, 420);
        return;
      }

      startTuning(era, currentChannel, 'av2', url, volume, isMuted, 420);
    },
    [ensurePoweredOnForAction, era, currentChannel, volume, isMuted, startTuning]
  );

  const handleVideoError = useCallback(() => {
    setPlaybackState('no-signal');
    pushOsd('error', 'NO SIGNAL', 'VIDEO UNAVAILABLE', 2800);
    setAnnouncement('Video failed to play. Showing no signal screen.');
  }, [pushOsd]);

  const cyclePictureMode = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    setPictureMode((prev) => {
      const idx = PICTURE_MODES.indexOf(prev);
      const next = PICTURE_MODES[(idx + 1) % PICTURE_MODES.length];
      pushOsd('info', `PIC: ${next.toUpperCase()}`, '', 2400);
      setAnnouncement(`Picture mode set to ${next}`);
      return next;
    });
  }, [ensurePoweredOnForAction, pushOsd]);

  const toggleAmbientMotion = useCallback(() => {
    setAmbientMotion((prev) => {
      const next = !prev;
      if (isPoweredOn) {
        pushOsd('info', `ROOM MOTION: ${next ? 'ON' : 'OFF'}`, '', 2400);
      }
      setAnnouncement(`Ambient room motion ${next ? 'enabled' : 'paused'}`);
      return next;
    });
  }, [isPoweredOn, pushOsd]);

  const cycleSleepTimer = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    setSleepMinutes((prev) => {
      const idx = SLEEP_OPTIONS.indexOf(prev);
      const next = SLEEP_OPTIONS[(idx + 1) % SLEEP_OPTIONS.length];
      if (sleepTimerRef.current) {
        window.clearTimeout(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
      if (next > 0) {
        sleepTimerRef.current = window.setTimeout(() => {
          sleepTimerRef.current = null;
          setSleepMinutes(0);
          powerOff();
        }, next * 60 * 1000);
      }
      pushOsd('sleep', next > 0 ? `SLEEP ${next} MIN` : 'SLEEP OFF', '', 2600);
      setAnnouncement(next > 0 ? `Sleep timer set to ${next} minutes` : 'Sleep timer off');
      return next;
    });
  }, [ensurePoweredOnForAction, powerOff, pushOsd]);

  const setEra = useCallback(
    (nextEra) => {
      if (nextEra === era) return;
      clearDigitTimer();
      setNumericBuffer('');
      setEraState(nextEra);
      const nextChannels = Array.isArray(channelsByEra[nextEra])
        ? channelsByEra[nextEra]
        : [];
      setChannelIndex(0);
      setInputMode('tv');

      if (powerState === 'on' || powerState === 'power-on') {
        startTuning(nextEra, nextChannels[0] || null, 'tv', localVideoUrl, volume, isMuted, 520);
      } else {
        setAnnouncement(`Switched to ${nextEra} living room. Television is powered off.`);
      }
    },
    [era, channelsByEra, powerState, localVideoUrl, volume, isMuted, startTuning]
  );

  const openChannelList = useCallback(() => setIsChannelListOpen(true), []);
  const closeChannelList = useCallback(() => setIsChannelListOpen(false), []);
  const toggleChannelList = useCallback(() => setIsChannelListOpen((prev) => !prev), []);

  const exitOverlays = useCallback(() => {
    setIsChannelListOpen(false);
    setShowInfo(false);
    setOsdEvent(null);
    setNumericBuffer('');
    clearDigitTimer();
  }, []);

  const toggleInfo = useCallback(() => {
    if (!ensurePoweredOnForAction()) return;
    if (showInfo) {
      setShowInfo(false);
      if (infoTimerRef.current) {
        window.clearTimeout(infoTimerRef.current);
        infoTimerRef.current = null;
      }
    } else {
      flashInfo();
    }
  }, [ensurePoweredOnForAction, showInfo, flashInfo]);

  return {
    era,
    setEra,
    powerState,
    isPoweredOn,
    isOnOrBooting,
    playbackState,
    inputMode,
    localVideoUrl,
    localVideoName,
    channels,
    channelIndex: safeChannelIndex,
    currentChannel,
    applyChannelData,
    refreshChannels,
    volume,
    isMuted,
    pictureMode,
    sleepMinutes,
    ambientMotion,
    isChannelListOpen,
    showInfo,
    osdEvent,
    numericBuffer,
    announcement,
    togglePower,
    nextChannel,
    prevChannel,
    selectChannelByIndex,
    inputDigit,
    volumeUp,
    volumeDown,
    toggleMute,
    toggleAv1,
    loadLocalVideoFile,
    handleVideoError,
    cyclePictureMode,
    toggleAmbientMotion,
    cycleSleepTimer,
    openChannelList,
    closeChannelList,
    toggleChannelList,
    exitOverlays,
    toggleInfo
  };
}
