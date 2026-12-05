// Display formatting shared by the game, leaderboard, and profile.

// 0.874 → "87%"
export function formatPercent(fraction) {
  return `${Math.round(fraction * 100)}%`;
}

// 2345 → "2.3s"
export function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

// Just the time for something from today ("11:00:05 AM"), or the date and
// time for anything older ("10/22/2026, 11:00 AM"), in the viewer's locale.
export function formatWhen(isoString) {
  const date = new Date(isoString);
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString();
  }
  return date.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

// "2026-10-22T18:00:00.000Z" → "10/22/2026" (in the viewer's own locale)
export function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString();
}
