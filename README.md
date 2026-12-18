# Almanac

Almanac turns the event list in GNOME's clock menu into a timeline of the day.

![The clock menu at 11:11 with Almanac: two all-day events on top, then the morning's events by the hour, a line at the current time across the budget call that is on, and a line saying it has 18 minutes left and lunch comes next.](docs/screenshot.png)

*The clock menu mid-morning, with a made-up calendar (from `make check`'s test calendar).*

The day you pick in the menu's calendar is laid out by the hour:

- Each event is drawn where it falls, in its calendar's colour. Events that
  overlap sit side by side.
- All-day events sit on top. An event that spans several days says which
  day of it this is ("day 2 of 3").
- On today, a line marks the current time. The event that is on fills from
  the left as it runs, and past events are dimmed.
- A line under the heading says what is on and what comes next: "Writing
  session, 40 min left · next: Dentist in 2 h".
- Two or more free hours in a row fold into one short row ("4 h free"), so
  a day with a morning meeting and an evening one still fits the menu.
- Click an event to open it in GNOME Calendar.

The events are GNOME's own: the same calendars, from the same source (Evolution
Data Server, which also serves GNOME Calendar and your online accounts), that
the clock menu already shows. Almanac only draws them differently. Turn it off
and GNOME's list is back.

Requires GNOME Shell 50.

## Install

From a checkout:

```sh
make install
gnome-extensions enable almanac@sandbranch.github.io
```

On Wayland, log out and back in afterwards: GNOME Shell loads an extension's
code once per session.

## Limitations

- A click on an event that repeats (a weekly meeting, say) opens GNOME
  Calendar on the month, without the event's card. Almanac passes GNOME
  Calendar the occurrence's id, in the form GNOME Calendar itself uses, but
  `gnome-calendar --uuid` finds only events that do not repeat (checked
  with GNOME Calendar 50.0).
- If your default calendar app is not GNOME Calendar, a click opens that app
  the way GNOME's own list does, not at the event.
- The colours are tuned for GNOME's dark shell theme.

## Development

`make check` runs Almanac in a headless nested GNOME Shell with a made-up
calendar around the current time, and checks the timeline, other days, and
what a click passes to GNOME Calendar. The nested shell has its own session
bus, runtime folder, settings and calendars: nothing in your session is
touched. Screenshots go to `OUT` (default `/tmp`).

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
