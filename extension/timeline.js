/* The day section: all-day events, a timeline of the timed ones, and a line
 * on what is on now and what comes next.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {formatDateWithCFormatString, formatTime} from 'resource:///org/gnome/shell/misc/dateUtils.js';

import {CalendarColors} from './calendars.js';
import {colorsFor, FALLBACK_COLOR} from './colors.js';
import {DayStrip} from './strip.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const HOUR_HEIGHT = 40;        // logical pixels per hour
const MIN_BLOCK = 22;          // the shortest an event is drawn
const GUTTER = 40;             // room for the hour labels
const FOLDED = 24;            // height of a folded stretch of free time

// GNOME Shell's own translations, for the words it already has
const shell = s => GLib.dgettext('gnome-shell', s);
const shellC = (context, s) => GLib.dpgettext2('gnome-shell', context, s);

/* Lays out hour labels, hour lines, free-time rows, event blocks and the now
 * line. Each child carries `_almanac`: {kind, y0, y1, column, columns}, with
 * y in logical pixels from the top of the timeline. */
const TimelineLayout = GObject.registerClass(
class TimelineLayout extends Clutter.LayoutManager {
    _init() {
        super._init();
        this.height = 0;
    }

    vfunc_get_preferred_width(_container, _forHeight) {
        return [0, 0];
    }

    vfunc_get_preferred_height(_container, _forWidth) {
        const h = Math.ceil(this.height * scaleFactor()) + 1;
        return [h, h];
    }

    vfunc_allocate(container, box) {
        const scale = scaleFactor();
        const gutter = GUTTER * scale;
        const lane = box.get_width() - gutter;
        for (const child of container) {
            const at = child._almanac;
            if (!at)
                continue;
            const y = Math.round(at.y0 * scale);
            const bottom = Math.round((at.y1 ?? at.y0) * scale);
            const [, natHeight] = child.get_preferred_height(-1);
            const area = new Clutter.ActorBox();
            switch (at.kind) {
            case 'hour':
                area.set_origin(0, Math.max(0, y - Math.round(natHeight / 2)));
                area.set_size(gutter - 6 * scale, natHeight);
                break;
            case 'line':
                area.set_origin(gutter, y);
                area.set_size(lane, 1);
                break;
            case 'gap':
                area.set_origin(gutter, y + 2 * scale);
                area.set_size(lane, Math.max(1, bottom - y - 4 * scale));
                break;
            case 'now':
                area.set_origin(gutter - 4 * scale, y - Math.round(natHeight / 2));
                area.set_size(lane + 4 * scale, natHeight);
                break;
            default: {  // an event
                const gap = 2 * scale;
                const x = gutter + Math.round(lane * at.column / at.columns);
                const right = gutter + Math.round(lane * (at.column + 1) / at.columns);
                area.set_origin(x, y + 1);
                area.set_size(Math.max(1, right - x - gap), Math.max(1, bottom - y - gap));
            }
            }
            child.allocate(area);
        }
    }
});

function scaleFactor() {
    return St.ThemeContext.get_for_stage(global.stage).scale_factor;
}

export const DaySection = GObject.registerClass(
class DaySection extends St.BoxLayout {
    _init(extension, scrollView, settings) {
        super._init({
            style_class: 'events-button almanac',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
        });
        this._ = extension.gettext.bind(extension);
        this._n = extension.ngettext.bind(extension);
        this._scrollView = scrollView;
        this._settings = settings;
        this._byCalendar = settings.get_string('color-by') === 'calendar';
        this._settingsId = settings.connect('changed', (_settings, key) => {
            if (key === 'color-by')
                this._byCalendar = settings.get_string('color-by') === 'calendar';
            if (['color-by', 'show-strip', 'show-timeline'].includes(key))
                this._reload();
        });
        this._nowLine = null;
        this._scrollLater = 0;
        this._source = null;
        this._sourceIds = [];
        this._shellSection = null;
        this._start = null;
        this._end = null;
        this._open = false;
        this._tick = 0;
        this._colors = new CalendarColors();

        const header = new St.BoxLayout({style_class: 'almanac-header', x_expand: true});
        this._title = new St.Label({style_class: 'events-title almanac-title', x_expand: true, x_align: Clutter.ActorAlign.START});
        this._count = new St.Label({style_class: 'almanac-count', x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.CENTER});
        header.add_child(this._title);
        header.add_child(this._count);
        this._header = new St.Button({style_class: 'almanac-header-button', child: header, x_expand: true, can_focus: true});
        this._header.connect('clicked', () => this._openCalendar(null));
        this.add_child(this._header);

        this._strip = new DayStrip();
        // A pill scrolls the timeline to its event; with no timeline, it
        // opens the event in GNOME Calendar
        this._strip.connect('event-activated', (_strip, id) => {
            const block = this._blocks.get(id);
            if (block) {
                this._scrollTo(block, true);
                return;
            }
            const event = this._source?.getEvents(this._start, this._end).find(e => e.id === id);
            if (event)
                this._openCalendar(event);
        });
        this.add_child(this._strip);
        this._blocks = new Map();

        this._allDay = new St.BoxLayout({
            style_class: 'almanac-all-day',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
        });
        this.add_child(this._allDay);

        this._layout = new TimelineLayout();
        this._timeline = new St.Widget({
            style_class: 'almanac-timeline',
            layout_manager: this._layout,
            x_expand: true,
        });
        this.add_child(this._timeline);

        this._placeholder = new St.Label({
            style_class: 'event-placeholder',
            text: shell('No Events'),
        });
        this.add_child(this._placeholder);

        this.connect('destroy', () => this._onDestroy());
    }

    // For the month grid's marks: the same colour rule as the timeline
    get byCalendar() {
        return this._byCalendar;
    }

    get calendarColors() {
        return this._colors;
    }

    setEventSource(source, shellSection) {
        this._shellSection = shellSection;
        for (const id of this._sourceIds)
            this._source?.disconnect(id);
        this._source = source;
        this._sourceIds = [
            source.connect('changed', () => this._reload()),
            source.connect('notify::has-calendars', () => this._sync()),
        ];
        this._sync();
        this._reload();
    }

    setDate(date) {
        this._start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        this._end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
        this._reload();
    }

    // While the menu is open, the now line and the status move every minute
    setOpen(open) {
        this._open = open;
        if (this._tick) {
            GLib.source_remove(this._tick);
            this._tick = 0;
        }
        if (this._scrollLater) {
            GLib.source_remove(this._scrollLater);
            this._scrollLater = 0;
        }
        if (!open)
            return;
        this._colors.refresh().then(changed => {
            if (changed && this._open)
                this._reload();
        });
        this._reload();
        this._scrollToNow();
        const toNextMinute = MINUTE - Date.now() % MINUTE;
        this._tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT, toNextMinute + 50, () => {
            this._reload();
            this._tick = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
                this._reload();
                return GLib.SOURCE_CONTINUE;
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    /* GNOME scrolls the events, world clocks and weather together when they
     * do not fit. On opening, put the current time in the middle of what
     * shows, once the new layout has been allocated. */
    _scrollToNow() {
        this._scrollLater = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => {
            this._scrollLater = 0;
            if (this._nowLine)
                this._scrollTo(this._nowLine, false);
            return GLib.SOURCE_REMOVE;
        });
    }

    // Puts actor in the middle of what the menu shows; a block also gets focus
    _scrollTo(actor, animate) {
        const view = this._scrollView;
        if (!view || !actor.get_stage())
            return;
        const adjustment = view.vadjustment;
        const [, actorY] = actor.get_transformed_position();
        const [, childY] = view.child.get_transformed_position();
        const target = Math.max(adjustment.lower, Math.min(adjustment.upper - adjustment.page_size,
            actorY - childY + actor.height / 2 - adjustment.page_size / 2));
        if (animate) {
            adjustment.ease(target, {duration: 200, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            if (actor.can_focus)
                actor.grab_key_focus();
        } else {
            adjustment.value = target;
        }
    }

    /* GNOME hides its list when no calendar is set up; Almanac says
     * "No Events" instead, so the menu looks the same either way. */
    _sync() {
        this.visible = Boolean(this._source);
    }

    /* The theme's text colour tells a light menu (Ubuntu's Yaru, GNOME's
     * light style) from a dark one; the greys in stylesheet.css follow. */
    vfunc_style_changed() {
        super.vfunc_style_changed();
        const fg = this.get_theme_node().get_foreground_color();
        const light = (0.299 * fg.red + 0.587 * fg.green + 0.114 * fg.blue) < 128;
        if (light)
            this.add_style_class_name('almanac-light');
        else
            this.remove_style_class_name('almanac-light');
    }

    _isToday() {
        const now = Date.now();
        return this._start && this._start.getTime() <= now && now < this._end.getTime();
    }

    _reload() {
        if (!this._source || !this._start || this._source.isLoading)
            return;

        const events = this._source.getEvents(this._start, this._end);
        const allDay = [];
        const timed = [];
        for (const event of events) {
            const covers = event.date <= this._start && event.end >= this._end;
            const midnights = isMidnight(event.date) && isMidnight(event.end) && event.end > event.date;
            if (covers || midnights)
                allDay.push(event);
            else
                timed.push(event);
        }

        this._eventColors = colorsFor(events, this._byCalendar, this._colors);
        this._updateTitle(events.length);
        this._fillAllDay(allDay);
        this._fillTimeline(timed);
        this._updateStrip(timed);
        this._placeholder.visible = events.length === 0;
        this.onReload?.();
    }

    _updateTitle(count) {
        const now = new Date();
        if (this._isToday())
            this._title.text = shell('Today');
        else if (this._end <= now && now - this._end < DAY)
            this._title.text = shell('Yesterday');
        else if (this._start > now && this._start - now <= DAY)
            this._title.text = shell('Tomorrow');
        else if (this._start.getFullYear() === now.getFullYear())
            this._title.text = formatDateWithCFormatString(this._start,
                shellC('calendar heading', '%B %-d'));
        else
            this._title.text = formatDateWithCFormatString(this._start,
                shellC('calendar heading', '%B %-d %Y'));
        this._title.text = `${formatDateWithCFormatString(this._start, '%A')}, ${this._title.text}`
            .replace(/^(\S+), (Today|Yesterday|Tomorrow)$/, '$2');
        this._count.text = count === 0 ? ''
            : this._n('%d event', '%d events', count).format(count);
    }

    /* One thin ribbon per all-day event. An event that began on an earlier
     * day has a notch on its left end; one that goes on after this day has a
     * point on its right end. */
    _fillAllDay(events) {
        this._allDay.destroy_all_children();
        const sorted = events.slice().sort((a, b) => a.date - b.date || b.end - a.end);
        for (const event of sorted) {
            const fromBefore = event.date < this._start;
            const continues = event.end > this._end;
            const span = Math.round((startOfDay(event.end) - startOfDay(event.date)) / DAY);
            const day = Math.round((this._start - startOfDay(event.date)) / DAY) + 1;
            const note = span > 1 ? this._('day %d of %d').format(day, span) : null;
            this._allDay.add_child(this._ribbon(event, fromBefore, continues, note));
        }
        this._allDay.visible = events.length > 0;
    }

    _ribbon(event, fromBefore, continues, note) {
        const color = this._colorOf(event);
        const shape = new St.DrawingArea({x_expand: true, y_expand: true});
        const button = new St.Button({
            style_class: 'almanac-ribbon',
            can_focus: true,
            x_expand: true,
            child: new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true}),
        });
        shape.connect('repaint', area => {
            const cr = area.get_context();
            const [w, h] = area.get_surface_size();
            const d = Math.min(h / 2, 7);   // depth of the notch and the point
            const r = 4;
            const [red, green, blue] = rgb(color);
            cr.newPath();
            if (fromBefore) {
                cr.moveTo(0, 0);
            } else {
                cr.moveTo(r, 0);
            }
            if (continues) {
                cr.lineTo(w - d, 0);
                cr.lineTo(w, h / 2);
                cr.lineTo(w - d, h);
            } else {
                cr.arc(w - r, r, r, -Math.PI / 2, 0);
                cr.arc(w - r, h - r, r, 0, Math.PI / 2);
            }
            if (fromBefore) {
                cr.lineTo(0, h);
                cr.lineTo(d, h / 2);
                cr.closePath();
            } else {
                cr.arc(r, h - r, r, Math.PI / 2, Math.PI);
                cr.arc(r, r, r, Math.PI, 3 * Math.PI / 2);
                cr.closePath();
            }
            const lift = button.hover || button.has_key_focus() ? 0.1 : 0;
            cr.setSourceRGBA(red, green, blue, 0.32 + lift);
            cr.fillPreserve();
            cr.setSourceRGBA(red, green, blue, 0.9);
            cr.setLineWidth(1);
            cr.stroke();
            cr.$dispose();
        });
        button.connect('notify::hover', () => shape.queue_repaint());
        button.connect('key-focus-in', () => shape.queue_repaint());
        button.connect('key-focus-out', () => shape.queue_repaint());

        const line = new St.BoxLayout({
            style_class: 'almanac-ribbon-text',
            style: `padding-left: ${fromBefore ? 12 : 7}px; padding-right: ${continues ? 12 : 7}px;`,
            x_expand: true,
        });
        const title = label(event.summary, 'almanac-summary', true);
        title.x_expand = true;
        line.add_child(title);
        if (note)
            line.add_child(label(note, 'almanac-time almanac-ribbon-note'));
        button.child.add_child(shape);
        button.child.add_child(line);
        button.accessible_name = event.summary;
        button._text = line;
        button.connect('clicked', () => this._openCalendar(event));
        return button;
    }

    _colorOf(event) {
        return this._eventColors?.get(event.id) ?? FALLBACK_COLOR;
    }

    _fillTimeline(events) {
        this._timeline.destroy_all_children();
        this._nowLine = null;
        this._blocks = new Map();
        if (events.length === 0 || !this._settings.get_boolean('show-timeline')) {
            this._timeline.hide();
            return;
        }
        this._timeline.show();

        const dayStart = this._start.getTime();
        const minutesOf = t => Math.max(0, Math.min(24 * 60, (t - dayStart) / MINUTE));
        const now = Date.now();
        const today = this._isToday();

        // From the hour of the first start to the hour after the last end,
        // stretched to take in the current time on today
        let first = Math.min(...events.map(e => minutesOf(e.date)));
        let last = Math.max(...events.map(e => minutesOf(e.end)));
        if (today) {
            first = Math.min(first, minutesOf(now));
            last = Math.max(last, minutesOf(now));
        }
        const top = Math.floor(first / 60) * 60;
        const bottom = Math.min(24 * 60, Math.max(top + 120, Math.ceil(last / 60) * 60));

        const minBlock = MIN_BLOCK * 60 / HOUR_HEIGHT;
        const y = this._foldFreeTime(events.map(e => [minutesOf(e.date),
            Math.max(minutesOf(e.end), minutesOf(e.date) + minBlock)]),
        today ? minutesOf(now) : null, top, bottom);
        for (const seg of this._segments) {
            if (seg.folded) {
                const free = label(this._('%s free').format(span(this._, (seg.to - seg.from) * MINUTE)),
                    'almanac-free');
                free.x_align = Clutter.ActorAlign.FILL;
                this._add(free, {kind: 'gap', y0: seg.y, y1: seg.y + FOLDED});
                continue;
            }
            for (let m = seg.from; m <= seg.to; m += 60) {
                const hour = new Date(dayStart + m * MINUTE);
                const text = m === 24 * 60 ? '24' : formatTime(hour, {timeOnly: true}).replace(/:00(?=\D|$)/, '');
                this._add(label(text, 'almanac-hour'), {kind: 'hour', y0: y(m)});
                this._add(new St.Widget({style_class: 'almanac-hour-line'}), {kind: 'line', y0: y(m)});
            }
        }

        // Overlapping events share the width: each takes the first free
        // column, and a cluster of overlaps is as wide as its most columns
        const placed = events.map(event => ({
            event,
            from: minutesOf(event.date),
            to: Math.max(minutesOf(event.end), minutesOf(event.date) + minBlock),
        })).sort((a, b) => a.from - b.from || b.to - a.to);
        let cluster = [];
        let clusterEnd = -1;
        let ends = [];
        const close = () => {
            for (const p of cluster)
                p.columns = ends.length;
            cluster = [];
            ends = [];
        };
        for (const p of placed) {
            if (p.from >= clusterEnd)
                close();
            let column = ends.findIndex(end => end <= p.from);
            if (column < 0) {
                column = ends.length;
                ends.push(p.to);
            } else {
                ends[column] = p.to;
            }
            p.column = column;
            cluster.push(p);
            clusterEnd = Math.max(clusterEnd, p.to);
        }
        close();

        for (const p of placed) {
            const {event} = p;
            const block = this._block(event, 'almanac-event');
            const box = block._text;
            const tall = y(p.to) - y(p.from) >= 38;
            const time = formatTime(event.date, {timeOnly: true});
            if (tall) {
                box.add_child(label(event.summary, 'almanac-summary', true));
                box.add_child(label(`${time} ${'\u2192'} ${formatTime(event.end, {timeOnly: true})}`, 'almanac-time'));
            } else {
                const line = new St.BoxLayout();
                line.add_child(label(event.summary, 'almanac-summary', true));
                line.add_child(label(time, 'almanac-time almanac-inline-time'));
                box.add_child(line);
            }
            if (today && event.end.getTime() <= now) {
                block.add_style_class_name('almanac-past');
                block.opacity = 150;   // St has no CSS opacity
            }
            if (today && event.date.getTime() <= now && now < event.end.getTime()) {
                block.add_style_class_name('almanac-current');
                const done = (now - event.date) / (event.end - event.date);
                // The block fills from the left as the event runs, behind
                // the text, so it shows at any height
                // A track filling the block, holding the fill at its left
                // edge (BinLayout centres a child it does not stretch)
                const track = new St.Widget({
                    layout_manager: new Clutter.FixedLayout(),
                    x_expand: true,
                    y_expand: true,
                });
                const fill = new St.Widget({style_class: 'almanac-progress'});
                track.add_child(fill);
                block.child.insert_child_below(track, null);
                track.connect('notify::allocation', () => {
                    const [w, h] = [Math.round(track.width * done), track.height];
                    if (fill.width !== w || fill.height !== h) {
                        fill.set_position(0, 0);
                        fill.set_size(w, h);
                    }
                });
            }
            this._add(block, {y0: y(p.from), y1: y(p.to), column: p.column, columns: p.columns});
            this._blocks.set(event.id, block);
        }

        if (today) {
            const now_line = new St.BoxLayout({style_class: 'almanac-now'});
            now_line.add_child(new St.Widget({style_class: 'almanac-now-dot', y_align: Clutter.ActorAlign.CENTER}));
            now_line.add_child(new St.Widget({style_class: 'almanac-now-line', x_expand: true, y_align: Clutter.ActorAlign.CENTER}));
            this._add(now_line, {kind: 'now', y0: y(minutesOf(now))});
            this._nowLine = now_line;
        }
    }

    /* Whole free hours, two or more in a row, fold into one short row, so a
     * day with a morning meeting and an evening one still fits the menu.
     * Sets this._segments and the layout's height; returns minute -> y. */
    _foldFreeTime(spans, now, top, bottom) {
        if (now !== null)
            spans.push([now - 15, now + 15]);
        spans.sort((a, b) => a[0] - b[0]);
        const busy = [];
        for (const [from, to] of spans) {
            const last = busy[busy.length - 1];
            if (last && from <= last[1])
                last[1] = Math.max(last[1], to);
            else
                busy.push([from, to]);
        }
        const folds = [];
        for (let i = 0; i + 1 < busy.length; i++) {
            const from = Math.ceil(busy[i][1] / 60) * 60;
            const to = Math.floor(busy[i + 1][0] / 60) * 60;
            if (to - from >= 120)
                folds.push([from, to]);
        }

        const perMinute = HOUR_HEIGHT / 60;
        const segments = [];
        let at = top;
        let y = 0;
        for (const [from, to] of [...folds, [bottom, bottom]]) {
            if (from > at) {
                segments.push({from: at, to: from, y, folded: false});
                y += (from - at) * perMinute;
            }
            if (to > from) {
                segments.push({from, to, y, folded: true});
                y += FOLDED;
            }
            at = to;
        }
        this._segments = segments;
        this._layout.height = y;
        this._layout.layout_changed();
        return minute => {
            const seg = segments.find(s => minute <= s.to) ?? segments[segments.length - 1];
            const into = Math.min(Math.max(minute, seg.from), seg.to) - seg.from;
            return seg.y + (seg.folded ? into / (seg.to - seg.from) * FOLDED : into * perMinute);
        };
    }

    /* The strip runs over the working day, 08 to 18, widened to take in
     * every timed event and, on today, the current time. */
    _updateStrip(timed) {
        if (timed.length === 0 || !this._settings.get_boolean('show-strip')) {
            this._strip.hide();
            return;
        }
        this._strip.show();
        const dayStart = this._start.getTime();
        const minutesOf = t => Math.max(0, Math.min(24 * 60, (t - dayStart) / MINUTE));
        const now = Date.now();
        const today = this._isToday();
        const pills = timed.map(event => ({
            event,
            from: minutesOf(event.date),
            to: minutesOf(event.end),
            color: this._colorOf(event),
            past: today && event.end.getTime() <= now,
        }));
        let first = Math.min(8 * 60, ...pills.map(p => p.from));
        let last = Math.max(18 * 60, ...pills.map(p => p.to));
        if (today) {
            first = Math.min(first, minutesOf(now));
            last = Math.max(last, minutesOf(now));
        }
        this._strip.setDay(pills, Math.floor(first / 60) * 60,
            Math.min(24 * 60, Math.ceil(last / 60) * 60), today ? minutesOf(now) : null, dayStart);
    }

    _block(event, styleClass) {
        const color = this._colorOf(event);
        const block = new St.Button({
            style_class: styleClass,
            style: `border-color: ${color}; background-color: ${withAlpha(color, 0.22)};`,
            can_focus: true,
            x_expand: true,
            // The text, over a progress fill on the current event
            child: new St.Widget({
                layout_manager: new Clutter.BinLayout(),
                x_expand: true,
                y_expand: true,
            }),
        });
        block._text = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.START,
        });
        block.child.add_child(block._text);
        block.child.clip_to_allocation = true;
        block.accessible_name = event.summary;
        block.connect('clicked', () => this._openCalendar(event));
        return block;
    }

    _add(actor, at) {
        actor._almanac = at;
        this._timeline.add_child(actor);
    }

    /* Opens GNOME Calendar on the event (or just opens the calendar app the
     * shell would, when it is another app or no event was clicked). GNOME
     * Calendar's --uuid takes "calendar:event[:recurrence]"; the shell's
     * event ids are the same three parts joined by newlines. */
    _openCalendar(event) {
        const app = this._shellSection?._calendarApp;
        if (!app)
            return;
        Main.overview.hide();
        Main.panel.closeCalendar();
        const context = global.create_app_launch_context(0, -1);
        try {
            if (event && app.get_id() === 'org.gnome.Calendar.desktop') {
                const uid = event.id.split('\n').filter(part => part !== '').join(':');
                const [, argv] = GLib.shell_parse_argv(app.get_commandline());
                const command = argv.filter(arg => !/^%[a-zA-Z]$/.test(arg))
                    .concat(['--uuid', uid])
                    .map(arg => GLib.shell_quote(arg)).join(' ');
                Gio.AppInfo.create_from_commandline(command, null,
                    Gio.AppInfoCreateFlags.SUPPORTS_STARTUP_NOTIFICATION).launch([], context);
            } else if (app.get_id() === 'org.gnome.Evolution.desktop') {
                app.launch_action('calendar', context);
            } else {
                app.launch([], context);
            }
        } catch (e) {
            console.warn(`Almanac: could not open the calendar: ${e.message}`);
        }
    }

    _onDestroy() {
        if (this._tick)
            GLib.source_remove(this._tick);
        this._tick = 0;
        if (this._scrollLater)
            GLib.source_remove(this._scrollLater);
        this._scrollLater = 0;
        this._settings.disconnect(this._settingsId);
        for (const id of this._sourceIds)
            this._source?.disconnect(id);
        this._sourceIds = [];
        this._colors.destroy();
    }
});

function label(text, styleClass, ellipsize = false) {
    const l = new St.Label({text, style_class: styleClass});
    if (ellipsize)
        l.clutter_text.ellipsize = 3; // Pango.EllipsizeMode.END
    else
        l.clutter_text.ellipsize = 0;
    return l;
}

function isMidnight(date) {
    return date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0;
}

function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function withAlpha(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// "50 min", "1 h 20 min", "3 h"
function span(_, ms) {
    const minutes = Math.max(1, Math.round(ms / MINUTE));
    if (minutes < 60)
        return _('%d min').format(minutes);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? _('%d h').format(h) : _('%d h %d min').format(h, m);
}
