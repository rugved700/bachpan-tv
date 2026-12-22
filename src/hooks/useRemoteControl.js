import { useCallback, useEffect, useRef, useState } from 'react';
import { playButtonClick } from '../utils/soundEngine';

export function useRemoteControl(tv, onTriggerLocalFile, disabled = false) {
  const [activeButtonId, setActiveButtonId] = useState(null);
  const flashTimerRef = useRef(null);

  const flashButton = useCallback((id) => {
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
    }
    setActiveButtonId(id);
    flashTimerRef.current = window.setTimeout(() => {
      setActiveButtonId(null);
      flashTimerRef.current = null;
    }, 170);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const pressButton = useCallback(
    (id) => {
      playButtonClick();
      flashButton(id);

      if (/^[0-9]$/.test(id)) {
        tv.inputDigit(id);
        return;
      }

      switch (id) {
        case 'power':
        case 'red':
          tv.togglePower();
          break;
        case 'mute':
          tv.toggleMute();
          break;
        case 'ch-up':
        case 'up':
          tv.nextChannel();
          break;
        case 'ch-down':
        case 'down':
          tv.prevChannel();
          break;
        case 'vol-up':
        case 'right':
          tv.volumeUp();
          break;
        case 'vol-down':
        case 'left':
          tv.volumeDown();
          break;
        case 'menu':
        case 'green':
        case 'ok':
          tv.toggleChannelList();
          break;
        case 'exit':
          tv.exitOverlays();
          break;
        case 'yellow':
          tv.cyclePictureMode();
          break;
        case 'blue':
          tv.toggleAmbientMotion();
          break;
        case 'av':
          tv.toggleAv1();
          break;
        case 'input':
          if (onTriggerLocalFile) {
            onTriggerLocalFile();
          }
          break;
        case 'info':
          tv.toggleInfo();
          break;
        case 'sleep':
          tv.cycleSleepTimer();
          break;
        default:
          break;
      }
    },
    [tv, onTriggerLocalFile, flashButton]
  );

  // Keyboard shortcuts synced with remote visual press feedback
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Let native <dialog> and hidden /admin dashboard handle keys directly
      if (disabled || tv.isChannelListOpen) {
        return;
      }

      const key = e.key;
      if (/^[0-9]$/.test(key)) {
        e.preventDefault();
        pressButton(key);
        return;
      }

      switch (key) {
        case 'p':
        case 'P':
          e.preventDefault();
          pressButton('power');
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          pressButton('mute');
          break;
        case 'ArrowUp':
          e.preventDefault();
          pressButton('ch-up');
          break;
        case 'ArrowDown':
          e.preventDefault();
          pressButton('ch-down');
          break;
        case 'ArrowRight':
        case '+':
        case '=':
          e.preventDefault();
          pressButton('vol-up');
          break;
        case 'ArrowLeft':
        case '-':
        case '_':
          e.preventDefault();
          pressButton('vol-down');
          break;
        case 'c':
        case 'C':
        case 'g':
        case 'G':
          e.preventDefault();
          pressButton('menu');
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          pressButton('info');
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          pressButton('av');
          break;
        case 's':
        case 'S':
          e.preventDefault();
          pressButton('sleep');
          break;
        case 'Escape':
          tv.exitOverlays();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pressButton, tv, disabled]);

  return {
    activeButtonId,
    pressButton
  };
}
