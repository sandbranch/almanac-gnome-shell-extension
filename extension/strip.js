/* The day strip: the whole day on one line, each timed event a pill in its
 * colour, and a mark at the current time. Overlapping events stack in thin
 * lanes. Above them, each all-day event is a bar across the whole strip,
 * shaped like the ribbons: a notch on the left where it goes on from the
 * day before, a point on the right where it goes on into the next.
 * A click on a pill or a bar emits event-activated with that event's id.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import PangoCairo from 'gi://PangoCairo';
import St from 'gi://St';

import {formatTime} from 'resource:///org/gnome/shell/misc/dateUtils.js';

import {rgb} from './colors.js';
import {MINUTE, MINUTES_IN_DAY} from './days.js';

const PILL = 8;        // height of a lane
const LANE_GAP = 2;
const MAX_LANES = 3;
const MAX_ALL_DAY = 3;   // all-day bars above the lanes
const ALL_DAY_GAP = 4;   // from the last bar to the first lane
const LABEL_GAP = 3;
const NOW_COLOR = [1, 0.48, 0.39];   // the timeline's now line, #ff7b63

export const DayStrip = GObject.registerClass({
    Signals: {'event-activated': {param_types: [GObject.TYPE_STRING]}},
}, class DayStrip extends St.DrawingArea {
    _init() {
        super._init({
            style_class: 'almanac-strip',
            x_expand: true,
            reactive: true,
        });
        this._pills = [];
        this._bars = [];
        this._from = 0;
        this._to = 0;
        this._now = null;
        this._labels = [];
        this._lanes = 1;
        this.connect('button-release-event', (_actor, event) => this._onClick(event));
    }

    /* events: [{event, from, to, color, past}], minutes since midnight;
     * allDay: [{event, color, fromBefore, continues}];
     * from/to: the span to show; now: minutes, or null on other days */
    setDay(events, allDay, from, to, now, dayStart) {
        this._bars = allDay.slice(0, MAX_ALL_DAY);
        this._from = from;
        this._to = to;
        this._now = now;

        // Lanes: each event takes the first lane free at its start
        const ends = [];
        this._pills = events.slice().sort((a, b) => a.from - b.from).map(p => {
            let lane = ends.findIndex(end => end <= p.from);
            if (lane < 0) {
                lane = ends.length;
                ends.push(p.to);
            } else {
                ends[lane] = p.to;
            }
            return {...p, lane: Math.min(lane, MAX_LANES - 1)};
        });
        this._lanes = Math.max(1, Math.min(MAX_LANES, ends.length));

        // Labels at the start, the middle and the end, on whole hours
        const hours = [from, Math.round((from + to) / 120) * 60, to];
        this._labels = [...new Set(hours)].map(m =>
            [m, m === MINUTES_IN_DAY ? '24' : formatTime(new Date(dayStart + m * MINUTE), {timeOnly: true})]);

        this.queue_relayout();
        this.queue_repaint();
    }

    _lanesHeight() {
        return this._lanes * PILL + (this._lanes - 1) * LANE_GAP;
    }

    // Height of the all-day bars and the gap under them, or 0 with none
    _barsHeight() {
        const n = this._bars.length;
        return n === 0 ? 0 : n * PILL + (n - 1) * LANE_GAP + ALL_DAY_GAP;
    }

    vfunc_get_preferred_height(_forWidth) {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const font = this.get_theme_node().get_font();
        const labelHeight = Math.ceil(font.get_size() / 1024 * 0.7 * 1.6);
        const h = Math.ceil((this._barsHeight() + this._lanesHeight() + LABEL_GAP + labelHeight + 6) * scale);
        return [h, h];
    }

    // The x of a minute of the day
    _x(minute, width) {
        const pad = 4;
        return pad + (minute - this._from) / Math.max(1, this._to - this._from) * (width - 2 * pad);
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [width] = this.get_surface_size();
        const node = this.get_theme_node();
        const fg = node.get_foreground_color();
        const ink = (alpha) => cr.setSourceRGBA(fg.red / 255, fg.green / 255, fg.blue / 255, alpha);
        // All-day bars across the strip, then the lanes under them
        this._bars.forEach((bar, i) => {
            const y = 3 + i * (PILL + LANE_GAP);
            const [x0, x1] = [this._x(this._from, width), this._x(this._to, width)];
            const [r, g, b] = rgb(bar.color);
            cr.setSourceRGBA(r, g, b, 1);
            barPath(cr, x0, y, x1 - x0, PILL, bar.fromBefore, bar.continues);
            cr.fill();
            bar.box = [x0, y, x1, y + PILL];
        });
        const top = 3 + this._barsHeight();
        const lanes = this._lanesHeight();
        const mid = top + lanes / 2;

        // The day's line
        ink(0.25);
        cr.setLineWidth(2);
        cr.moveTo(this._x(this._from, width), mid);
        cr.lineTo(this._x(this._to, width), mid);
        cr.stroke();

        // Hour ticks, faint
        ink(0.25);
        cr.setLineWidth(1);
        for (let m = Math.ceil(this._from / 60) * 60; m <= this._to; m += 60) {
            const x = Math.round(this._x(m, width)) + 0.5;
            cr.moveTo(x, mid - 2);
            cr.lineTo(x, mid + 2);
        }
        cr.stroke();

        for (const p of this._pills) {
            const x0 = this._x(p.from, width);
            const x1 = Math.max(x0 + PILL, this._x(p.to, width));
            const y = top + p.lane * (PILL + LANE_GAP);
            const [r, g, b] = rgb(p.color);
            cr.setSourceRGBA(r, g, b, p.past ? 0.45 : 1);
            roundedRect(cr, x0, y, x1 - x0, PILL, PILL / 2);
            cr.fill();
            p.box = [x0, y, x1, y + PILL];
        }

        if (this._now !== null) {
            const x = Math.round(this._x(this._now, width)) + 0.5;
            cr.setSourceRGBA(...NOW_COLOR, 1);
            cr.setLineWidth(2);
            cr.moveTo(x, top - 3);
            cr.lineTo(x, top + lanes + 3);
            cr.stroke();
        }

        // Labels under the line: first left-aligned, last right-aligned
        const layout = PangoCairo.create_layout(cr);
        const font = node.get_font().copy();
        font.set_size(Math.round(font.get_size() * 0.7));
        layout.set_font_description(font);
        ink(0.6);
        this._labels.forEach(([m, text], i) => {
            layout.set_text(text, -1);
            const [, logical] = layout.get_pixel_extents();
            let x = this._x(m, width) - logical.width / 2;
            if (i === 0)
                x = this._x(m, width);
            else if (i === this._labels.length - 1)
                x = this._x(m, width) - logical.width;
            cr.moveTo(Math.round(x), top + lanes + LABEL_GAP);
            PangoCairo.show_layout(cr, layout);
        });

        cr.$dispose();
    }

    _onClick(event) {
        const [stageX, stageY] = event.get_coords();
        const [ok, x, y] = this.transform_stage_point(stageX, stageY);
        if (!ok)
            return Clutter.EVENT_PROPAGATE;
        // The nearest pill or bar, within a few pixels
        let best = null;
        let bestDistance = 6;
        for (const p of [...this._pills, ...this._bars]) {
            if (!p.box)
                continue;
            const [x0, y0, x1, y1] = p.box;
            const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
            const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
            const distance = Math.hypot(dx, dy);
            if (distance < bestDistance) {
                best = p;
                bestDistance = distance;
            }
        }
        if (!best)
            return Clutter.EVENT_PROPAGATE;
        this.emit('event-activated', best.event.id);
        return Clutter.EVENT_STOP;
    }
});

function roundedRect(cr, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, 3 * Math.PI / 2);
    cr.closePath();
}

// An all-day bar: round ends, a notch on the left for an event that began
// before this day, a point on the right for one that goes on after it
function barPath(cr, x, y, w, h, fromBefore, continues) {
    const r = h / 2;
    const d = h / 2;   // depth of the notch and the point
    cr.newSubPath();
    cr.moveTo(fromBefore ? x : x + r, y);
    if (continues) {
        cr.lineTo(x + w - d, y);
        cr.lineTo(x + w, y + h / 2);
        cr.lineTo(x + w - d, y + h);
    } else {
        cr.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
    }
    if (fromBefore) {
        cr.lineTo(x, y + h);
        cr.lineTo(x + d, y + h / 2);
    } else {
        cr.arc(x + r, y + r, r, Math.PI / 2, 3 * Math.PI / 2);
    }
    cr.closePath();
}
