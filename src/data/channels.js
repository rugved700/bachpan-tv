// Channels are managed dynamically via the hidden /admin dashboard and Neon Postgres.
// Both eras start empty until the admin adds channels.
export const CHANNELS_2010S = [];

export const CHANNELS_1990S = [];

export const CHANNELS_BY_ERA = {
  '2010s': CHANNELS_2010S,
  '1990s': CHANNELS_1990S,
};

export function getChannelsByEra(era) {
  return CHANNELS_BY_ERA[era] || [];
}

export function findChannelByNumber(era, num) {
  const list = getChannelsByEra(era);
  const idx = list.findIndex((ch) => Number(ch.number) === Number(num));
  return idx >= 0 ? { index: idx, channel: list[idx] } : null;
}

export function formatChannelNumber(num) {
  return String(num).padStart(2, '0');
}
