# A click on an event starts GNOME Calendar with --uuid and the event's
# id ("calendar:event", plus ":recurrence" for an occurrence). Run with
# ALMANAC_STUB_CALENDAR=1: the stand-in records the arguments instead.
sleep 8
menu=Main.panel.statusArea.dateMenu
shell_eval "$menu._eventsItem._calendarApp.get_commandline()" | grep -q calendar-stub \
    || { echo "FAIL: the stand-in calendar is not the default"; exit 1; }
for name in "Design review" "Stand-up" "Conference in Gothenburg"; do
    shell_eval "$menu.menu.open()" >/dev/null
    sleep 2
    shell_eval "const t = $menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac')); [...t._timeline, ...t._allDay].find(b => b.accessible_name === '$name').emit('clicked', 1); $menu.menu.isOpen"
    sleep 2
done
echo "args:"; cat "$SANDBOX/calendar-args"
