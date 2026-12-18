/* The colours of the user's calendars, as GNOME Calendar shows them.
 *
 * Evolution Data Server keeps every calendar as a "source" whose settings are
 * a key file; a calendar's colour is Color= in its [Calendar] group. The
 * source registry is on the session bus, so the colours are read there,
 * without the EDataServer introspection data (which GNOME does not install).
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const BUS_NAME = 'org.gnome.evolution.dataserver.Sources5';
const PATH = '/org/gnome/evolution/dataserver/SourceManager';
const SOURCE = 'org.gnome.evolution.dataserver.Source';

export class CalendarColors {
    constructor() {
        this._colors = new Map();     // source uid -> '#rrggbb'
        this._cancellable = new Gio.Cancellable();
    }

    /* Reads the colours again. True if any changed. Calendars come and go
     * rarely, so this runs when the clock menu opens, not on a signal. */
    async refresh() {
        let reply;
        try {
            reply = await Gio.DBus.session.call(BUS_NAME, PATH,
                'org.freedesktop.DBus.ObjectManager', 'GetManagedObjects',
                null, null, Gio.DBusCallFlags.NO_AUTO_START, -1, this._cancellable);
        } catch (e) {
            if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.debug(`Almanac: no calendar colours: ${e.message}`);
            return false;
        }
        const colors = new Map();
        const [objects] = reply.recursiveUnpack();
        for (const interfaces of Object.values(objects)) {
            const source = interfaces[SOURCE];
            if (!source?.UID || !source.Data)
                continue;
            const color = colorOf(source.Data);
            if (color)
                colors.set(source.UID, color);
        }
        const changed = colors.size !== this._colors.size ||
            [...colors].some(([uid, color]) => this._colors.get(uid) !== color);
        this._colors = colors;
        return changed;
    }

    // The colour of the calendar an event comes from, or null
    forEvent(event) {
        return this._colors.get(event.id.split('\n')[0]) ?? null;
    }

    destroy() {
        this._cancellable.cancel();
    }
}

function colorOf(data) {
    const file = new GLib.KeyFile();
    try {
        file.load_from_data(data, -1, GLib.KeyFileFlags.NONE);
        const color = file.get_string('Calendar', 'Color');
        return /^#[0-9a-fA-F]{6}$/.test(color) ? color : null;
    } catch {
        return null;
    }
}
