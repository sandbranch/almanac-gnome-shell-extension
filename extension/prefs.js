/* Almanac's preferences: what shows of the day, what colours the events,
 * and the month grid's marks.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const CHOICES = ['event', 'calendar'];

export default class AlmanacPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        // The day: at least one of the strip and the timeline stays on, so
        // the switch of the last one on is greyed out
        const day = new Adw.PreferencesGroup({title: _('The day')});
        const strip = new Adw.SwitchRow({
            title: _('Day strip'),
            subtitle: _('Compact: the whole day on one line, each event a pill'),
        });
        const timeline = new Adw.SwitchRow({
            title: _('Hour timeline'),
            subtitle: _('Detailed: the events laid out by the hour'),
        });
        settings.bind('show-strip', strip, 'active', Gio.SettingsBindFlags.DEFAULT);
        settings.bind('show-timeline', timeline, 'active', Gio.SettingsBindFlags.DEFAULT);
        const syncDay = () => {
            strip.sensitive = !strip.active || timeline.active;
            timeline.sensitive = !timeline.active || strip.active;
        };
        const stripId = strip.connect('notify::active', syncDay);
        const timelineId = timeline.connect('notify::active', syncDay);
        syncDay();
        day.add(strip);
        day.add(timeline);
        page.add(day);

        const group = new Adw.PreferencesGroup({title: _('Colours')});
        const row = new Adw.ComboRow({
            title: _('Colour events by'),
            subtitle: _('Each event its own colour, or the colour of its calendar'),
            model: Gtk.StringList.new([_('Event'), _('Calendar')]),
        });
        row.selected = Math.max(0, CHOICES.indexOf(settings.get_string('color-by')));
        const rowId = row.connect('notify::selected', () =>
            settings.set_string('color-by', CHOICES[row.selected]));
        const settingsId = settings.connect('changed::color-by', () => {
            const selected = Math.max(0, CHOICES.indexOf(settings.get_string('color-by')));
            if (row.selected !== selected)
                row.selected = selected;
        });
        window.connect('close-request', () => {
            settings.disconnect(settingsId);
            row.disconnect(rowId);
            strip.disconnect(stripId);
            timeline.disconnect(timelineId);
            return false;
        });
        group.add(row);
        page.add(group);

        const grid = new Adw.PreferencesGroup({title: _('Month grid')});
        const marks = new Adw.SwitchRow({
            title: _('Show each day\'s events'),
            subtitle: _('A line per all-day event and a dash per meeting, instead of one dot'),
        });
        settings.bind('month-marks', marks, 'active', Gio.SettingsBindFlags.DEFAULT);
        grid.add(marks);
        page.add(grid);
        window.add(page);
    }
}
