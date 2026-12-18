/* Marks in GNOME's month grid, in place of its one dot per day. Under the
 * day's number, in thin rows: first a line for each all-day event, then a
 * dash for each meeting, one under the other, earliest first: in one column
 * while the rows last, then in two (the left one filled first). An all-day
 * event over several days runs on through the gap to the next day, so it
 * reads as one bar. Should even two columns overflow, the last row holds the
 * rest as small dashes side by side. Painted as an effect on the calendar,
 * so GNOME's own buttons stay as they are.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {colorsFor} from './colors.js';
import {splitDay} from './days.js';

const LINE = 2;            // thickness of a row's line or dash
const ROW = 3;             // from one row to the next
const ROWS = 4;            // rows under the number; the last reaches into
                           // the gap between week rows
const FIRST_ROW = 9;       // from the button's bottom edge up to the first row
const MAX_ALL_DAY = 2;     // rows all-day events may take
const MEETING = 12;        // width of a meeting's dash
const COLUMN_GAP = 3;      // between the two columns of meetings
const SMALL = 5;           // width of a dash sharing the last row
const SMALL_GAP = 2;

export const MonthMarks = GObject.registerClass(
class MonthMarks extends Clutter.Effect {
    _init(section) {
        super._init();
        this._section = section;
        this._days = null;   // per button: {allDay, timed, colors}
        this._for = null;    // the calendar's button list they were made for
    }

    // Events, settings or colours changed: work the days out again
    invalidate() {
        this._days = null;
        this.queue_repaint();
    }

    // The calendar repaints on hover and focus; its days change only with
    // the month or the events, so they are worked out once per change
    _daysOf(calendar, source) {
        if (this._days && this._for === calendar._buttons)
            return this._days;
        this._for = calendar._buttons;
        this._days = calendar._buttons.map(button => {
            const day = button._date;
            const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
            const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
            const events = source.getEvents(start, end);
            return {
                start, end,
                ...splitDay(events, start, end),
                colors: colorsFor(events, this._section.byCalendar, this._section.calendarColors),
            };
        });
        return this._days;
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

        const days = this._daysOf(calendar, source);
        for (const [i, button] of buttons.entries()) {
            const {start, end, allDay, timed, colors} = days[i];
            if (allDay.length === 0 && timed.length === 0)
                continue;
            const day = button._date;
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

            const rowTop = row => y + h - (FIRST_ROW - row * ROW) * scale;
            const line = (event, x1, x2, row) => addRect(node, colors.get(event.id), alpha,
                x1, rowTop(row), x2, rowTop(row) + LINE * scale);

            // All-day events: full width, joined to the next and previous day
            const lanes = Math.min(MAX_ALL_DAY, allDay.length);
            for (let row = 0; row < lanes; row++) {
                const event = allDay[row];
                const left = event.date < start ? x - gapLeft / 2 : x + 4 * scale;
                const right = event.end > end ? x + w + gapRight / 2 : x + w - 4 * scale;
                line(event, left, right, row);
            }

            // Meetings: one column while the rows last, then two
            const rows = ROWS - lanes;
            const two = timed.length > rows;
            const perColumn = timed.length > 2 * rows ? rows - 1 : rows;
            const own = timed.slice(0, two ? 2 * perColumn : rows);
            const columnLeft = column => two
                ? x + w / 2 + (column === 0 ? -COLUMN_GAP / 2 - MEETING : COLUMN_GAP / 2) * scale
                : x + (w - MEETING * scale) / 2;
            own.forEach((event, i) => {
                const left = columnLeft(Math.floor(i / perColumn));
                line(event, left, left + MEETING * scale, lanes + i % perColumn);
            });
            const shared = timed.slice(own.length);
            if (shared.length > 0) {
                const fit = Math.floor((w - 8 * scale) / ((SMALL + SMALL_GAP) * scale));
                const dashes = shared.slice(0, fit);
                const width = (dashes.length * SMALL + (dashes.length - 1) * SMALL_GAP) * scale;
                let left = x + (w - width) / 2;
                for (const event of dashes) {
                    line(event, left, left + SMALL * scale, ROWS - 1);
                    left += (SMALL + SMALL_GAP) * scale;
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
