const fmtDay = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const fmtTime = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});
export const fmtFull = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export function slotLabel(s) {
  const a = new Date(s.start);
  const b = new Date(s.end);
  return `${fmtDay.format(a)}, ${fmtTime.format(a)}–${fmtTime.format(b)}`;
}
