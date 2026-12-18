# Other days than today: tomorrow (one event, no now line, no status),
# yesterday (only the trip, as an all-day event, day 1 of 3), and a day
# with nothing. Then a click on an event, with GNOME Calendar replaced by a
# stub that records its arguments.
sleep 6
menu=Main.panel.statusArea.dateMenu
show() {
    shell_eval "const t = $menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac')); JSON.stringify({title: t._title.text, count: t._count.text, strip: t._strip.visible ? [t._strip._from, t._strip._to, t._strip._now !== null, t._strip._lanes] : null, now: Boolean(t._nowLine), blocks: t._timeline.visible ? t._timeline.get_children().filter(c => c.accessible_name).map(b => b.accessible_name) : [], allDay: t._allDay.get_children().map(b => [b.accessible_name, b._text.get_children().map(l => l.text)]), placeholder: t._placeholder.visible})"
}
shell_eval "$menu.menu.open()" >/dev/null
sleep 4
shell_shot "$OUT/today.png"
for offset in 1 -1 5; do
    shell_eval "const d = new Date(); d.setDate(d.getDate() + $offset); $menu._calendar.setDate(d)" >/dev/null
    sleep 2
    echo "offset $offset"; show
    shell_shot "$OUT/day$offset.png"
done
