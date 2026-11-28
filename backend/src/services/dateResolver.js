const { convertDevanagariDigits } = require('../utils/transliterate');

const IST_TIMEZONE = 'Asia/Kolkata';

const HINDI_MONTHS = {
  january: 1, jan: 1, janvari: 1,
  february: 2, feb: 2, farvari: 2,
  march: 3, mar: 3,
  april: 4, apr: 4, aprail: 4,
  may: 5, mai: 5,
  june: 6, jun: 6,
  july: 7, jul: 7, julai: 7,
  august: 8, aug: 8, agast: 8,
  september: 9, sep: 9, sept: 9, sitambar: 9,
  october: 10, oct: 10, aktubar: 10,
  november: 11, nov: 11, navambar: 11,
  december: 12, dec: 12, disambar: 12
};

const SMALL_HINDI_NUMBERS = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
  chhah: 6, che: 6, chhe: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9,
  das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, ikkees: 21,
  baais: 22, teees: 23, chaubees: 24, pachchees: 25, chhabbees: 26,
  sattaais: 27, atthaais: 28, untees: 29, tees: 30, ikattees: 31
};

function getISTTodayParts(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const [y, m, d] = formatter.format(now).split('-').map(Number);
  return { year: y, month: m, day: d };
}

function formatYMD(year, month, day) {
  const dt = new Date(Date.UTC(year, month - 1, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayISTString(now = new Date()) {
  const { year, month, day } = getISTTodayParts(now);
  return formatYMD(year, month, day);
}

function addDaysIST(days, now = new Date()) {
  const { year, month, day } = getISTTodayParts(now);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function getISTStartOfDayDate(now = new Date()) {
  const ymd = getTodayISTString(now);
  return new Date(`${ymd}T00:00:00.000+05:30`);
}

function getISTEndOfDayDate(now = new Date()) {
  const ymd = getTodayISTString(now);
  return new Date(`${ymd}T23:59:59.999+05:30`);
}

function toISTDateObject(ymd) {
  if (!ymd) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return new Date(`${ymd}T09:00:00.000+05:30`);
  }
  const dt = new Date(ymd);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function parseNumberWordOrDigits(token) {
  if (!token) return null;
  const clean = convertDevanagariDigits(String(token)).trim().toLowerCase();
  if (/^\d+$/.test(clean)) return parseInt(clean, 10);
  return SMALL_HINDI_NUMBERS[clean] || null;
}

/**
 * Resolves relative Hindi/Hinglish/English date phrases into YYYY-MM-DD in Asia/Kolkata.
 */
function resolveRelativeDate(phrase, now = new Date()) {
  if (!phrase || typeof phrase !== 'string') return null;
  const text = convertDevanagariDigits(phrase).toLowerCase().trim();

  // Direct ISO date
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const { year, month, day } = getISTTodayParts(now);

  // "aaj" / "today"
  if (/\b(aaj|today|आज)\b/.test(text)) {
    return formatYMD(year, month, day);
  }
  // "parso" / "day after tomorrow"
  if (/\b(parso|parson|परसों)\b/.test(text)) {
    return addDaysIST(2, now);
  }
  // "kal" / "tomorrow" (only when talking about future/next visit)
  if (/\b(kal|tomorrow|कल|bihan|bihaan)\b/.test(text)) {
    return addDaysIST(1, now);
  }
  // "agle hafte" / "next week" / "ek hafte baad"
  if (/\b(agle hafte|agale hafte|next week|agle saptah|अगले हफ्ते|एक हफ्ते बाद|ek hafte baad)\b/.test(text)) {
    return addDaysIST(7, now);
  }
  // "agle mahine ki X tarikh" / "next month 5th"
  const nextMonthMatch = text.match(/(?:agle mahine|agale mahine|next month|अगले महीने)(?:\s+ki|\s+ko|\s+on)?\s+([a-z0-9०-९]+)(?:\s*(?:tarikh|tareekh|तारीख|ko|th|st|nd|rd))?/i);
  if (nextMonthMatch) {
    const targetDay = parseNumberWordOrDigits(nextMonthMatch[1]);
    if (targetDay && targetDay >= 1 && targetDay <= 31) {
      let nextMonth = month + 1;
      let nextYear = year;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      const maxDays = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
      return formatYMD(nextYear, nextMonth, Math.min(targetDay, maxDays));
    }
  }
  // "X din baad" / "after X days"
  const daysAfterMatch = text.match(/([a-z0-9]+)\s*(?:din|days?|दिन)\s*(?:baad|bad|later|after|में|mein|बाद)/i) ||
    text.match(/after\s+([a-z0-9]+)\s*days?/i);
  if (daysAfterMatch) {
    const n = parseNumberWordOrDigits(daysAfterMatch[1]);
    if (n && n > 0 && n <= 365) {
      return addDaysIST(n, now);
    }
  }
  // "X hafte baad" / "X weeks"
  const weeksAfterMatch = text.match(/([a-z0-9]+)\s*(?:hafte|weeks?|saptah|हफ्ते)\s*(?:baad|bad|later|after|mein|बाद)?/i);
  if (weeksAfterMatch) {
    const n = parseNumberWordOrDigits(weeksAfterMatch[1]);
    if (n && n > 0 && n <= 52) {
      return addDaysIST(n * 7, now);
    }
  }
  // "X mahine baad"
  const monthsAfterMatch = text.match(/([a-z0-9]+)\s*(?:mahine|months?|माह|महीने)\s*(?:baad|bad|later|after|बाद)/i);
  if (monthsAfterMatch) {
    const n = parseNumberWordOrDigits(monthsAfterMatch[1]);
    if (n && n > 0 && n <= 12) {
      const dt = new Date(Date.UTC(year, month - 1 + n, day));
      return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
  }
  // Specific day & month like "15 december" or "5 tarikh"
  const dayMonthMatch = text.match(/\b(\d{1,2})\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|october|oct|november|nov|december|dec)\b/i);
  if (dayMonthMatch) {
    const d = parseInt(dayMonthMatch[1], 10);
    const m = HINDI_MONTHS[dayMonthMatch[2].toLowerCase()];
    if (m && d >= 1 && d <= 31) {
      const targetYear = m < month || (m === month && d < day) ? year + 1 : year;
      return formatYMD(targetYear, m, d);
    }
  }

  return null;
}

module.exports = {
  IST_TIMEZONE,
  getISTTodayParts,
  getTodayISTString,
  addDaysIST,
  getISTStartOfDayDate,
  getISTEndOfDayDate,
  toISTDateObject,
  resolveRelativeDate
};
