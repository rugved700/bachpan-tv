import { useCallback, useEffect, useRef, useState } from 'react';
import { useTelevision } from './hooks/useTelevision';
import { useRemoteControl } from './hooks/useRemoteControl';
import { LivingRoom } from './components/LivingRoom';
import { EraSwitcher } from './components/EraSwitcher';
import { ChannelList } from './components/ChannelList';
import { AdminDashboard } from './components/AdminDashboard';

function checkIsAdminRoute() {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/\/+$/, '');
  return path === '/admin' || hash === '#/admin';
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(checkIsAdminRoute);
  const tv = useTelevision();
  const fileInputRef = useRef(null);

  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(checkIsAdminRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const handleBackToTv = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setIsAdminRoute(false);
    tv.refreshChannels();
  }, [tv]);

  const handleTriggerLocalFile = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }, []);

  const handleFileChange = useCallback(
    (e) => {
      const file = e.target.files?.[0];
      if (file) {
        tv.loadLocalVideoFile(file);
      }
    },
    [tv]
  );

  const { activeButtonId, pressButton } = useRemoteControl(
    tv,
    handleTriggerLocalFile,
    isAdminRoute
  );

  if (isAdminRoute) {
    return (
      <AdminDashboard
        onBackToTv={handleBackToTv}
        onChannelsChanged={tv.applyChannelData}
      />
    );
  }

  return (
    <main className="app-root" aria-label="Bachpan.tv interactive nostalgic television">
      <h1 className="visually-hidden">
        Bachpan.tv — Interactive Nostalgic Indian Television
      </h1>

      <LivingRoom
        tv={tv}
        activeButtonId={activeButtonId}
        onPressButton={pressButton}
      />

      <EraSwitcher era={tv.era} onSelectEra={tv.setEra} />

      <ChannelList
        era={tv.era}
        channels={tv.channels}
        activeChannelIndex={tv.channelIndex}
        isOpen={tv.isChannelListOpen}
        onOpen={tv.openChannelList}
        onClose={tv.closeChannelList}
        onSelectChannel={tv.selectChannelByIndex}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="sr-file-input"
        aria-label="Choose a local video file to play on AV2"
        onChange={handleFileChange}
      />

      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {tv.announcement}
      </div>
    </main>
  );
}
