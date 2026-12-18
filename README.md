# Almanac

Almanac turns the event list in GNOME's clock menu into a timeline of the day.

![The clock menu mid-morning with Almanac: in the month grid, coloured dashes under each day with events and a blue bar joining the three days of a conference; below, a strip with the day's events as coloured pills, two all-day ribbons (the conference's with a notch on the left and a point on the right, as it runs from yesterday into tomorrow), then the morning's events by the hour, each in its own colour, with a line at the current time.](docs/screenshot.png)

*The clock menu mid-morning, with a made-up calendar (from `make check`'s test calendar).*

The day you pick in the menu's calendar is laid out by the hour:

- Each event is drawn where it falls, in its own colour. Events that overlap
  sit side by side. An event keeps its colour from day to day, and a
  meeting that repeats has one colour every day. (Or colour events by
  calendar, as GNOME Calendar does: see Preferences.)
- All-day events sit on top as thin ribbons, one line each. One that began
  on an earlier day has a notch on its left end, one that goes on after
  this day a point on its right end, and it says which day of it this is
  ("day 2 of 3").
- On today, a line marks the current time. The event that is on fills from
  the left as it runs, and past events are dimmed.
- A strip under the heading shows the whole day at a glance: each event a
  pill in its calendar's colour, on a line from 08:00 to 18:00 (wider if the
  day is), with a mark at the current time. Click a pill to scroll the
  timeline to that event.
- Two or more free hours in a row fold into one short row ("4 h free"), so
  a day with a morning meeting and an evening one still fits the menu.
- Click an event to open it in GNOME Calendar.

The month grid above changes too: instead of one dot under a day with
events, each event gets a short dash in its colour, so a busy day shows as
busy at a glance, and an all-day event gets a thin line along the bottom.
An event over several days runs on from day to day as one bar.

## Preferences

- **Day strip** and **Hour timeline:** turn either off. One of them always
  stays on.
- **Colour events by:** each event its own colour (the default), or the
  colour of its calendar.
- **Month grid: show each day's events:** the dashes and bars, or GNOME's
  dots.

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
- If no calendar is set up yet, Almanac says "No Events", where GNOME's own
  list disappears.

## Development

`make check` runs Almanac in a headless nested GNOME Shell with a made-up
calendar around the current time, and checks the timeline, other days, and
what a click passes to GNOME Calendar. The nested shell has its own session
bus, runtime folder, settings and calendars: nothing in your session is
touched. Screenshots go to `OUT` (default `/tmp`).

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
