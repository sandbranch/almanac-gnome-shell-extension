/* Day arithmetic shared by the day section and the month grid's marks.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;
export const MINUTES_IN_DAY = 24 * 60;

export function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isMidnight(date) {
    return date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;
}

/* The events of the day from start to end, split the way GNOME's own list
 * tells them apart: all-day events are the ones covering the whole day or
 * running from midnight to midnight; the rest are timed. All-day events
 * come earliest first, longest first, so a day's lines keep their order. */
export function splitDay(events, start, end) {
    const allDay = [];
    const timed = [];
    for (const event of events) {
        const covers = event.date <= start && event.end >= end;
        const midnights = isMidnight(event.date) && isMidnight(event.end) && event.end > event.date;
        (covers || midnights ? allDay : timed).push(event);
    }
    allDay.sort((a, b) => a.date - b.date || b.end - a.end || (a.id < b.id ? -1 : 1));
    timed.sort((a, b) => a.date - b.date);
    return {allDay, timed};
}

// Minutes since dayStart (ms), kept within the day
export function minutesInto(dayStart, time) {
    return Math.max(0, Math.min(MINUTES_IN_DAY, (time - dayStart) / MINUTE));
}
