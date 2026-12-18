# Today, with the test calendar: the timeline, then GNOME's own list after
# disable, then Almanac again after enable. Screenshots to $OUT.
sleep 6
menu=Main.panel.statusArea.dateMenu
shell_eval "$menu.menu.open()" >/dev/null
sleep 6
sleep 1
shell_shot "$OUT/day.png"
shell_eval "const s = $menu._eventsItem; JSON.stringify({shellVisible: s.visible, almanac: s.get_parent().get_children().filter(c => c.has_style_class_name?.('almanac')).length})"
shell_eval "const t = $menu._eventsItem.get_parent().get_children().find(c => c.has_style_class_name?.('almanac')); JSON.stringify({status: t._status.text, title: t._title.text, count: t._count.text, blocks: t._timeline.get_children().filter(c => c instanceof imports.gi.St.Button).map(b => [b.accessible_name, b.x, b.y, b.width, b.height]), allDay: t._allDay.get_children().map(b => b.accessible_name)})"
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
