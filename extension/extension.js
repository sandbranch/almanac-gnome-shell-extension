/* Almanac: the clock menu's event list, as a timeline of the day, and the
 * month grid's dots as a mark per event.
 *
 * GNOME's own events section stays in place, hidden; Almanac sits beside it
 * in the clock menu and follows the same event source and the same selected
 * day. With both of Almanac's day views turned off, or Almanac disabled,
 * GNOME's list shows again.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {MonthMarks} from './marks.js';
import {DaySection} from './timeline.js';

export default class Almanac extends Extension {
    enable() {
        const dateMenu = Main.panel.statusArea.dateMenu;
        const events = dateMenu._eventsItem;
        this._events = events;

        this._settings = this.getSettings();
        this._section = new DaySection(this, dateMenu._displaysSection, this._settings);
        events.get_parent().insert_child_above(this._section, events);

        // Follow what the shell tells its own section: wrappers on this one
        // instance, deleted in disable() so the class's methods show again
        const section = this._section;
        events.setDate = function (date) {
            this.constructor.prototype.setDate.call(this, date);
            section.setDate(date);
        };
        events.setEventSource = function (source) {
            this.constructor.prototype.setEventSource.call(this, source);
            section.setEventSource(source, this);
        };

        if (dateMenu._eventSource)
            section.setEventSource(dateMenu._eventSource, events);
        section.setDate(events._startDate ?? new Date());

        // GNOME's section keeps its own visibility up to date: keep it
        // hidden while Almanac shows the day
        this._visibleId = events.connect('notify::visible', () => {
            if (events.visible && this._dayShown())
                events.hide();
        });
        this._dayIds = ['changed::show-strip', 'changed::show-timeline'].map(signal =>
            this._settings.connect(signal, () => this._syncDay()));
        this._syncDay();

        // The month grid: Almanac's marks in place of GNOME's dots
        this._calendar = dateMenu._calendar;
        this._marks = null;
        this._syncMarks();
        this._marksId = this._settings.connect('changed::month-marks', () => this._syncMarks());
        this._reloadedId = this._section.connect('reloaded', () => this._marks?.invalidate());

        this._openId = dateMenu.menu.connect('open-state-changed',
            (_menu, open) => section.setOpen(open));
        section.setOpen(dateMenu.menu.isOpen);
    }

    _dayShown() {
        return this._settings.get_boolean('show-strip') ||
            this._settings.get_boolean('show-timeline');
    }

    // Both day views off: GNOME's own list, with only the month grid changed
    _syncDay() {
        if (this._dayShown())
            this._events.hide();
        else
            this._events._sync();   // GNOME works out its own visibility
    }

    _syncMarks() {
        const on = this._settings.get_boolean('month-marks');
        if (on && !this._marks) {
            this._marks = new MonthMarks(this._section);
            this._calendar.add_effect_with_name('almanac-marks', this._marks);
            this._calendar.add_style_class_name('almanac-marks');
        } else if (!on && this._marks) {
            this._calendar.remove_effect(this._marks);
            this._calendar.remove_style_class_name('almanac-marks');
            this._marks = null;
        }
        this._calendar.queue_redraw();
    }

    disable() {
        this._settings.disconnect(this._marksId);
        for (const id of this._dayIds)
            this._settings.disconnect(id);
        if (this._marks) {
            this._calendar.remove_effect(this._marks);
            this._calendar.remove_style_class_name('almanac-marks');
            this._marks = null;
        }
        this._calendar = null;
        this._settings = null;
        this._section.disconnect(this._reloadedId);
        const events = this._events;
        events.disconnect(this._visibleId);
        Main.panel.statusArea.dateMenu.menu.disconnect(this._openId);
        delete events.setDate;
        delete events.setEventSource;
        this._section.destroy();
        this._section = null;
        events._sync();   // GNOME's section works out its own visibility again
        this._events = null;
    }
}
