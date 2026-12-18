/* Which colour each event gets.
 *
 * By event (the default): a colour from GNOME's palette, picked from the
 * event's id, so an event keeps its colour from day to day and every
 * occurrence of a repeating meeting shares one. On one day, two events get
 * the same colour only when there are more events than colours (or when
 * events over several days, which never change colour, share one). Red is
 * left out: it is the colour of the now line.
 *
 * By calendar: the calendar's own colour, as GNOME Calendar shows it.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import {DAY} from './days.js';

// GNOME HIG palette: blue 3, green 3, yellow 3, orange 3, purple 2,
// light blue 1, brown 1, and a teal between green and blue
export const PALETTE = [
    '#62a0ea', '#33d17a', '#f6d32d', '#ffa348',
    '#c061cb', '#5bc8af', '#99c1f1', '#cdab8f',
];

export const FALLBACK_COLOR = PALETTE[0];

/* events: the day's events. Returns a Map of event id -> '#rrggbb'. */
export function colorsFor(events, byCalendar, calendarColors) {
    const colors = new Map();
    if (byCalendar) {
        for (const event of events)
            colors.set(event.id, calendarColors.forEvent(event) ?? FALLBACK_COLOR);
        return colors;
    }

    const used = new Map();   // colour -> times used today
    // Events over more than a day always take their own colour, so their
    // bar in the month grid keeps one colour from day to day
    const long = events.filter(e => e.end - e.date > DAY);
    for (const event of long) {
        const color = PALETTE[hash(seriesId(event.id)) % PALETTE.length];
        used.set(color, (used.get(color) ?? 0) + 1);
        colors.set(event.id, color);
    }

    // The rest, longest first, so the events that show most get a colour
    // of their own
    const order = events.filter(e => e.end - e.date <= DAY)
        .sort((a, b) => (b.end - b.date) - (a.end - a.date) || a.date - b.date);
    for (const event of order) {
        const start = hash(seriesId(event.id)) % PALETTE.length;
        let best = start;
        for (let i = 0; i < PALETTE.length; i++) {
            const candidate = (start + i) % PALETTE.length;
            if ((used.get(PALETTE[candidate]) ?? 0) < (used.get(PALETTE[best]) ?? 0))
                best = candidate;
            if (!used.get(PALETTE[candidate])) {
                best = candidate;
                break;
            }
        }
        const color = PALETTE[best];
        used.set(color, (used.get(color) ?? 0) + 1);
        colors.set(event.id, color);
    }
    return colors;
}

// '#rrggbb' as [r, g, b], each 0 to 1, for cairo
export function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// '#rrggbb' as a CSS rgba() with the given alpha
export function withAlpha(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// "calendar\nevent\nrecurrence": every occurrence shares the first two parts
function seriesId(id) {
    return id.split('\n').slice(0, 2).join('\n');
}

// FNV-1a: stable across sessions, unlike anything keyed on object identity
function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
}
