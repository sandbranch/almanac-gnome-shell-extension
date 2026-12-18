/* Marks in GNOME's month grid, in place of its one dot per day: a short
 * dash under the day's number for each timed event, and a thin line along
 * the bottom for each all-day event. An event over several days runs on
 * through the gap to the next day, so it reads as one bar. Painted as an
 * effect on the calendar, so GNOME's own buttons stay as they are.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {colorsFor} from './colors.js';

const DASH = 5;            // width of an event's dash
const DASH_GAP = 2;
const MAX_DASHES = 4;
const LINE = 2;            // thickness of a dash and of an all-day line
const LANE = 3;            // from one all-day line to the next
const MAX_LANES = 2;
const BOTTOM = 3;          // from the button's bottom edge to the lowest line

export const MonthMarks = GObject.registerClass(
class MonthMarks extends Clutter.Effect {
    _init(section) {
        super._init();
        this._section = section;
    }

    vfunc_paint_node(node, paintContext, flags) {
        super.vfunc_paint_node(node, paintContext, flags);
        try {
            this._paintMarks(node);
        } catch (e) {
            console.warn(`Almanac: month marks: ${e.message}`);
        }
    }

    _paintMarks(node) {
        const calendar = this.get_actor();
        const source = calendar?._eventSource;
        const buttons = calendar?._buttons;
        if (!source || !buttons?.length || source.isLoading)
            return;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const month = calendar._selectedDate.getMonth();

        for (const [i, button] of buttons.entries()) {
            const day = button._date;
            const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
            const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
            const events = source.getEvents(start, end);
            if (events.length === 0)
                continue;
            const colors = colorsFor(events, this._section.byCalendar, this._section.calendarColors);
            const box = button.get_allocation_box();
            const [x, y] = [box.x1, box.y1];
            const [w, h] = [box.get_width(), box.get_height()];
            const alpha = day.getMonth() === month ? 1 : 0.4;

            // The gap to the neighbours in the same row, for joining bars
            const next = buttons[i + 1];
            const prev = buttons[i - 1];
            const sameRow = b => b && Math.abs(b.get_allocation_box().y1 - y) < 1;
            const gapRight = sameRow(next) ? next.get_allocation_box().x1 - box.x2 : 0;
            const gapLeft = sameRow(prev) ? x - prev.get_allocation_box().x2 : 0;

            const allDay = events.filter(e => e.date <= start && e.end >= end ||
                isMidnight(e.date) && isMidnight(e.end) && e.end > e.date)
                .sort((a, b) => a.date - b.date || b.end - a.end || (a.id < b.id ? -1 : 1));
            const timed = events.filter(e => !allDay.includes(e));

            const lanes = Math.min(MAX_LANES, allDay.length);
            for (let lane = 0; lane < lanes; lane++) {
                const event = allDay[lane];
                const top = y + h - (BOTTOM + lane * LANE + LINE) * scale;
                const left = event.date < start ? x - gapLeft / 2 : x + 4 * scale;
                const right = event.end > end ? x + w + gapRight / 2 : x + w - 4 * scale;
                addRect(node, colors.get(event.id), alpha, left, top, right, top + LINE * scale);
            }

            const dashes = timed.sort((a, b) => a.date - b.date).slice(0, MAX_DASHES);
            if (dashes.length > 0) {
                const top = y + h - (BOTTOM + lanes * LANE + LINE + 1) * scale;
                const width = (dashes.length * DASH + (dashes.length - 1) * DASH_GAP) * scale;
                let left = x + (w - width) / 2;
                for (const event of dashes) {
                    addRect(node, colors.get(event.id), alpha, left, top,
                        left + DASH * scale, top + LINE * scale);
                    left += (DASH + DASH_GAP) * scale;
                }
            }
        }
    }
});

function addRect(node, hex, alpha, x1, y1, x2, y2) {
    const n = parseInt(hex.slice(1), 16);
    const color = new Cogl.Color({
        red: n >> 16, green: (n >> 8) & 255, blue: n & 255, alpha: Math.round(255 * alpha),
    });
    const rect = Clutter.ColorNode.new(color);
    rect.add_rectangle(new Clutter.ActorBox({
        x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2),
    }));
    node.add_child(rect);
}

function isMidnight(date) {
    return date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;
}
