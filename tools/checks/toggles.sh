# The day strip and hour timeline switches: two views of the day. The strip
# carries its own all-day bars; the ribbons go with the timeline. With no
# timeline a pill opens the event in GNOME Calendar (the menu closes). With
# both off, GNOME's own list is back and the month grid keeps its marks.
# (Wheel scrolling of the section is GNOME's own St.ScrollView, mouse
# scrolling on by default; the headless shell's virtual pointer does not
# reach the menu, so it is not checked here.)
sleep 6
menu=Main.panel.statusArea.dateMenu
shell_eval "$menu.menu.open()" >/dev/null
sleep 3
section="$menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac'))"
parts() {
    shell_eval "const t = $section; JSON.stringify({$1: {strip: t._strip.visible, bars: t._strip._bars.length, timeline: t._timeline.visible, ribbons: t._allDay.visible}})"
}
set_key() {
    gsettings --schemadir "$ROOT/extension/schemas" set org.gnome.shell.extensions.almanac "$1" "$2"
    sleep 1
}
parts both
set_key show-strip false; parts noStrip
set_key show-strip true; set_key show-timeline false; parts noTimeline
shell_eval "const t = $section; const p = t._strip._pills.find(p => p.event.summary === 'Lunch with Anna'); t._strip.emit('event-activated', p.event.id); $menu.menu.isOpen"
set_key show-timeline true
shell_eval "$menu.menu.open()" >/dev/null
sleep 1
off() {
    shell_eval "const t = $section; JSON.stringify({$1: {almanac: t.visible, gnome: $menu._eventsItem.visible, marks: Boolean($menu._calendar.get_effect('almanac-marks'))}})"
}
set_key show-strip false; set_key show-timeline false; off bothOff
set_key show-strip true; off stripBack
set_key show-timeline true
shell_log | grep -iE "almanac|JS ERROR" | grep -v "already installed" || true
