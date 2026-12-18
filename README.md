# Almanac

Almanac turns the event list in GNOME's clock menu into a timeline of the day.
**[Try it in your browser](https://sandbranch.github.io/almanac-gnome-shell-extension/)**.

![The clock menu mid-morning with Almanac: in the month grid, each day's meetings as coloured dashes one under the other, and a blue bar joining the three days of a conference; below, a strip with the two all-day events as bars over the day's events as coloured pills, two all-day ribbons (the conference's with a notch on the left and a point on the right, as it runs from yesterday into tomorrow), then the morning's events by the hour, each in its own colour, with a line at the current time.](docs/screenshot.png)

*The clock menu mid-morning, with a made-up calendar (from `make check`'s test calendar).*

The day you pick in the menu's calendar is shown in two views, a compact
one and a detailed one. Both are on by default; either can be turned off,
or both, for GNOME's own list with only the month grid changed (see
Preferences).

The compact view, the day strip, shows the whole day at a glance under the
heading: each event a pill in its colour, on a line from 08:00 to 18:00
(wider if the day is), with a mark at the current time. All-day events are
bars across the strip above the pills, shaped like the ribbons below: a
notch on the left where one goes on from the day before, a point on the
right where it goes on into the next. Click a pill to scroll the timeline
to that event, or, with no timeline, to open it in GNOME Calendar.

The detailed view lays the day out by the hour:

- Each event is drawn where it falls, in its own colour. Events that overlap
  sit side by side. An event keeps its colour from day to day, and a
  meeting that repeats has one colour every day. (Or colour events by
  calendar, as GNOME Calendar does: see Preferences.)
- All-day events sit on top as thin ribbons, one line each. One that began
  on an earlier day has a notch on its left end, one that goes on after
  this day a point on its right end, and it says which day of it this is
  ("day 2 of 3").
- On today, a line marks the current time, and past events are dimmed.
- Two or more free hours in a row fold into one short row ("4 h free"), so
  a day with a morning meeting and an evening one still fits the menu.
- Click an event to open it in GNOME Calendar.

The month grid above changes too: instead of one dot under a day with
events, the day gets thin rows in its events' colours. All-day events come
first, as lines, and one over several days runs on from day to day as one
bar. Then each meeting gets a dash, one under the other, in one column and
then in two, so a busy day shows as busy at a glance.

## Preferences

- **Day strip** and **Hour timeline:** the compact and the detailed view;
  turn either off. The all-day bars go with the strip, the all-day ribbons
  with the timeline. Turn both off and GNOME's own event list is back, for
  when you only want the month grid's marks.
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

One line in a terminal (installs the latest release for you alone, no
password; it's [a short script](docs/install.sh)):

```sh
curl -fsSL https://sandbranch.github.io/almanac-gnome-shell-extension/install.sh | sh
```

Or download the `.deb` from the
[latest release](https://github.com/sandbranch/almanac-gnome-shell-extension/releases/latest)
and `sudo apt install ./gnome-shell-extension-almanac_*_all.deb`.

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

The web page in `docs/` runs the extension's own `colors.js` and `days.js`
from `docs/assets/lib/`; `make site` copies them over after a change, and
`make check` stops if they differ.

`make check` runs Almanac in a headless nested GNOME Shell with a made-up
calendar around the current time, and checks the timeline, other days, and
what a click passes to GNOME Calendar. The nested shell has its own session
bus, runtime folder, settings and calendars: nothing in your session is
touched. Screenshots go to `OUT` (default `/tmp`).

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
