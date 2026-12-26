// 1.18 -> "1.2 min", 42.4 -> "42 min", 125 -> "2 h 5 min". The times are estimates, so short is enough.
export function formatMinutes(minutes) {
  const oneDecimal = Math.round(minutes * 10) / 10;
  if (oneDecimal < 10) return `${oneDecimal} min`;

  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;

  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const DATE_PARTS = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };

// "25 Dec 2026, 09:05", in the time zone of the reader.
export function formatDate(value) {
  return new Date(value).toLocaleString('en-GB', DATE_PARTS);
}

// 1 build, 2 builds
export function countOf(number, word) {
  return `${number} ${word}${number === 1 ? '' : 's'}`;
}
