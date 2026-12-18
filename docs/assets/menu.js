/* GNOME's clock menu with Almanac in it, drawn in the browser: the month
 * grid with its marks, and the day section with the strip, the ribbons and
 * the timeline. A port of extension/timeline.js, strip.js and marks.js;
 * the colours and the all-day rule are the extension's own code, in lib/.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import {colorsFor, rgb, withAlpha} from './lib/colors.js';
import {DAY, MINUTE, MINUTES_IN_DAY, minutesInto, splitDay, startOfDay} from './lib/days.js';

// timeline.js
const HOUR_HEIGHT = 40;
const MIN_BLOCK = 22;
const GUTTER = 40;
const FOLDED = 24;
// strip.js
const PILL = 8;
const LANE_GAP = 2;
const MAX_LANES = 3;
const LABEL_GAP = 3;
const MAX_ALL_DAY = 3;
const ALL_DAY_GAP = 4;
const NOW = '#ff7b63';
// marks.js
const LINE = 2;
const ROW = 3;
const ROWS = 4;
const FIRST_ROW = 9;
const MAX_ALL_DAY_ROWS = 2;
const MEETING = 12;
const COLUMN_GAP = 3;
const SMALL = 5;
const SMALL_GAP = 2;

const el = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className)
        e.className = className;
    if (text !== undefined)
        e.textContent = text;
    return e;
};

const two = n => String(n).padStart(2, '0');
const time = d => `${two(d.getHours())}:${two(d.getMinutes())}`;
const monthName = d => d.toLocaleDateString('en-US', {month: 'long'});
const weekday = d => d.toLocaleDateString('en-US', {weekday: 'long'});

// "50 min", "1 h 20 min", "3 h"
function span(ms) {
    const minutes = Math.max(1, Math.round(ms / MINUTE));
    if (minutes < 60)
        return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

// The first day of the week where the visitor is (Monday where unknown)
function firstWeekday() {
    try {
        const locale = new Intl.Locale(navigator.language);
        const info = locale.getWeekInfo?.() ?? locale.weekInfo;
        if (info?.firstDay)
            return info.firstDay % 7;
    } catch {
        // an old browser: Monday
    }
    return 1;
}

export class ClockMenu {
    /* root: the menu element; calendar: {events, calendars}; settings:
     * {strip, timeline, byCalendar, marks}; onActivate(event, how): an
     * event was clicked (how: 'open'), or a pill whose block is hidden */
    constructor(root, calendar, settings, onActivate) {
        this.root = root;
        this.events = calendar.events;
        this.calendars = calendar.calendars;
        this.settings = settings;
        this.onActivate = onActivate;
        this.selected = startOfDay(new Date());
        this.month = new Date(this.selected.getFullYear(), this.selected.getMonth(), 1);
        this.weekStart = firstWeekday();
        this._calendarColors = {forEvent: e => this.calendars[e.calendar]?.color};
        this._build();
        new ResizeObserver(() => this.render()).observe(this.section);
        setInterval(() => this.render(), 30 * 1000);
    }

    getEvents(start, end) {
        return this.events.filter(e => e.date < end && e.end > start)
            .sort((a, b) => a.date - b.date);
    }

    _build() {
        const r = this.root;
        r.replaceChildren();
        this.head = el('div', 'menu-date');
        this.headDay = el('div', 'menu-weekday');
        this.headDate = el('div', 'menu-fulldate');
        this.head.append(this.headDay, this.headDate);

        const nav = el('div', 'cal-nav');
        const back = el('button', 'cal-arrow', '\u2039');
        back.type = 'button';
        back.setAttribute('aria-label', 'Previous month');
        const next = el('button', 'cal-arrow', '\u203a');
        next.type = 'button';
        next.setAttribute('aria-label', 'Next month');
        this.monthLabel = el('div', 'cal-month');
        back.onclick = () => this._moveMonth(-1);
        next.onclick = () => this._moveMonth(1);
        nav.append(back, this.monthLabel, next);

        this.grid = el('div', 'cal-grid');
        this.grid.setAttribute('role', 'grid');

        this.section = el('div', 'almanac');
        const header = el('button', 'almanac-header');
        header.type = 'button';
        this.title = el('span', 'almanac-title');
        this.count = el('span', 'almanac-count');
        header.append(this.title, this.count);
        header.onclick = () => this.onActivate(null, 'open');
        this.strip = el('canvas', 'almanac-strip');
        this.strip.addEventListener('click', e => this._stripClick(e));
        this.allDay = el('div', 'almanac-all-day');
        this.timeline = el('div', 'almanac-timeline');
        this.placeholder = el('div', 'almanac-placeholder', 'No Events');
        // GNOME's own list, for when both of Almanac's views are off
        this.gnomeList = el('div', 'gnome-list');
        this.section.append(header, this.strip, this.allDay, this.timeline, this.placeholder, this.gnomeList);

        const clocks = el('div', 'menu-extra', 'Add World Clocks\u2026');
        const weather = el('div', 'menu-extra', 'Select Weather Location\u2026');
        // Like GNOME's, the part under the calendar scrolls when the menu
        // would not fit the screen
        this.displays = el('div', 'menu-displays');
        this.displays.append(this.section, clocks, weather);
        r.append(this.head, nav, this.grid, this.displays);
    }

    _moveMonth(by) {
        this.month = new Date(this.month.getFullYear(), this.month.getMonth() + by, 1);
        this.render();
    }

    select(date) {
        this.selected = startOfDay(date);
        if (this.selected.getMonth() !== this.month.getMonth() ||
            this.selected.getFullYear() !== this.month.getFullYear())
            this.month = new Date(this.selected.getFullYear(), this.selected.getMonth(), 1);
        this.render();
    }

    render() {
        const today = startOfDay(new Date());
        this.headDay.textContent = weekday(today);
        this.headDate.textContent = `${monthName(today)} ${today.getDate()} ${today.getFullYear()}`;
        this.monthLabel.textContent = this.month.getFullYear() === today.getFullYear()
            ? monthName(this.month) : `${monthName(this.month)} ${this.month.getFullYear()}`;
        this._renderGrid(today);
        this._renderDay();
        // On opening a day, the current time goes to the middle of what
        // shows, as Almanac does when the menu opens (not on the
        // minute's redraw, which would undo the visitor's scrolling)
        if (this._shown !== this.selected.getTime()) {
            this._shown = this.selected.getTime();
            if (this.nowLine)
                this._scrollTo(this.nowLine, false);
            else
                this.displays.scrollTop = 0;
        }
    }

    // Puts a node in the middle of the scrolling part
    _scrollTo(node, animate) {
        const view = this.displays;
        const y = node.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop;
        view.scrollTo({
            top: Math.max(0, y + node.offsetHeight / 2 - view.clientHeight / 2),
            behavior: animate ? 'smooth' : 'instant',
        });
    }

    // ---- The month grid (marks.js) ----

    _renderGrid(today) {
        const g = this.grid;
        g.replaceChildren();
        g.classList.toggle('marked', this.settings.marks);
        const first = new Date(this.month);
        const offset = (first.getDay() - this.weekStart + 7) % 7;
        const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
        for (let i = 0; i < 7; i++) {
            const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
            g.append(el('div', 'cal-weekday', d.toLocaleDateString('en-US', {weekday: 'narrow'})));
        }
        for (let i = 0; i < 42; i++) {
            const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
            const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
            const button = el('button', 'cal-day');
            button.type = 'button';
            button.append(el('span', 'cal-number', two(day.getDate())));
            const weekend = day.getDay() === 0 || day.getDay() === 6;
            const other = day.getMonth() !== this.month.getMonth();
            if (weekend)
                button.classList.add('weekend');
            if (other)
                button.classList.add('other-month');
            if (day.getTime() === today.getTime())
                button.classList.add('today');
            if (day.getTime() === this.selected.getTime())
                button.classList.add('selected');
            button.setAttribute('aria-label', day.toDateString());
            button.onclick = () => this.select(day);
            const events = this.getEvents(day, end);
            if (events.length > 0) {
                if (this.settings.marks)
                    button.append(this._marks(day, end, events, i % 7, other));
                else
                    button.append(el('span', 'cal-dot'));
            }
            g.append(button);
        }
    }

    // In a cell of the grid: all-day lines, then a dash per meeting
    _marks(start, end, events, column, other) {
        const box = el('span', 'marks');
        const {allDay, timed} = splitDay(events, start, end);
        const colors = colorsFor(events, this.settings.byCalendar, this._calendarColors);
        box.style.opacity = other ? 0.4 : 1;
        const line = (event, left, width, row) => {
            const m = el('i');
            m.style.background = colors.get(event.id);
            m.style.left = `calc(${left})`;
            m.style.width = `calc(${width})`;
            m.style.bottom = `${FIRST_ROW - LINE - row * ROW}px`;
            box.append(m);
        };
        const lanes = Math.min(MAX_ALL_DAY_ROWS, allDay.length);
        for (let row = 0; row < lanes; row++) {
            const event = allDay[row];
            // Joined to the next and previous day, within the week's row
            const left = event.date < start && column > 0 ? '0%' : '4px';
            const right = event.end > end && column < 6 ? '0%' : '4px';
            line(event, left, `100% - ${left} - ${right}`, row);
        }
        const rows = ROWS - lanes;
        const twoColumns = timed.length > rows;
        const perColumn = timed.length > 2 * rows ? rows - 1 : rows;
        const own = timed.slice(0, twoColumns ? 2 * perColumn : rows);
        own.forEach((event, i) => {
            const left = twoColumns
                ? (Math.floor(i / perColumn) === 0 ? `50% - ${COLUMN_GAP / 2 + MEETING}px` : `50% + ${COLUMN_GAP / 2}px`)
                : `50% - ${MEETING / 2}px`;
            line(event, left, `${MEETING}px`, lanes + i % perColumn);
        });
        const shared = timed.slice(own.length).slice(0, 5);
        const width = shared.length * SMALL + (shared.length - 1) * SMALL_GAP;
        shared.forEach((event, i) => {
            line(event, `50% - ${width / 2}px + ${i * (SMALL + SMALL_GAP)}px`, `${SMALL}px`, ROWS - 1);
        });
        return box;
    }

    // ---- The day section (timeline.js) ----

    _isToday(start, end) {
        const now = Date.now();
        return start.getTime() <= now && now < end.getTime();
    }

    _renderDay() {
        const start = this.selected;
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
        const events = this.getEvents(start, end);
        const {allDay, timed} = splitDay(events, start, end);
        this.colors = colorsFor(events, this.settings.byCalendar, this._calendarColors);
        this.blocks = new Map();
        const gnome = !this.settings.strip && !this.settings.timeline;
        this.section.classList.toggle('gnome', gnome);
        this._fillGnomeList(gnome ? events : null, start, end);
        this._title(start, end, events.length);
        this._fillAllDay(allDay, start, end);
        this._fillTimeline(timed, start, end);
        this._drawStrip(timed, allDay, start, end);
        this.placeholder.hidden = events.length > 0 || gnome;
    }

    /* GNOME Shell 50's list (dateMenu.js EventsSection): each event's title
     * over its time, "All Day", the dates of one over several days, or the
     * start and end. */
    _fillGnomeList(events, start, end) {
        const list = this.gnomeList;
        list.replaceChildren();
        list.hidden = events === null;
        if (events === null)
            return;
        const date = d => `${two(d.getMonth() + 1)}/${two(d.getDate())}`;
        for (const event of events) {
            let when;
            if (event.date.getTime() === start.getTime() && event.end.getTime() === end.getTime()) {
                when = 'All Day';
            } else if (event.date < start || event.end > end) {
                const midnight = d => d.getHours() === 0 && d.getMinutes() === 0;
                const last = midnight(event.end) ? new Date(event.end - DAY) : event.end;
                when = midnight(event.date) && midnight(event.end)
                    ? `${date(event.date)} - ${date(last)}`
                    : `${date(event.date)} ${time(event.date)} - ${date(last)} ${time(event.end)}`;
            } else {
                when = `${time(event.date)} - ${time(event.end)}`;
            }
            const row = el('div', 'gnome-event');
            row.append(el('div', 'gnome-summary', event.summary), el('div', 'gnome-time', when));
            list.append(row);
        }
        if (events.length === 0)
            list.append(el('div', 'almanac-placeholder', 'No Events'));
    }

    _title(start, end, count) {
        const now = new Date();
        let title;
        if (this._isToday(start, end))
            title = 'Today';
        else if (end <= now && now - end < DAY)
            title = 'Yesterday';
        else if (start > now && start - now <= DAY)
            title = 'Tomorrow';
        else
            title = `${this.section.classList.contains('gnome') ? '' : `${weekday(start)}, `}${monthName(start)} ${start.getDate()}` +
                (start.getFullYear() === now.getFullYear() ? '' : ` ${start.getFullYear()}`);
        this.title.textContent = title;
        this.count.textContent = count === 0 ? '' : `${count} event${count === 1 ? '' : 's'}`;
    }

    _fillAllDay(events, start, end) {
        const box = this.allDay;
        box.replaceChildren();
        box.hidden = events.length === 0 || !this.settings.timeline;
        if (box.hidden)
            return;
        const width = box.clientWidth || this.section.clientWidth - 24;
        for (const event of events) {
            const fromBefore = event.date < start;
            const continues = event.end > end;
            const days = Math.round((startOfDay(event.end) - startOfDay(event.date)) / DAY);
            const day = Math.round((start - startOfDay(event.date)) / DAY) + 1;
            box.append(this._ribbon(event, fromBefore, continues, days > 1 ? `day ${day} of ${days}` : null, width));
        }
    }

    _ribbon(event, fromBefore, continues, note, w) {
        const color = this.colors.get(event.id);
        const button = el('button', 'almanac-ribbon');
        button.type = 'button';
        const h = 20;
        const d = Math.min(h / 2, 7);
        const r = 4;
        // The same path as the extension draws with cairo
        let path = `M${fromBefore ? 0.5 : r} 0.5`;
        path += continues
            ? ` L${w - d} 0.5 L${w - 0.5} ${h / 2} L${w - d} ${h - 0.5}`
            : ` L${w - r} 0.5 A${r - 0.5} ${r - 0.5} 0 0 1 ${w - 0.5} ${r} L${w - 0.5} ${h - r} A${r - 0.5} ${r - 0.5} 0 0 1 ${w - r} ${h - 0.5}`;
        path += fromBefore
            ? ` L0.5 ${h - 0.5} L${d} ${h / 2} Z`
            : ` L${r} ${h - 0.5} A${r - 0.5} ${r - 0.5} 0 0 1 0.5 ${h - r} L0.5 ${r} A${r - 0.5} ${r - 0.5} 0 0 1 ${r} 0.5 Z`;
        const [red, green, blue] = rgb(color).map(c => Math.round(c * 255));
        button.style.setProperty('--fill', `rgba(${red}, ${green}, ${blue}, 0.32)`);
        button.style.setProperty('--fill-lift', `rgba(${red}, ${green}, ${blue}, 0.42)`);
        button.innerHTML = `<svg width="${w}" height="${h}" aria-hidden="true"><path d="${path}" stroke="rgba(${red}, ${green}, ${blue}, 0.9)"/></svg>`;
        const text = el('span', 'almanac-ribbon-text');
        text.style.paddingLeft = `${fromBefore ? 12 : 7}px`;
        text.style.paddingRight = `${continues ? 12 : 7}px`;
        text.append(el('span', 'almanac-summary', event.summary));
        if (note)
            text.append(el('span', 'almanac-time', note));
        button.append(text);
        button.setAttribute('aria-label', event.summary);
        button.onclick = () => this.onActivate(event, 'open');
        return button;
    }

    _fillTimeline(events, start, end) {
        const t = this.timeline;
        t.replaceChildren();
        this.nowLine = null;
        t.hidden = events.length === 0 || !this.settings.timeline;
        if (t.hidden)
            return;
        const dayStart = start.getTime();
        const minutesOf = time => minutesInto(dayStart, time);
        const now = Date.now();
        const today = this._isToday(start, end);

        let first = Math.min(...events.map(e => minutesOf(e.date)));
        let last = Math.max(...events.map(e => minutesOf(e.end)));
        if (today) {
            first = Math.min(first, minutesOf(now));
            last = Math.max(last, minutesOf(now));
        }
        const top = Math.floor(first / 60) * 60;
        const bottom = Math.min(MINUTES_IN_DAY, Math.max(top + 120, Math.ceil(last / 60) * 60));
        const minBlock = MIN_BLOCK * 60 / HOUR_HEIGHT;
        const {y, segments, height} = foldFreeTime(events.map(e => [minutesOf(e.date),
            Math.max(minutesOf(e.end), minutesOf(e.date) + minBlock)]),
        today ? minutesOf(now) : null, top, bottom);
        t.style.height = `${Math.ceil(height) + 1}px`;
        const add = (node, x, top_, width, height_) => {
            node.style.left = typeof x === 'number' ? `${x}px` : x;
            node.style.top = `${top_}px`;
            if (width !== undefined)
                node.style.width = width;
            if (height_ !== undefined)
                node.style.height = `${height_}px`;
            t.append(node);
        };

        for (const seg of segments) {
            if (seg.folded) {
                const free = el('div', 'almanac-free', `${span((seg.to - seg.from) * MINUTE)} free`);
                add(free, GUTTER, seg.y + 2, `calc(100% - ${GUTTER}px)`, FOLDED - 4);
                continue;
            }
            for (let m = seg.from; m <= seg.to; m += 60) {
                add(el('div', 'almanac-hour', m === MINUTES_IN_DAY ? '24' : two(Math.floor(m / 60))),
                    0, Math.max(0, y(m) - 7), `${GUTTER - 6}px`);
                add(el('div', 'almanac-hour-line'), GUTTER, y(m), `calc(100% - ${GUTTER}px)`, 1);
            }
        }

        // Overlapping events share the width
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
            let column = ends.findIndex(e => e <= p.from);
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
            const color = this.colors.get(event.id);
            const block = el('button', 'almanac-event');
            block.type = 'button';
            block.style.borderColor = color;
            block.style.background = withAlpha(color, 0.22);
            const tall = y(p.to) - y(p.from) >= 38;
            if (tall) {
                block.append(el('span', 'almanac-summary', event.summary));
                block.append(el('span', 'almanac-time', `${time(event.date)} \u2192 ${time(event.end)}`));
            } else {
                const line = el('span', 'almanac-line');
                line.append(el('span', 'almanac-summary', event.summary),
                    el('span', 'almanac-time almanac-inline-time', time(event.date)));
                block.append(line);
            }
            if (today && event.end.getTime() <= now)
                block.classList.add('past');
            block.setAttribute('aria-label', `${event.summary}, ${time(event.date)} to ${time(event.end)}`);
            block.onclick = () => this.onActivate(event, 'open');
            const lane = `(100% - ${GUTTER}px)`;
            const y0 = Math.round(y(p.from));
            const y1 = Math.round(y(p.to));
            add(block, `calc(${GUTTER}px + ${lane} * ${p.column / p.columns})`, y0 + 1,
                `calc(${lane} / ${p.columns} - 2px)`, Math.max(1, y1 - y0 - 2));
            this.blocks.set(event.id, block);
        }

        if (today) {
            const nowLine = el('div', 'almanac-now');
            nowLine.append(el('span', 'almanac-now-dot'), el('span', 'almanac-now-line'));
            add(nowLine, GUTTER - 4, Math.round(y(minutesOf(now))) - 4, `calc(100% - ${GUTTER - 4}px)`);
            this.nowLine = nowLine;
        }
    }

    // ---- The strip (strip.js) ----

    _drawStrip(timed, allDay, start, end) {
        const c = this.strip;
        c.hidden = timed.length + allDay.length === 0 || !this.settings.strip;
        this.pills = [];
        this.bars = [];
        if (c.hidden)
            return;
        const dayStart = start.getTime();
        const minutesOf = time => minutesInto(dayStart, time);
        const now = Date.now();
        const today = this._isToday(start, end);

        const pills = timed.map(event => ({
            event,
            from: minutesOf(event.date),
            to: minutesOf(event.end),
            color: this.colors.get(event.id),
            past: today && event.end.getTime() <= now,
        }));
        let first = Math.min(8 * 60, ...pills.map(p => p.from));
        let last = Math.max(18 * 60, ...pills.map(p => p.to));
        if (today) {
            first = Math.min(first, minutesOf(now));
            last = Math.max(last, minutesOf(now));
        }
        const from = Math.floor(first / 60) * 60;
        const to = Math.min(MINUTES_IN_DAY, Math.ceil(last / 60) * 60);
        const nowAt = today ? minutesOf(now) : null;

        const laneEnds = [];
        this.pills = pills.slice().sort((a, b) => a.from - b.from).map(p => {
            let lane = laneEnds.findIndex(e => e <= p.from);
            if (lane < 0) {
                lane = laneEnds.length;
                laneEnds.push(p.to);
            } else {
                laneEnds[lane] = p.to;
            }
            return {...p, lane: Math.min(lane, MAX_LANES - 1)};
        });
        const laneCount = Math.max(1, Math.min(MAX_LANES, laneEnds.length));
        this.bars = allDay.slice(0, MAX_ALL_DAY).map(event => ({
            event,
            color: this.colors.get(event.id),
            fromBefore: event.date < start,
            continues: event.end > end,
        }));

        const style = getComputedStyle(c);
        const fontSize = parseFloat(style.fontSize) * 0.7;
        const lanesHeight = laneCount * PILL + (laneCount - 1) * LANE_GAP;
        const barsHeight = this.bars.length === 0 ? 0
            : this.bars.length * PILL + (this.bars.length - 1) * LANE_GAP + ALL_DAY_GAP;
        const height = Math.ceil(barsHeight + lanesHeight + LABEL_GAP + fontSize * 1.6 + 6);
        const width = c.clientWidth || this.section.clientWidth - 24;
        const ratio = devicePixelRatio || 1;
        c.width = Math.round(width * ratio);
        c.height = Math.round(height * ratio);
        c.style.height = `${height}px`;
        const cr = c.getContext('2d');
        cr.scale(ratio, ratio);
        const ink = style.color.match(/\d+(\.\d+)?/g).slice(0, 3).join(', ');
        const pad = 4;
        const x = m => pad + (m - from) / Math.max(1, to - from) * (width - 2 * pad);

        this.bars.forEach((bar, i) => {
            const y0 = 3 + i * (PILL + LANE_GAP);
            cr.fillStyle = bar.color;
            barPath(cr, x(from), y0, x(to) - x(from), PILL, bar.fromBefore, bar.continues);
            cr.fill();
            bar.box = [x(from), y0, x(to), y0 + PILL];
        });
        const top = 3 + barsHeight;
        const mid = top + lanesHeight / 2;

        cr.strokeStyle = `rgba(${ink}, 0.25)`;
        cr.lineWidth = 2;
        cr.beginPath();
        cr.moveTo(x(from), mid);
        cr.lineTo(x(to), mid);
        cr.stroke();
        cr.lineWidth = 1;
        cr.beginPath();
        for (let m = Math.ceil(from / 60) * 60; m <= to; m += 60) {
            const tx = Math.round(x(m)) + 0.5;
            cr.moveTo(tx, mid - 2);
            cr.lineTo(tx, mid + 2);
        }
        cr.stroke();

        for (const p of this.pills) {
            const x0 = x(p.from);
            const x1 = Math.max(x0 + PILL, x(p.to));
            const y0 = top + p.lane * (PILL + LANE_GAP);
            cr.globalAlpha = p.past ? 0.45 : 1;
            cr.fillStyle = p.color;
            cr.beginPath();
            cr.roundRect(x0, y0, x1 - x0, PILL, PILL / 2);
            cr.fill();
            p.box = [x0, y0, x1, y0 + PILL];
        }
        cr.globalAlpha = 1;

        if (nowAt !== null) {
            const nx = Math.round(x(nowAt)) + 0.5;
            cr.strokeStyle = NOW;
            cr.lineWidth = 2;
            cr.beginPath();
            cr.moveTo(nx, top - 3);
            cr.lineTo(nx, top + lanesHeight + 3);
            cr.stroke();
        }

        const hours = [...new Set([from, Math.round((from + to) / 120) * 60, to])];
        cr.font = `${fontSize}px ${style.fontFamily}`;
        cr.fillStyle = `rgba(${ink}, 0.6)`;
        cr.textBaseline = 'top';
        hours.forEach((m, i) => {
            const label = m === MINUTES_IN_DAY ? '24' : `${two(Math.floor(m / 60))}:${two(m % 60)}`;
            cr.textAlign = i === 0 ? 'left' : i === hours.length - 1 ? 'right' : 'center';
            cr.fillText(label, x(m), top + lanesHeight + LABEL_GAP + 1);
        });
    }

    _stripClick(e) {
        const rect = this.strip.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        let best = null;
        let bestDistance = 6;
        for (const p of [...this.pills, ...this.bars]) {
            if (!p.box)
                continue;
            const [x0, y0, x1, y1] = p.box;
            const dx = px < x0 ? x0 - px : px > x1 ? px - x1 : 0;
            const dy = py < y0 ? y0 - py : py > y1 ? py - y1 : 0;
            const distance = Math.hypot(dx, dy);
            if (distance < bestDistance) {
                best = p;
                bestDistance = distance;
            }
        }
        if (!best)
            return;
        const block = this.blocks.get(best.event.id);
        if (block) {
            block.focus({preventScroll: true});
            this._scrollTo(block, true);
        } else {
            this.onActivate(best.event, 'open');
        }
    }
}

// timeline.js _foldFreeTime, without the instance state
function foldFreeTime(spans, now, top, bottom) {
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
    return {
        segments,
        height: y,
        y: minute => {
            const seg = segments.find(s => minute <= s.to) ?? segments[segments.length - 1];
            const into = Math.min(Math.max(minute, seg.from), seg.to) - seg.from;
            return seg.y + (seg.folded ? into / (seg.to - seg.from) * FOLDED : into * perMinute);
        },
    };
}

// strip.js barPath
function barPath(cr, x, y, w, h, fromBefore, continues) {
    const r = h / 2;
    const d = h / 2;
    cr.beginPath();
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
