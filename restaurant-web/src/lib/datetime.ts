const DHAKA = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** "2026-12-22T10:05:00Z" -> "22 Dec 2026, 4:05 pm" in Asia/Dhaka (the business's clock). */
export function formatDhakaDateTime(iso: string): string {
  return DHAKA.format(new Date(iso));
}
