# The README's screenshot: the clock menu mid-morning. Run as
#   TZ=America/Los_Angeles tools/make-test-calendar build/shot.ics --no-now
#   ALMANAC_TZ=America/Los_Angeles ALMANAC_MONITOR=1920x1080 \
#       ALMANAC_ICS=build/shot.ics OUT=build tools/try-shell tools/checks/screenshot.sh
# with a zone where it is mid-morning now, then crop the menu's right column
# out of $OUT/screenshot-full.png (its box is printed).
sleep 8
shell_eval "Main.panel.statusArea.dateMenu.menu.open()" >/dev/null
sleep 5
shell_shot "$OUT/screenshot-full.png"
shell_eval "const b = Main.panel.statusArea.dateMenu.menu.box; const [x, y] = b.get_transformed_position(); JSON.stringify([x, y, b.width, b.height])"
