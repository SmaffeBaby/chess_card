export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds)) return '—';
  const value = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor(value % 3600 / 60);
  return hours ? `${hours} ч ${minutes} мин` : `${minutes} мин ${value % 60} сек`;
}
