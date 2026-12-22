import { useEffect, useRef } from 'react';
import { formatChannelNumber } from '../data/channels';

export function ChannelList({
  era,
  channels,
  activeChannelIndex,
  isOpen,
  onOpen,
  onClose,
  onSelectChannel
}) {
  const dialogRef = useRef(null);

  // Sync React open state with native modal <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback light-dismiss for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) {
      return undefined;
    }

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleCloseEvent = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  const handleSelect = (idx) => {
    onSelectChannel(idx);
    onClose();
  };

  return (
    <>
      <button
        type="button"
        className="channel-list-trigger"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={onOpen}
      >
        <span className="channel-list-trigger-dot" aria-hidden="true" />
        <span>CHANNELS</span>
      </button>

      {/* Native modal <dialog>: no role="dialog" or aria-modal needed */}
      <dialog
        ref={dialogRef}
        className="channel-dialog"
        aria-labelledby="channel-dialog-heading"
        {...{ closedby: 'any' }}
        onClose={handleCloseEvent}
      >
        <div className="channel-dialog-header">
          <h1 id="channel-dialog-heading" className="channel-dialog-title">
            {era.toUpperCase()} CHANNELS
          </h1>
          <span className="channel-dialog-count">
            {channels.length} CH
          </span>
        </div>

        <div className="channel-list-scroll">
          {channels.length === 0 ? (
            <div className="channel-list-empty">
              <p>NO CHANNELS IN {era.toUpperCase()} YET</p>
            </div>
          ) : (
            <ul className="channel-list-items">
              {channels.map((ch, idx) => {
                const isActive = idx === activeChannelIndex;
                return (
                  <li key={ch.id}>
                    <button
                      type="button"
                      className={`channel-row-btn ${isActive ? 'is-active' : ''}`}
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => handleSelect(idx)}
                    >
                      <span className="channel-row-num">
                        {formatChannelNumber(ch.number)}.
                      </span>
                      <span className="channel-row-name">{ch.name}</span>
                      {ch.video && <span className="channel-row-badge">PLAY</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="channel-dialog-footer">
          <button
            type="button"
            className="channel-close-btn"
            onClick={onClose}
            autoFocus
          >
            CLOSE
          </button>
        </div>
      </dialog>
    </>
  );
}
