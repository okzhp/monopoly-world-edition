export function formatGameDuration(startedAt: number, endedAt: number) {
  const seconds = Math.max(0, Math.floor((endedAt - startedAt) / 1000));
  const minutesText = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secondsText = String(seconds % 60).padStart(2, '0');
  return { text: `${minutesText}:${secondsText}`, dateTime: `PT${seconds}S` };
}
