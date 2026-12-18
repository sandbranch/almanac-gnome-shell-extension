# Today, with the test calendar: the timeline, then GNOME's own list after
# disable, then Almanac again after enable. Screenshots to $OUT.
sleep 6
menu=Main.panel.statusArea.dateMenu
shell_eval "$menu.menu.open()" >/dev/null
sleep 6
sleep 1
shell_shot "$OUT/day.png"
shell_eval "const s = $menu._eventsItem; JSON.stringify({shellVisible: s.visible, almanac: s.get_parent().get_children().filter(c => c.has_style_class_name?.('almanac')).length})"
shell_eval "const t = $menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac')); JSON.stringify({strip: t._strip.visible ? [t._strip._from, t._strip._to, t._strip._now !== null, t._strip._lanes, t._strip._pills.map(p => p.event.summary + '@' + p.lane)] : null, title: t._title.text, count: t._count.text, blocks: t._timeline.get_children().filter(c => c instanceof imports.gi.St.Button).map(b => [b.accessible_name, b.x, b.y, b.width, b.height]), allDay: t._allDay.get_children().map(b => b.accessible_name)})"
shell_eval "$menu.menu.close()" >/dev/null
shell_eval "Main.extensionManager.disableExtension('$UUID')" >/dev/null
sleep 1
shell_eval "$menu.menu.open()" >/dev/null
sleep 2
shell_eval "const s = $menu._eventsItem; JSON.stringify({afterDisable: {shellVisible: s.visible, almanac: s.get_parent().get_children().filter(c => c.has_style_class_name?.('almanac')).length}})"
shell_shot "$OUT/disabled.png"
shell_eval "$menu.menu.close()" >/dev/null
shell_eval "Main.extensionManager.enableExtension('$UUID')" >/dev/null
sleep 1
shell_eval "$menu.menu.open()" >/dev/null
sleep 2
shell_eval "const s = $menu._eventsItem; JSON.stringify({afterEnable: {shellVisible: s.visible, almanac: s.get_parent().get_children().filter(c => c.has_style_class_name?.('almanac')).length}})"
shell_log | grep -iE "almanac|JS ERROR|TypeError|ReferenceError" || true
shell_eval "const a = Main.panel.statusArea.dateMenu._displaysSection.vadjustment; JSON.stringify({value: a.value, page: a.page_size, upper: a.upper})"
# A click on the budget call's pill scrolls the timeline to it and focuses it
shell_eval "$menu.menu.open()" >/dev/null
sleep 2
shell_eval "const t = $menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac')); const a = $menu._displaysSection.vadjustment; a.value = 0; const p = t._strip._pills.find(p => p.event.summary === 'Budget call'); const [sx, sy] = t._strip.get_transformed_position(); t._strip.emit('event-activated', p.event.id); JSON.stringify({pillBox: p.box.map(Math.round), focused: global.stage.key_focus?.accessible_name ?? null})"
sleep 1
shell_eval "JSON.stringify({scrolledTo: $menu._displaysSection.vadjustment.value})"
shell_shot "$OUT/strip-click.png"
# Colours: by event, every event on the day its own; by calendar, all the
# test calendar's one colour
colors() {
    shell_eval "const t = $menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac')); const c = [...t._eventColors.values()]; JSON.stringify({$1: {events: c.length, distinct: new Set(c).size}})"
}
colors byEvent
gsettings --schemadir "$ROOT/extension/schemas" set org.gnome.shell.extensions.almanac color-by calendar
sleep 1
colors byCalendar
gsettings --schemadir "$ROOT/extension/schemas" set org.gnome.shell.extensions.almanac color-by event
shell_log | grep -iE "almanac|JS ERROR" || true
# Month marks: on by default, off with the setting (and GNOME's dots back)
marks() {
    shell_eval "const c = $menu._calendar; JSON.stringify({$1: {effect: Boolean(c.get_effect('almanac-marks')), styled: c.has_style_class_name('almanac-marks')}})"
}
marks marksOn
gsettings --schemadir "$ROOT/extension/schemas" set org.gnome.shell.extensions.almanac month-marks false
sleep 1
marks marksOff
gsettings --schemadir "$ROOT/extension/schemas" set org.gnome.shell.extensions.almanac month-marks true
sleep 1
marks marksBack
shell_log | grep -iE "almanac|JS ERROR" || true
