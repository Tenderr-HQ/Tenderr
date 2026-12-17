export const fallbackSeconds = 60;

export function retrySeconds(header: unknown, now = Date.now()) {
  const text = String(header ?? "").trim();
  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    return Number.isSafeInteger(seconds * 1000)
      ? Math.max(1, seconds)
      : Number.MAX_SAFE_INTEGER / 1000;
  }
  // Date.parse alone accepts malformed delays such as "-1" and "1.5".
  const httpDate =
    /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/i;
  const legacy =
    /^(?:[A-Za-z]+, \d{2}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}:\d{2} GMT|[A-Za-z]{3} [A-Za-z]{3} [ \d]\d \d{2}:\d{2}:\d{2} \d{4})$/i;
  if (httpDate.test(text) || legacy.test(text)) {
    const ms = Date.parse(text);
    if (Number.isFinite(ms)) return Math.max(1, Math.ceil((ms - now) / 1000));
  }
  return fallbackSeconds;
}
