/* The page around the menu: a made-up calendar around the visitor's own
 * today, the preferences window, and the copy buttons.
 *
 * Copyright 2026 David
 * SPDX-License-Identifier: GPL-3.0-or-later */

import {ClockMenu} from './menu.js';

// ---- A made-up calendar ----

const calendars = {
    work: {name: 'Work', color: '#3584e4'},
    home: {name: 'Personal', color: '#2ec27e'},
    family: {name: 'Family', color: '#e66100'},
};

const today = new Date();
today.setHours(0, 0, 0, 0);
const at = (day, h = 0, m = 0) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + day, h, m);
const stamp = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

const events = [];
function add(calendar, uid, summary, date, end, recurrence = '') {
    events.push({id: `${calendar}\n${uid}\n${recurrence}`, calendar, summary, date, end});
}

// Today, the day the page opens on
add('work', 'review', 'Design review', at(0, 10), at(0, 11));
add('work', 'budget', 'Budget call', at(0, 10, 30), at(0, 11, 30));
add('home', 'lunch', 'Lunch with Anna', at(0, 12), at(0, 13));
add('work', 'writing', 'Writing session', at(0, 13, 30), at(0, 15));
add('home', 'climbing', 'Climbing', at(0, 18), at(0, 19, 30));
add('work', 'conference', 'Conference in Gothenburg', at(-1), at(2));
add('home', 'bins', 'Bin day', at(0), at(1));

// Further off
add('family', 'birthday', "Mum's birthday", at(6), at(7));
add('home', 'lisbon', 'Holiday in Lisbon', at(12), at(17));
add('work', 'offsite', 'Team offsite', at(-9), at(-7));
const busy = ['Planning', 'Hiring panel', '1:1 with Sam', 'Vendor call', 'Code review',
    'Roadmap', 'Retro', 'Board prep', 'Interview'];
busy.forEach((summary, i) => add('work', `busy-${i}`, summary, at(3, 9 + i), at(3, 9 + i, 45)));

// A stand-up every weekday, one series
for (let day = -70; day <= 70; day++) {
    const date = at(day, 9);
    if (date.getDay() !== 0 && date.getDay() !== 6)
        add('work', 'standup', 'Stand-up', date, at(day, 9, 15), stamp(date));
}

// A few events on the other days, the same ones on every visit
const pool = [
    ['work', 'Code review', 60], ['work', '1:1 with Sam', 30], ['work', 'Sprint demo', 60],
    ['work', 'Customer call', 45], ['work', 'Planning', 90], ['home', 'Dentist', 45],
    ['home', 'Yoga', 60], ['home', 'Coffee with Jo', 30], ['family', 'Piano lesson', 45],
    ['family', "Parents' evening", 60], ['home', 'Gym', 60], ['work', 'Workshop', 120],
];
for (let day = -70; day <= 70; day++) {
    if (Math.abs(day) <= 1 || day === 3)
        continue;
    let seed = ((stamp(at(day)) * 2654435761) >>> 0) || 1;
    const random = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
    const weekend = [0, 6].includes(at(day).getDay());
    const count = Math.floor(random() * (weekend ? 2 : 4));
    let hour = 10;
    for (let i = 0; i < count; i++) {
        const [calendar, summary, minutes] = pool[Math.floor(random() * pool.length)];
        hour += Math.floor(random() * 3);
        const half = random() < 0.4 ? 30 : 0;
        if (hour > 19)
            break;
        add(calendar, `${summary}-${stamp(at(day))}`, summary, at(day, hour, half), at(day, hour, half + minutes));
        hour += Math.ceil(minutes / 60);
    }
}

// ---- The menu ----

const settings = {strip: true, timeline: true, byCalendar: false, marks: true};
const toast = document.getElementById('toast');
let toastTimer = 0;
function say(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 3200);
}
const menu = new ClockMenu(document.getElementById('menu'), {events, calendars}, settings, event => {
    say(event
        ? `On your desktop, this opens \u201c${event.summary}\u201d in GNOME Calendar.`
        : 'On your desktop, this opens GNOME Calendar.');
});
menu.render();

// ---- The preferences window ----

const strip = document.getElementById('pref-strip');
const timeline = document.getElementById('pref-timeline');
const marks = document.getElementById('pref-marks');
function syncDay() {
    // One of the two views always stays on, as in the real preferences
    strip.disabled = strip.checked && !timeline.checked;
    timeline.disabled = timeline.checked && !strip.checked;
    settings.strip = strip.checked;
    settings.timeline = timeline.checked;
    menu.render();
}
strip.addEventListener('change', syncDay);
timeline.addEventListener('change', syncDay);
marks.addEventListener('change', () => {
    settings.marks = marks.checked;
    menu.render();
});

function segments(id, apply) {
    const group = document.getElementById(id);
    const buttons = [...group.querySelectorAll('button')];
    for (const button of buttons) {
        button.addEventListener('click', () => {
            for (const b of buttons)
                b.setAttribute('aria-pressed', String(b === button));
            apply(button.dataset.value);
        });
    }
}
segments('pref-color', value => {
    settings.byCalendar = value === 'calendar';
    menu.render();
});
segments('pref-theme', value => {
    document.getElementById('menu').classList.toggle('light', value === 'light');
    menu.render();
});

// ---- Copy buttons ----

for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
        const text = button.parentElement.querySelector('code').textContent;
        try {
            await navigator.clipboard.writeText(text);
            button.textContent = 'Copied';
        } catch {
            button.textContent = 'Select it';
        }
        setTimeout(() => (button.textContent = 'Copy'), 1600);
    });
}
