export function EraSwitcher({ era, onSelectEra }) {
  const is90s = era === '1990s';

  return (
    <div className="era-switcher" role="group" aria-label="Select television era">
      <span
        className={`era-led ${is90s ? 'is-90s' : ''}`}
        aria-hidden="true"
      />
      <div className="era-track">
        <span
          className={`era-thumb ${is90s ? 'is-right' : ''}`}
          aria-hidden="true"
        />
        <button
          type="button"
          data-era="2010s"
          className={`era-option ${era === '2010s' ? 'is-active' : ''}`}
          aria-pressed={era === '2010s'}
          onClick={() => onSelectEra('2010s')}
        >
          2010s
        </button>
        <button
          type="button"
          data-era="1990s"
          className={`era-option ${era === '1990s' ? 'is-active' : ''}`}
          aria-pressed={era === '1990s'}
          onClick={() => onSelectEra('1990s')}
        >
          1990s
        </button>
      </div>
    </div>
  );
}
