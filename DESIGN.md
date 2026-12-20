# AniVault design rules

Text version of `design/AniVault-UI-Kit.pdf`. Read this before changing any screen. All values live in `src/styles/tokens.css`; components never hold their own colours, sizes or timings.

## Ideas
1. The band is the status. A coloured strip on the poster's left edge, like an obi on a Japanese book.
2. Posters bring the colour. Surfaces stay white or near black.
3. Any status change takes two taps or one key, and can be undone. No confirm boxes, except for deleting a whole list.
4. Facts first. Ratings name their source and are never merged.
5. If nothing changed, nothing moves.

## Colour
| token | light | dark | use |
|---|---|---|---|
| bg | FFFFFF | 131315 | page (equals the logo's own background) |
| surface1 | F6F3F3 | 1D1D21 | sheets, inputs |
| surface2 | ECE6E6 | 2B2B31 | chips, secondary buttons |
| line | CFC6C6 | 4A4A54 | borders |
| text | 131315 | F6F4F4 | |
| textMuted | 5C565A | B7B3BA | facts |
| primary | D41C26 | E5252F | main action, selection; text on it is white |
| link | C4141E | FF7276 | text links, error text |

Status, both themes, always with Ink `131315` text: want `5CC8FF`, watching `A78BFF`, downloaded `FFC93C`, completed `4FD08A`.
Red is never a status. Status colours are fills, never text (exception: the yellow number 1 on Trending). No gradients in the interface.

## Type
Dela Gothic One: display 40/44, headline 26/30. Never under 20 px. Screen titles, Details title, ratings, ranks.
M PLUS 2: title 20/26 700, subtitle 16/22 700, body 16/24 400, label 14/20 600, caption 12/16 500. Nothing under 12 px.
Sentence case. Left-aligned, except empty states.

## Space and shape
Space 4 8 12 16 24 32 48. Radius: small poster 6, poster 10, control 12, sheet 20.
Posters are 2:3. Band is 16% wide, at least 20 px; under 80 px posters it is a plain 10 px strip.
Float (one shadow, 0 8 20 at 40% Ink): add button, sheets, menus, dragged row. Nothing else.

## Layout
under 600: bottom bar with five places (Library, My lists, Up next, Trending, Settings), 3 columns, Details full page. 600: 4 columns. 840: 72 px side bar, Details panel 400. 1200: 200 px side bar, posters 150 to 190, panel 440.
Targets: 48 px touch, 32 px mouse.

## Status logic
One status per title. Default: Want to watch, priority Soon.
Episode 1 moves Want or Downloaded to Watching and keeps a "files kept" mark. The last episode moves to Completed. Undo for 6 seconds.
Up next shows Want and Downloaded, grouped Must watch, Soon, Someday. Dropping in another group changes priority. Priority uses signal bars, never colour.

## Opening
Stacked logo on Ink, always dark, with a thin red bar moving under it. The logo itself stays still. It leaves in 160 as soon as the library is drawn, never later on purpose. The portable file shows the same logo while it unpacks.

## Finding and saving
In search, the row opens Details and only + saves. Back from Details returns to the same results. Saving asks for lists only: the title starts as Want to watch, priority Soon, and both can be changed later.

## Details
Back and More sit 16 from the top and sides, in line with the poster and the buttons below. The status button and the episode buttons are the same height, 48. A running show has an Airing now box: "7 of 12 out", a bar, and the next episode. Seasons lists the whole story in release order with the episodes of each. Parts stay inside their season ("Season 3, part 2"). Films and specials are listed but not counted. The open one has a 2 px outline, owned ones a status edge. Each row has its own status button, 40 high in a 48 target, and a change there saves at once with Undo. The button opens the app's own drop-down: 232 wide, lined up with the right edge of the button, above it when there is no room below, with the same rows as other status menus (colour strip, icon, name, radio mark). Never use the browser's own list. Arrow keys, Enter and Escape work.

### Saving a series
One sheet, one Save. Every season has its own status: Not wanted, Want to watch, Watching, Downloaded or Completed. A new series starts with its released seasons as Want to watch, films and specials as Not wanted. "Set all" changes seasons only, and a season that is not out can only be wanted or not. Lists go to every chosen season. Not wanted on a saved season removes it. The Save button stays in view and says how many seasons it saves.

### One card per series
The library shows a series once, with a strip under the poster: one piece per saved season, 5 high, in its status colour, and "4 seasons · 2 completed". The card opens the season being watched, else the first one left. Chips and lists count series, not seasons. Up next shows only the next season of each series.

Languages lists every language with a voice cast on AniList, Japanese and English first, as plain tags that cannot be pressed. Subtitles are not listed because AniList does not hold them.

## My lists
Below 840 px My lists has its own place in the bottom bar, because the side bar is hidden there. Each row shows up to three covers, the name, the number of titles and an edit button. A row opens the list with every status showing. My lists stays selected in the bar, and Back returns to it.

## Trending
Number 1 has two buttons in one row, both 48 high: the status (or Add to library) and Details. On a phone the row uses the whole card under the poster. The status button opens the status menu. The movement is text under the facts, never beside the buttons. In rows 2 to 10 on a phone the movement replaces the genres.
Title, then one line with the source and dates, 16 px before the list. Number 1: wide artwork, its poster, facts, Add and Details, and the only Yuzu numeral. Numbers 2 to 10: cards on surface 1, three across from 700 px of space, one across below that. Movement in words: Up 2, Down 1, No change, New.

## Account
Optional. The library always works without one and is saved on the device first. Status line: Syncing, Synced (date), or the problem in words. Deleting an account and clearing a device always ask first.

## Motion
instant 80, quick 160, standard 240, scene 400, showcase 600 (completing a series only).
enter `.05,.7,.1,1` · exit `.3,0,.8,.15` · move `.2,0,0,1`. Leaving is one step faster than arriving.
- Status set: band scaleX 0 to 1, 240 enter; icon 60% to 100%, 160.
- Status changed: new colour wipes up, 240. To Completed: 400 wipe plus one soft lightening, done at 600.
- Episode: fill height changes by scaleY, 240 move.
- Poster to Details: shared element, 400 move. Tabs: 160 fade, no slide. Trending rows: 12 px rise, 40 ms apart, once per visit.
- Sheet 400 in, 240 out. Menu from 96%, 160. Placeholders breathe 14% to 32%, 1200 loop.
Only transform, opacity and clip-path. Never on load, never on scroll, always interruptible. Reduced motion: short fades or nothing.

## Words
Fixed names: Want to watch, Watching, Downloaded, Completed. Dates: 4 Oct 2026. Missing rating: "Not rated". Errors say what happened and what to do. No exclamation marks.

## Logo
`row_light` on white, `row_dark` on Ink, `tile` for the icon. Never on red or artwork, never recoloured or animated.

## Keys (Windows)
Ctrl K add · 1 2 3 4 status · + − episode · Delete remove · Ctrl Z undo · Alt ↑↓ move in Up next · arrows and Enter in the grid · Esc close.
