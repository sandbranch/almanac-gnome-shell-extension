/* Almanac: the clock menu's event list, as a timeline of the day.
 *
 * GNOME's own events section stays in place, hidden; Almanac sits beside it
 * in the clock menu and follows the same event source and the same selected
 * day. Disabling Almanac shows GNOME's list again.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {DaySection} from './timeline.js';

export default class Almanac extends Extension {
    enable() {
        const dateMenu = Main.panel.statusArea.dateMenu;
        const events = dateMenu._eventsItem;
        this._events = events;

        this._section = new DaySection(this, dateMenu._displaysSection);
        events.get_parent().insert_child_above(this._section, events);

        // Follow what the shell tells its own section
        this._setDate = events.setDate;
        this._setEventSource = events.setEventSource;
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

        // GNOME's section keeps its own visibility up to date: keep it hidden
        this._wasVisible = events.visible;
        events.hide();
        this._visibleId = events.connect('notify::visible', () => {
            if (events.visible)
                events.hide();
        });

        this._openId = dateMenu.menu.connect('open-state-changed',
            (_menu, open) => section.setOpen(open));
        section.setOpen(dateMenu.menu.isOpen);
    }

    disable() {
        const events = this._events;
        events.disconnect(this._visibleId);
        Main.panel.statusArea.dateMenu.menu.disconnect(this._openId);
        delete events.setDate;
        delete events.setEventSource;
        this._section.destroy();
        this._section = null;
        events._sync();
        this._events = null;
    }
}
