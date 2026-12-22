export function RemoteControl({ eraConfig, activeButtonId, onPressButton }) {
  return (
    <div
      className="remote-layer"
      role="group"
      aria-label={`${eraConfig.label} television remote control`}
    >
      {eraConfig.remoteButtons.map((btn) => {
        const isPressed = activeButtonId === btn.id;
        return (
          <button
            key={`${eraConfig.id}-${btn.id}`}
            type="button"
            className={`remote-hotspot remote-hotspot--${btn.shape} ${isPressed ? 'is-pressed' : ''}`}
            style={{
              ...btn.rect,
              '--btn-tilt': `${btn.tilt || 0}deg`
            }}
            aria-label={btn.label}
            title={btn.label}
            onClick={() => onPressButton(btn.id)}
          />
        );
      })}
    </div>
  );
}
