# Interface standard

Holds for every surface: the simulator (phone and desktop), the web app, Play and the static pages.
Set on 2026-12-30 from the owner's review of the live site on a phone. Each rule says what it was before, what it is
now, and why. A change to a rule is a row in `docs/HISTORY.txt` with the same three parts.

The one sentence: **clean up front, heavy in the back.**

## 1. What is on the main screen

| | |
|---|---|
| Before | Settings sat under the main view (tool holder, background, effects, a code field, tier notes), while Settings itself was nearly empty. |
| Now | The main screen holds only what runs and reads the program: the program, the picture, the position display, run and stop, the time slider and speed, the soft keys. Everything that is set once lives in Settings. |
| Why | A user came to run a program. Every control that is not for that is in the way, most of all on a phone. |

## 2. Settings is the back room

| | |
|---|---|
| Before | Two places for the same setting (under the view and in Settings), and good settings hidden in a status tab. |
| Now | One place per setting, in Settings, grouped: General, Appearance, View and effects, Machine and tools, Advanced, About. Nothing is set anywhere else. A menu may link into Settings; it never holds a copy. |
| Why | One place to look, and the main screen stays calm. |

## 3. Explanations sit behind a "?"

| | |
|---|---|
| Before | Sentences of explanation printed next to controls and above lists, wrapping to five lines on a phone. |
| Now | A control has a short label. Its explanation is behind a "?" icon: shown on hover and focus with a mouse or keyboard, on tap on a touch screen, closed by tapping elsewhere or ESC. The "?" is a real button with a name for screen readers. A warning the user must not miss (a crash, a lost file, the "not for a real machine" notice at first run) is not an explanation and stays visible. |
| Why | The text is useful once. After that it is noise that pushes the controls apart. |

## 4. One component per job

| | |
|---|---|
| Before | Three looks for "pick one": picture tiles, joined buttons, a native list; the mark of the chosen one differed, and so did the accent colour between environments. |
| Now | Pick one of a few: the rectangle tile (label, a tick and a border when chosen; a small picture only where it shows something). Pick one of many: a list. On and off: a switch. Sections of a dialog: tabs in one row that scrolls sideways when it does not fit, never a second row. The chosen state looks the same everywhere and in every environment. |
| Why | A user learns a control once. |

## 5. It fits the screen

| | |
|---|---|
| Before | Tab rows, the decimal setting and the tool table ran off the right edge; tiles changed height when a label wrapped; the first-run card changed size and place at every step; a row of soft keys left one key alone on a second row. |
| Now | Nothing is wider than the screen at 320 px and up, except a data table that says it scrolls. On a narrow screen a label sits over its control, not beside it. Tiles in a row have equal size. A card that steps through pages keeps its size and place. A grid of keys has no orphan. Touch targets are at least 44 px. |
| Why | Clipped and jumping controls are the first thing a person sees, and they read as broken. |

## 6. Keyboard words only where there is a keyboard

| | |
|---|---|
| Before | "ESC", "SPACE runs and holds", "ENT open, N new, DEL delete, drop .H files here" were printed on a phone. |
| Now | Key hints and key legends show only when a keyboard or mouse is in use (a fine pointer, or a key has been pressed). On touch, close is an X. The full list of keys lives in one place: Help. |
| Why | Words about keys the device does not have are clutter. |

## 7. Say a thing once

| | |
|---|---|
| Before | The keyboard list was in Help > Shortcuts, in Help > Manual and in the Status tab; the manual was in Help and again in a status picker; "reference" named both a tab and the stored run of the compare table. |
| Now | Each piece of content has one home and other places link to it. One word means one thing: the stored run is "run A", the tab is "Reference". |
| Why | Copies drift apart, and two meanings of one word stop a reader. |

## 8. Newest first

| | |
|---|---|
| Before | The version history started in September and the newest entry was at the bottom, as fixed-width text that broke mid-sentence on a phone. |
| Now | Every history, log and news list is newest first. Text flows to the width of the screen. |
| Why | A reader wants to know what changed last. |

## 9. The picture

| | |
|---|---|
| Before | The tool holder was drawn solid by default and hid the cut; in outline its lines crossed the whole view; chips and glow covered a small part on a phone; the position line broke into two rows. |
| Now | The tool holder is hidden by default (the crash check still counts it; Settings offers Shown and Outline, and Outline is a quiet wire drawing). The part fills the view. Effects never hide the cut, and on a small screen they are sparse. The position display is one row. The X, Y, Z callouts stay. |
| Why | The picture is there to show the cut. |

## 10. Good things are not hidden

| | |
|---|---|
| Before | The small path drawing of a block (the spiral of a pocket, the arc of a C) showed only in the flow view, only on the open card. |
| Now | The path drawing of the current block is one tap from the listing and shown by default where there is room. |
| Why | It was the best explanation on the page and nobody found it. |

## 11. The simulator does the routine work

| | |
|---|---|
| Before | In the free tier a tool change stopped the run with a dialog: take the wrench, seat the tool, clamp it, close the door. |
| Now | The tool changes by itself. Changing by hand is a setting, off by default, for who wants to practise it. |
| Why | It stopped every first run with a puzzle that has nothing to do with the program. |

## What stays, on purpose

- The control's own look: the soft-key row, the operating modes, the block texts and the control's wording. Authentic TNC behaviour comes first (CLAUDE.md, rule 1).
- The manual pages in Help, the X, Y, Z callouts, the outline drawing of the holder, the decimal-character setting (with an example added).
- The trademark and licence notices: in About, complete.
