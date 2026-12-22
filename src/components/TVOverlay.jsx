import { formatChannelNumber } from '../data/channels';

export function TVOverlay({
  era,
  currentChannel,
  inputMode,
  localVideoName,
  volume,
  isMuted,
  sleepMinutes,
  osdEvent,
  numericBuffer,
  showInfo
}) {
  const filledBars = Math.round((isMuted ? 0 : volume) / 5);
  const channelLabel =
    inputMode === 'av1'
      ? 'AV1 • DEMO'
      : inputMode === 'av2'
        ? 'AV2 • LOCAL'
        : currentChannel
          ? `CH ${formatChannelNumber(currentChannel.number)}`
          : 'NO CHANNELS';

  return (
    <div className="tv-osd-layer" aria-hidden="true">
      <div className="tv-osd-top">
        {numericBuffer ? (
          <div className="tv-osd-chip">
            CH {numericBuffer.padEnd(2, '_')}
          </div>
        ) : osdEvent && osdEvent.type !== 'volume' && osdEvent.type !== 'mute' ? (
          <div
            className={`tv-osd-chip ${osdEvent.type === 'error' ? 'tv-osd-chip--warn' : ''}`}
          >
            {osdEvent.text}
          </div>
        ) : (
          <div />
        )}

        <div className="tv-osd-badges">
          {sleepMinutes > 0 && (
            <div className="tv-osd-chip tv-osd-chip--right tv-osd-chip--warn">
              SLP {sleepMinutes}m
            </div>
          )}
          {isMuted && (
            <div className="tv-osd-chip tv-osd-chip--right tv-osd-chip--warn">
              MUTE
            </div>
          )}
        </div>
      </div>

      <div className="tv-osd-bottom">
        {osdEvent && (osdEvent.type === 'volume' || osdEvent.type === 'mute') && (
          <div className="tv-osd-volume">
            <span>{osdEvent.type === 'mute' && isMuted ? 'MUTE' : `VOL`}</span>
            <div className="tv-osd-volume-track">
              {Array.from({ length: 20 }, (_, i) => (
                <span
                  key={i}
                  className={`tv-osd-volume-bar ${i < filledBars ? 'is-filled' : ''}`}
                />
              ))}
            </div>
            <span>{isMuted ? '00' : String(volume).padStart(2, '0')}</span>
          </div>
        )}

        {showInfo && (
          <div className="tv-osd-info">
            <div className="tv-osd-info-main">
              <div className="tv-osd-info-name">
                {inputMode === 'av1'
                  ? 'Retro Broadcast Test Card'
                  : inputMode === 'av2'
                    ? localVideoName || 'Local Video Input'
                    : currentChannel
                      ? currentChannel.name
                      : 'No Channels Available'}
              </div>
              <div className="tv-osd-info-meta">
                {channelLabel} • {era.toUpperCase()}
                {inputMode === 'tv' && currentChannel?.network
                  ? ` • ${currentChannel.network}`
                  : ''}
                {inputMode === 'tv' && currentChannel?.schedule
                  ? ` • ${currentChannel.schedule}`
                  : ''}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
