const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function isValidDateKey(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function formatTime(minutes) {
  const h24 = Math.floor(minutes / 60);
  const h12 = h24 % 12 || 12;
  const m = String(minutes % 60).padStart(2, "0");
  return `${h12}:${m}`;
}

export function formatTimeAmPm(minutes) {
  const h24 = Math.floor(minutes / 60);
  const suffix = h24 >= 12 ? "PM" : "AM";
  return `${formatTime(minutes)} ${suffix}`;
}

export function safeTimeZone(tz) {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export function getNowInZone(tz, nowDate = new Date()) {
  const zone = safeTimeZone(tz);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(nowDate).map((p) => [p.type, p.value]));
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { dateKey, dow, minutes: hour * 60 + minute, year, month, day };
}

export function addDaysKey(dateKey, delta) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function diffDaysKey(targetKey, baseKey) {
  const [ty, tm, td] = targetKey.split("-").map(Number);
  const [by, bm, bd] = baseKey.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}

export function describeDateKey(dateKey, todayKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const ahead = diffDaysKey(dateKey, todayKey);
  return {
    key: dateKey,
    ahead,
    dow,
    num: d,
    name: WEEKDAYS[dow],
    short: WEEKDAYS[dow].slice(0, 3),
    month: MONTHS[m - 1],
    tomorrow: ahead === 1,
  };
}

/**
 * Computes the UTC Date corresponding to `minutes` on `dateKey` inside IANA timezone `tz`.
 */
export function zonedDateTimeToUtc(dateKey, minutes, tz) {
  const zone = safeTimeZone(tz);
  const [y, m, d] = dateKey.split("-").map(Number);
  const targetH = Math.floor(minutes / 60);
  const targetM = minutes % 60;
  let guess = Date.UTC(y, m - 1, d, targetH, targetM, 0, 0);
  for (let i = 0; i < 3; i++) {
    const local = getNowInZone(zone, new Date(guess));
    const localAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      Math.floor(local.minutes / 60),
      local.minutes % 60,
      0,
      0,
    );
    const targetAsUtc = Date.UTC(y, m - 1, d, targetH, targetM, 0, 0);
    const diff = targetAsUtc - localAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

export function getEditableUntilIso(pickupDate, settings) {
  const prevDate = addDaysKey(pickupDate, -1);
  return zonedDateTimeToUtc(prevDate, settings.cutoff_min, settings.timezone).toISOString();
}

export function isBeforeCutoff(pickupDate, settings, nowDate = new Date()) {
  const cutoff = new Date(getEditableUntilIso(pickupDate, settings));
  return nowDate.getTime() < cutoff.getTime();
}

export function getPickupDays(settings, nowDate = new Date(), count = 6) {
  const now = getNowInZone(settings.timezone, nowDate);
  const startAhead = now.minutes < settings.cutoff_min ? 1 : 2;
  const closedSet = new Set(settings.closed_weekdays);
  const holidays = new Set(settings.holiday_dates);
  const days = [];
  for (let delta = startAhead; days.length < count && delta < 30; delta++) {
    const key = addDaysKey(now.dateKey, delta);
    const info = describeDateKey(key, now.dateKey);
    if (!closedSet.has(info.dow) && !holidays.has(key)) {
      days.push({
        ...info,
        editableUntil: getEditableUntilIso(key, settings),
      });
    }
  }
  return days;
}

export function getShopStatus(settings, nowDate = new Date()) {
  const now = getNowInZone(settings.timezone, nowDate);
  const closedSet = new Set(settings.closed_weekdays);
  const holidays = new Set(settings.holiday_dates);
  const isClosedDay = (delta) => {
    const key = addDaysKey(now.dateKey, delta);
    const info = describeDateKey(key, now.dateKey);
    return closedSet.has(info.dow) || holidays.has(key);
  };
  if (!isClosedDay(0) && now.minutes >= settings.open_min && now.minutes < settings.close_min) {
    return {
      open: true,
      min: settings.close_min,
      when: "today",
      todayKey: now.dateKey,
      nowMinutes: now.minutes,
    };
  }
  let delta = !isClosedDay(0) && now.minutes < settings.open_min ? 0 : 1;
  while (delta < 14 && isClosedDay(delta)) delta++;
  const nextInfo = describeDateKey(addDaysKey(now.dateKey, delta), now.dateKey);
  return {
    open: false,
    min: settings.open_min,
    when: delta === 0 ? "today" : delta === 1 ? "tomorrow" : nextInfo.name,
    todayKey: now.dateKey,
    nowMinutes: now.minutes,
  };
}

export function getSlotMinutesList(settings) {
  const step = Math.max(15, settings.slot_interval_min || 30);
  const slots = [];
  for (let m = settings.open_min; m < settings.close_min; m += step) {
    slots.push(m);
  }
  return slots;
}

export { WEEKDAYS };
