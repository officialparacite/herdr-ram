# RAM (private)

The owner's exact setup; the `main` branch is the package to share.

Work on many projects at once and see them all on one screen. Each space is
one project (a repo with its agents and terminals), drawn as a stick of RAM.
The SP view lines every space up below your terminal: which agents are
working, which need you (in red), what's running and what changed. Click a
stick to go there; the BP view gives the one you work in the room. Comes with
a review of what changed, a file manager, lazygit, search, a ctrl-b key bar
and a Neovim theme. Runs on macOS and Linux.

![RAM](preview.png)

**What you see:**

- **Theme `ram`:** background `#0a100d`, canvas `#060a08`, panels `#0b130f`
  and `#0e1712`, borders `#24402f`, text `#c8f7d3`, dim `#6f9a7e`. Amber
  `#ffb547` marks what is current (the space you're in, SP, a lit button),
  white `#ffffff` the bright BP, cyan `#6fe3d3` addresses and what finished
  while you weren't looking, green `#7dff9b` working, red `#ff5f6d` needs you,
  gold `#c9a24a` pins, purple `#b68cff` other machines. JetBrains Mono for
  terminals and panels. Every panel size is `N * U` with `U = 1.25`. No title
  bar; the macOS window buttons sit at 18, 18.
- **The strip, 74px, on top in both views** (it drags the window): a line of
  small addresses (`0x0000`, `0x0400`, ...), then `0x05 name` for the space
  you're in (cyan address; a click opens the credits), its tabs as fixed
  118x23 chips (`*1` the shown tab, `&2` the rest, `!n` when an agent there
  needs you; long names truncate), one square `+`, and at the right edge a
  26x26 clipboard button (`icons/clipboard.svg`: plain; amber while its editor
  is open; red on `#3a1118` while the clipboard holds something you haven't
  seen, until the pointer reaches it, a click or a press to drag it) and two
  fixed 40x26 view buttons with the views' pointers, `SP▸` (amber) and `BP▸`
  (white), the view you're in lit (`SP▸` red and pulsing while SP is on an
  agent that needs you). The left 100 points stay clear of the macOS window
  buttons.
- **The side column** (block `sidebar`) is 390px in the SP view and 340px in
  the BP view. Its edge drags (down to 240px), and each view keeps the width
  you leave it at and whether it shows (`^b b`, Settings).
- **The SP view:** the terminal on top (two thirds), under it every space as a
  stick (one third, block `ram-rams`, which `P` hides to give the terminal the
  room). A stick: a header (address, name, `@machine`, `FAULT n`, a cyan boxed
  `+n` for agents and commands that finished unseen), `STACK ↓ n`, then two
  halves of one height with a dashed divider halfway (each scrolls on its own;
  an empty one keeps its size): STACK's, one frame per tab (its pointers'
  mark, `*n` where a pointer points or `&n`, an arrow, then a block per agent
  or running command with its light and name, sub-agents smaller), and HEAP's,
  one row per agent and running command (light, `&n`, name, what it does or a
  command's last output line, its state; the newest on top, the rows sitting
  on HEAP's label), over `HEAP ↑ n`; then the git line (`branch ↑2 ↓1 ±3 ⌂`,
  or `✓`, and a `+` for a new tab), and gold pins (as many as fit inside its
  border). The pointers' marks have a column of their own: `SP▸` (amber; it
  pulses for 3 s after SP moves, after the window becomes active and when RAM
  starts) on the one tab the SP view shows, across all the sticks; `BP▸` on
  each space's work tab, white in the space you work in and dim in the others;
  `RET▸` (dim amber) on follow's return address while it's away; two on one
  tab by their initials (`SB▸`, `BR▸`). Sticks share one width, 200x1.25,
  narrowing to 128x1.25 before the row scrolls. Right of the last stick, a
  dashed 30x1.25 `+` (a new space); the space you're in has an amber outline,
  another machine's a dashed one. The side column is the **main stick**
  `0x00 @`, under a `Stack | Rift` switch (28x1.25), as with Files: its STACK,
  every space with its changed files as a tree (letter, folder/name,
  `+added −removed`, an arrow folds a space, `+` makes a space; a click on a
  file opens its diff in Rift, one of another space after SP goes there, and
  the files open there are lit), and its HEAP, every agent and command of
  every space (space name first; in a narrow column the state's word goes
  first, then the names narrow), are two halves with the divider halfway, as
  in a stick; its last line `@` with every repo's marks added up. Under it
  `.rodata` (other machines, `Add a machine`, `+`) and
  Settings / Keys / Commands / Find with their keys (`^b s|o`, `^b ?|r`,
  `^b :`, `^⇧F`), or only their icons in a column too narrow for every key.
- **The BP view:** the terminal fills the rest. The side column's top is a
  `Stack | Files` switch; under it STACK (every space from `0x01` down, a
  white `◂BP` on the one you work in, `@machine`, FAULT, `+n`, and on its
  label row `^b w`, a bordered `/ search` button and `+` for a new space) and
  HEAP (this space's agents and commands, the oldest at the bottom), two
  halves of one height with the dashed divider halfway, each scrolling on its
  own; then `.rodata`, GIT (`repo · branch`, marks, changed files, `+n more`
  past the room), LANG and the keys row, which never gets cut off.
- **Files** (`^b F`, or the switch at the top of the BP view's side column):
  the column's top is a `Stack | Files` switch (28x1.25, the shown one
  raised), counted in the column's height. Files has a top row (30x1.25: the
  machine, `This Mac` or its name in purple, with a `▾`; then icon buttons for
  up, home, the space's folder (dim when you're there), a new file and hidden
  files, each with its key, and a `?` for Files' keys), the path as crumbs
  (24x1.25, `~ › projects › api`, each a click and a drop target; past the
  room the parts after the first give way to `…`), column heads (20x1.25:
  Name, Size from a 250px-wide column, Modified from 300px; a click sorts by
  it, again the other way, an amber `▴` or `▾` on the sorted one) and rows of
  22x1.25: a 3x1.25 bar (amber marked, green copied, red cut), a 15x1.25 line
  icon by kind (`icons/`; folders cyan), the name (a dim `@` for a link; while
  a find is on, its matches lit amber), size and date in dim. Marked rows and
  the keyboard's row are on the theme's selection color, the keyboard's row
  outlined in cyan with a `↗` that opens it; a cut row is dimmed, a folder you
  can drop on amber, and a 3px scrollbar shows when they don't all fit. After
  a first key a which-key box (amber top border) lists the second keys on up
  to 4 rows of 16x1.25, then `+N more (~)`. The footer (44x1.25): `n items`
  (`of N` with a filter), `n marked`, their size, `n hidden`,
  `find x: n matches`, `filter x`, a `VISUAL` (or `UNMARK`) badge and
  `n to paste` (green copied, red cut); under it the line you're typing (an
  amber title and field), else what ran, in the terminal font
  (`$ rm notes.md`, `personal $ …`; red for what went wrong; amber with its
  seconds while it runs).
- **Rift** (`^b d`, or the switch's Rift, in the SP view): a top row (24x1.25:
  `RIFT` in cyan, what it compares as a small button (`diff`, `todo`,
  `staged`, `show`, `show~n`; cyan when it isn't `diff`), a link button
  (`icons/link.svg`, with how many spaces are linked, amber when any are), the
  file count, `+added −removed`, a find button (its menu: Find a file…, Find
  in the changes…; amber while either is on), undo and redo buttons
  (`icons/undo.svg`, `icons/redo.svg`: ↶ ↷, at 0.45 opacity when there's
  nothing to undo or redo; their hints say what each would do), a `?` for
  Rift's keys, the `w` and `‖` boxes; as the column narrows the file count
  goes first, then the totals, then `RIFT`, then the padding and gaps tighten,
  and the buttons always stay), the rows, and a 20x1.25 footer. Rows: a space
  (20x1.25, drawn as the main stick's: a fold arrow when it has files,
  address, a link icon when it's linked, name, git marks), a repository's name
  and branch when a space has several, a file (17x1.25: `▸`, or `▾` in amber
  while its diff is open, its letter in the letter's color, dim folder, name
  (amber while open), while a find is on its count of lines found (amber on
  `#ffb54730`, rounded), a cyan `↶` while it's being put back or `↷` while
  it's being done again, a green `✓` when all of it is reviewed or `NN%` when
  some is, `+n` green, `−n` red, and when agents made it `icons/bot.svg`
  alone, muted (who and when are on the hint bar)), and under each open file
  its diff (15x1.25 rows in the terminal font at 10.5x1.25: the number,
  `+`/`-`, the code in its syntax colors, tabs at 4-column stops; added lines
  on `#0d2e18` with `#d6ffe0` text and `#1d6f36` behind the changed words,
  removed ones on `#3a1016`, `#ffd7dc` and `#8b1e2b`; reviewed (staged) ones
  darker, `#0a1c11` and `#15442a`, `#210c10` and `#531720`, their text at 0.62
  opacity, and a small green `✓` in a 9x1.25 column at the row's right end, on
  a wrapped line's last row, the text that much narrower; a change's header
  `@@ start,count` and its section, raised, with a green `✓` when all its
  lines are reviewed). Side by side, each row has the old line and the new,
  each reviewed half with its own `✓`; with `w` a row is as tall as its taller
  half, and the half with no line is a quiet gray-green, `#121e17`. A space
  with nothing to show is only its row (its hint says "nothing changed",
  "nothing left to review", "nothing reviewed yet" or "nothing in this
  commit", by what Rift compares); a folder that can't be read gets a red line
  saying why, a repo with fewer commits than `show~n` goes back gets a gray
  line, "no commit that far back" (an empty one "no commit yet"), and a commit
  (`show`) a line with its subject and author. The cursor's row and marked
  rows are on the theme's `selected` color, a marked one with a 3x1.25 amber
  bar down its left edge, as Files draws them; nothing is outlined. What a
  find matches is lit as Files lights it: amber text (`#ffb547`) on
  `#ffb54730`, rounded (`f` in the files' paths, `/` in the lines of the
  diffs). A change waiting to go in comes first, under an amber `WAITING` head
  (red `WON'T FIT` when it doesn't) with `✓ keep` and `✕ drop` on it, its
  files and each change with a tick box, and pasted code waits at its line
  with a cyan bar (side by side too, the width of both sides; over marked
  lines, one copy after each run of them); its head dragged onto another line
  moves it there, an amber line showing where. Places come under a cyan
  `PLACES` head, each `path:lines` with its note, the open one's lines under
  it as the file is now. A note from a message is set off with an amber bar
  and wraps to the column. The footer says what's marked, waiting, found or
  filtered (while a find is typed, a count beside the line: cyan, `0` in red,
  `1,000+` when the program stopped at its first thousand, or a red
  `rift too old` or `search failed` when it couldn't search the files that
  aren't open; with one kept, `find “q”: 12 lines in 3 files · n N`, or in red
  `find “q”: search failed · n N`), what the file a drag out carries holds
  while it's held (`Dragging the JSON · ⇧: just the code`,
  `Dragging just the code · let go of ⇧: the JSON`, `Writing just the code…`
  while it's being written; in a narrow column `The JSON · ⇧: just the code`),
  where the dragged clipboard would land (`Let go: below line 12 of app.ts`,
  `Let go: over lines 8–9 and 42 of app.ts (one copy each)`), both of these
  over the line typed while a find or a filter is typed, a passing notice for
  3 s, or what went wrong in red (a click opens the whole error, with Copy).
  After a first key (`g`, `c`) a which-key box lists the second keys. A
  right-click on a row opens Rift's menu there (`@` from the keyboard opens
  its list under the link button), drawn as Files' with a key per item, as
  wide as its longest item, above the hint bar (scrolling when it's taller
  than the room). The clipboard button dragged over Rift: an amber line where
  it would land, or with lines marked an amber wash (`#ffb54733`) over every
  marked line, or an amber outline round the list when what it holds is a
  diff, a message, the path of one, or text let go on the list; nothing while
  something waits for Enter or Esc (the footer says why).
- **Files' windows:** the right-click menu, a popup as wide as its longest
  item (250px at least) drawn as Herdr's menu, each item with its key (for
  what's marked: Open, Open with…, Preview, Rename, Copy, Cut, Paste, Copy
  path, Show in Finder, Open a terminal here, Open as a space, Search here,
  Move to the Trash, and Delete for good in red; on empty space New file or
  folder, Paste, the same places and Show hidden files; on the machine, every
  machine and its state); the question (0.44 of the window wide, as tall as it
  needs): a trash icon, the question, a note (red for `D`: it can't be
  undone), the names (40, then `+n more`), `Yes y` (`Delete y` in red for `D`)
  and `No n`; the preview (0.8 x 0.8): the file's icon, name, folder, size and
  date over the file in Herdr's read-only code view (the first 400 KB of a
  bigger one); the jump windows (0.7 x 0.6):
  `Jump to a file or folder in <folder>` or `Jump to a folder you use`, an
  amber field, `n of N`, and rows of 20x1.25 (folders cyan, the cursor's row
  lit).
- **LANG** (BP view, with a repo, under GIT): a line `LANG`, `n languages`
  (and `n no ext` when files have no extension) and an `ext` box; a 6x1.25 bar
  of segments as wide as each language's share of the bytes (at least 2 px,
  1 px apart, GitHub's colors, the darkest lifted 45% toward white so they
  show on black; the files with no extension a gray piece). In a short column
  it gives way first: it shows only while the stack and heap keep room for
  three and two rows. A click on the line opens a 540x420 dialog of every
  language that counts and the files with no extension; a language there lists
  its files (biggest first, their sizes; a click runs `tab.new` with
  `exec sh -c 'eval "exec ${EDITOR:-vi} \"\$1\""' sh <path>` at the repo's
  top, so an `$EDITOR` with arguments works); `ext` opens the picker of the
  repo's data, prose, dotfiles and unknown types (a tick each, its extensions,
  files and size).
- **GIT's dialog** (520x340), for a folder that isn't a repo: `GIT` with the
  space and folder, "isn't in a git repository", a branch name field (its
  hint names git's default, from `git var GIT_DEFAULT_BRANCH`), `Create a repo
  here` and `Open a recent repo ▸` (lazygit's recent repos that still are
  repos, this folder left out), and git's own error when `git init` fails.
- **The search window** (a dialog 0.9 x 0.86 of the window, `popover`
  background): a row with `SEARCH` (cyan; `SEARCH & REPLACE` while replacing),
  the space, a scope button (`Alt-S repo` or `folder`) and the folder, the
  count (`123 lines`, `20,000+ lines` at the cap; `4 matches in 2 files` while
  replacing) and `Alt-/ keys` / `Esc close`; the query box (amber border while
  it types) with `Alt-Up find` while replacing, its mode button
  (`Ctrl-F Content (regex)`, `Content (literal)`, `Content (pcre2)` or
  `Filename (fuzzy)`), an amber cursor and a `✕`; while replacing, a row under
  it: `Alt-Down replace with`, the new text's box and its `✕`,
  `Alt-K keep case`, `Alt-R replace`, `Alt-A replace all` and `Alt-Z undo`;
  the option buttons (`Ctrl-R replace`, `Alt-M match case`,
  `Alt-B whole words`, `Alt-L literal`, `Alt-P pcre2`, `Alt-V invert`,
  `Alt-I hidden`, `Alt-U one per file`, then `Ctrl-P preview`,
  `Alt-W wrap preview`, `Alt-Shift-W wrap list`, `Alt-N numbers`), lit amber
  while on (invert and one per file dim while replacing); the results (a pick
  box, the folder dim and the file's name, `:line:column`, the line without
  its indent and its matches in amber, or while replacing each match struck
  out in red with its new text after it in green; the cursor's row lit) beside
  the preview (55% to start; the divider between them drags from 20% to 80%),
  which shows the file in bat's colors with line numbers, the cursor's line
  lit amber and the list's matches on an amber background; while replacing,
  each line that changes shows twice, struck out on a red tint, then `+` and
  the new line on a green tint; a note row for what a replace did (green,
  amber when it left some alone, red when nothing changed); and the action
  buttons (`Enter files`, `Ctrl-O lines`, `Alt-Enter JSON`, `Alt-C copy`,
  `Ctrl-E edit`, `n picked`, `Tab pick ↓`, `Shift-Tab pick ↑`, `Ctrl-A all`,
  `Ctrl-Z none`), whose place a replace's question takes
  (`Replace 4 matches in 2 files?`, `Enter yes`, `Esc no`). Keys are written
  in words, as rg-fzf's help writes them. Only the rows and lines that fit are
  drawn.
- **The credits** (a click on the strip's space name, or `^b R`): a dialog as
  wide as its longest line (466px) and as tall as what's in it. `RAM` (cyan)
  and `a Herdr layout`; `Made by` and the author's name, Srivatsa Kannan
  (amber); "Copyright 2026 Srivatsa Kannan · Apache License 2.0"; the repo's
  address, underlined, and `↗` (a click opens it in the browser); and a hint
  line with an `Esc close` button at its end. Enter or Esc closes it too.
- **Settings** (RAM's: a ⇧-click on the side column's Settings button, or
  `^b o`; a plain click opens Herdr's): a dialog 0.9 x 0.86 of the window
  (room for settings to come), laid out as Herdr's own Settings: on the left
  `Settings`, `RAM` and the sections with their icons (`View`, `Behavior`,
  `Notifications`; the shown one raised, its icon amber); on the right the
  section's title and one line on what it covers, then its settings in groups
  by view (`SP VIEW`, `BP VIEW`, the one you're in marked `current` in amber;
  `BOTH VIEWS` for a setting that's the same in both), each a row with its
  name, a dim line on what it does, its `^b` key in a small box and a checkbox
  (amber with a check while on), the rows parted by lines and no wider than
  700x1.25; a `✕` at the top right and a hint line at the bottom. View: the
  side column and the sticks for the SP view, the side column for the BP view.
  Behavior, for the SP view: Follow mode. Notifications, for both views: Agent
  notifications (on to start with; no key).
- **The hint bar** (block `ram-hint`, 26px, along the bottom): with the
  pointer on a part of RAM, what it is and what a click (or a drag,
  double-click or right-click) does, in the muted text color, and its key in
  amber on the right; with the pointer on nothing, the main keys of the view
  you're in, as many as fit (`^b i BP view`, `^b f follow`, `^b I BP here`,
  `^b d rift` (`^b S stack` while Rift shows), `^b / search`, `^b w navigate`,
  `^b s|o settings`, `^b r find a key`, `^b ? all keys` in the SP view;
  `^b m SP view`, `^b h side column`, `^b w`, `^b /`, `^b F files` (or
  `^b S stack`), `^b g lazygit`, `^b s|o`, `^b r`, `^b ?` in the BP view);
  while Files or Rift has the keyboard, `FILES` or `RIFT` (or `VISUAL`, a
  first key, or what you're typing) and its main keys instead, cut with `…`,
  `^b ?` last. While Rift's or Files' menu is open, the lit item's words.
  There are no tooltips. Every RAM dialog ends with a hint line of its own:
  its keys, or what's under the pointer.
- **The key list** (`^b ?` in RAM, a click on the side column's Keys (a
  ⇧-click opens the key bar's finder instead); `~`, F1 or the `?` button in
  Files and Rift for theirs only): a dialog 0.72 x 0.82 of the window: a
  keyboard icon, `Keys` (`Files' keys`, `Rift's keys`), a filter field, the
  count (`144 keys`) and a `✕`; then every key in words, one row per action
  (its keys in cyan, what it does, where it works in dim) under each group's
  name (RAM, Spaces, Tabs, Panes, Agents, Terminal, Window, then Files and
  Rift, their kinds of key in amber), keys written as RAM writes every key
  (`keytext.js`): `^b /`, `⌘C`, `^⇧F`, modifiers in Herdr's order (`⇧⌘V`), a
  letter after ⌥, ⇧ or ⌘ a capital (`⌥F`), `⏎`, `Esc`, `F3`; on Linux `Alt-`
  and `Super-` for ⌥ and ⌘ (`⇧Super-V`), and the keys Omarchy keeps (Super-⌫)
  left out; no row lit until ↓; a hint line at the bottom.
- **The terminal menu** (right-click on a terminal, mod `ram-menu`): Copy and
  Paste, then Herdr's own items (split right and down, zoom, where
  right-clicks go, back to the parent, close pane), each with its key.
- **The key bar:** `ctrl-b` opens a full-width bar on the bottom edge,
  `popover` background, 1px amber top border, a `^b` badge and "then a key ·
  Esc cancels", then the keys grouped as tabs, spaces, panes, agents, git,
  search, RAM (only while RAM shows; its `P`, `sticks`, only in the SP view)
  and app, written as RAM writes keys (`T`, `Space`). `^b r` turns it into the
  finder: a `find a key` badge, the line you type in with its amber caret
  (`type what it does, or its key` while it's empty), `n of m`,
  `↑↓ ^j ^k choose`, `⏎ run it` and `Esc close`, then ten rows of 22px, each
  the key in the accent, what it does and its area in dim (the chosen one lit,
  the letters that matched in the accent on its wash, as Files lights them;
  `No key matches that` when none does).

**How it behaves:**

- Agent states: working = green light (and a green dot runs along that tab's
  arrow); blocked = red light, a red heap row, `FAULT n` (or `!n`) on its
  stick and chip; done = cyan, a brighter block and heap row in the SP view
  and a cyan `+n` by its space; idle = dim. A running command is working until
  it ends, then done until you look at its tab; an agent's terminal never
  counts as a command. `SP▸` on the sticks pulses for 3 s after SP moves,
  after the window becomes active and when RAM starts, then stays still.
- The two views and their places: `^b m` (or `SP▸`) shows the SP view at SP
  (again: the BP view), `^b i` (or `BP▸`) the BP view at the bright BP. A view
  change shows that view's place, and nothing is taken for it until that has
  shown. SP is the tab the SP view shows: clicks there, `^b w` there and
  follow move it. A space's BP is the tab the BP view shows in it: tab changes
  in the BP view move it, and the space you're in there is the one you work in
  (its BP is the bright one). `^b I`, or a click on `SP▸`, moves the bright BP
  to SP's tab (from the SP view you stay, and the BP view shows it there). A
  tool's tab (lazygit, the clipboard's editor) is never a BP: when it closes,
  RAM goes back to where you were when it showed, in that view.
- Clicking a space, tab, frame, block or agent shows it: in the SP view that
  moves SP and you stay there; in the BP view it moves the BP. A space alone
  (a stick's name, a STACK row) shows its BP tab. A running command's row or
  block peeks at its output (`terminal.peek`), over the tab you're on. A
  double-click renames a space or tab, a hover `✕` closes a tab, right-click
  opens Herdr's menu (RAM's own on a terminal), and spaces (same machine) and
  tabs drag to reorder, with a line where they land.
- follow (`^b f` or Settings' Follow mode; the SP view only): when an agent
  newly needs you, SP goes to the one waiting longest; while SP's agent needs
  you the others wait; once it's answered, SP goes to the next; after the
  last, SP goes straight back to where it was before follow's first move (a
  dim `RET▸` marks it meanwhile), unless that tab closed or you moved SP
  yourself; an agent that asks again gets SP again at once. In the BP view it
  does nothing; coming back to the SP view with it on counts every agent that
  needs you as new, as turning it on does, so SP goes straight to the one
  waiting longest. `SP▸` is red while SP's agent needs you.
- Tools (`^b g` lazygit, `^b y` the clipboard's editor) open in the space on
  screen, in the view you're in (`toolSpace()`): SP's space in the SP view,
  where SP moves onto the tool's tab, and the space you work in in the BP
  view; a stick's git line opens lazygit in that stick's space. Quitting one
  goes back to the tab you were on when it showed (`ram.came`), in that view.
- Settings: a click anywhere on a row ticks it; ↑↓ or `j` `k` move the outline
  (cyan), ← → or `h` `l` the sections (each from its first row), Enter or
  Space tick the outlined row, and `b`, `P` (the SP view's sticks) and `f`
  tick what their `^b` key changes in the view you're in. The side column's
  row for the view you're in runs `layout.toggle` (as `^b b` does); the other
  view's is kept for that view (`ram.side.hidden`) and nothing moves now. A
  newer settings window closes an older one (`ram.settings.top`); Esc or the
  `✕` closes it.
- Hints: every part that does something says so on `on_hover` (what it is,
  what a click does, its key); the bar shows the deepest part under the
  pointer (a badge inside a row, rather than the row), and a dialog's hints
  stay on that dialog's line. A part that goes away under the pointer never
  says it was left, so after each render a copy drops the hints of parts it no
  longer draws and refreshes the words of the rest (shared `ram.hint`).
- More keys: `^b r` the key bar's finder, `^b d` Rift with the keyboard, every
  time (from the BP view: the SP view with Rift; it shows the SP view's side
  column if you hid it; `^b S` brings the main stick back), `^b g` lazygit,
  `^b /` search, `^b P` the sticks in the SP view (the BP view has nothing
  under its terminal, and the bar doesn't list `P` there), `^b b` the side
  column (each view keeps its own), `^b s` Herdr's settings and `^b o` RAM's,
  `^b y` the clipboard in `$EDITOR` (as the clipboard button's click), `^b C`
  the new-tab menu, `^b <` `>` move the tab, `^b {` `}` move the space, `^b R`
  the credits.
- `^b w` navigate mode, each move shown at once: the bar shows one row
  (`navigate`, the space's name, `@machine`, `i of n`, `tab n` and its name,
  `i of n`); `j`/down and `k`/up the next and previous space, `h`/left and
  `l`/right that space's tabs (round the ends, settled tabs skipped), `H` `J`
  `K` `L` the pane that way (`pane.go`). Enter, any other key or a click
  outside the bar stays; Esc goes back to the space, tab and pane it started
  on (those still there). RAM outlines that space in cyan in every list of
  spaces, and shows each space at its BP.
- The commands in HEAP: a shell's terminal whose foreground program isn't the
  shell runs a command. It shows from the moment RAM sees it (Herdr's terminal
  list, read whenever Herdr draws the strip again, as it does when a terminal
  starts or ends a command; quick ones flicker), as working with its last
  output line (`hc read`, every 2 s), and when it ends while its tab isn't on
  screen in an active window, as done with that line until you look at its tab
  or peek. Agents (a terminal that reports a state, or whose program Herdr
  names an agent; one that ran as a plain process until its first report is an
  agent from then on, its command row gone, never done), sub-agents, RAM's
  tool tabs, programs that wait for you (editors, pagers, lazygit, top, ssh,
  tmux, database shells, fzf, hunk, watch) and a bare interpreter (a REPL)
  aren't commands. Commands never take part in follow, faults or `agent.next`.
- Search: `^b /` or the `/ search` button opens the window for the terminal
  you're in (its folder, and its repo's top from
  `git rev-parse --show-toplevel`; with no terminal, the space's repo, and
  picks are copied). Each change of the query or an option starts a run:
  `sh -c` with a script that stops the run before (`kill` on its process
  group, only while that run's folder is still there without its `end` file: a
  folder gone means it ended long ago, and its group's number may be another
  program's by now) and removes its folder, makes one with `mktemp -d` in
  `$TMPDIR`, and runs ripgrep in the background with rg-fzf's options
  (`--ignore-case`, or `--case-sensitive` with `Alt-M`; the default engine or
  `--engine pcre2`, `--max-columns 500 --max-columns-preview`, `--hidden`,
  `--invert-match`, `--max-count 1`, and `--word-regexp` with `Alt-B`,
  `--fixed-strings` with `Alt-L`; an empty query lists the files with
  `rg --files`; content mode's file name query picks the files searched and
  filename mode picks the results by file name, both with `fzf --filter`),
  writing 500-line files the window reads every 40 ms, up to 20,000 lines. The
  last results stay until the new ones come, and only the newest query runs;
  until then (after `Alt-S`, say) the rows' paths are from the folder they
  were found in, and Enter, `Ctrl-E` and the preview use that folder. The
  preview runs `bat --line-range` around the line. `Alt-Shift-W` wraps the
  list: a row on as many lines as it needs, the cursor's row kept whole on
  screen. Enter, `Ctrl-O` and `Alt-Enter` put the files (once each, sorted,
  quoted, on one line), the lines (`file:line:column:text`) or rg-fzf's JSON
  (`rg --json` for the whole lines and what matched) on the clipboard, focus
  the terminal you came from and paste (`terminal.paste`), then close; paths
  are relative to that terminal's folder when they're under it. `Alt-C` copies
  instead. `Ctrl-E` or a double-click runs
  `exec sh -c 'eval "exec ${EDITOR:-vim} \"+\$1\" \"\$2\""'` in a new tab (so
  an `$EDITOR` with arguments works). Closing stops the run (the same guard)
  and removes its folder. Each space keeps its query and options
  (`ram.search.last`), and a second `^b /` closes the first window
  (`ram.search.top`). `ram-search` (paths, or a list on stdin) opens the
  window in a tab of its own (`tab.new` with `mod: ram`) for those files, and
  a pick closes that tab. The query field takes keys as `keytext.js`'s
  `editLine()` says (⌘V, ⌥⌫ or ^W, ⌘⌫ on a Mac; on Linux also Shift-Insert,
  Ctrl-V and Ctrl-Shift-V, Ctrl-Backspace, and Ctrl-Shift-Backspace since
  Omarchy keeps Super+Backspace), as the key bar's finder line does.
- Replace (the window's own; the idea is serpl's): `Ctrl-R` turns it on
  (content mode; invert and one per file go off, and their keys say so) and
  off again (the search as it was; the new text stays, and is kept with the
  space's search). Each window opens with it off. While it's on, a run with a
  query is `rg --no-config --json --glob=!.git --replace <new text>` with the
  search's options, its lines kept to `{"type":"match"`: each match comes with
  what ripgrep makes of it (`$1`, `${name}`, `$$`), so ripgrep computes every
  new text. `Alt-Up` and `Alt-Down` choose the field that types. `Alt-K` puts
  each new text in its match's case (all capitals, a capital first, else
  small). `Alt-R` replaces in the picked lines (else the cursor's), `Alt-A` in
  every line listed once the run is done and not cut off at 20,000; only from
  the newest search's rows. `Alt-A` always asks first (in the foot), `Alt-R`
  only outside a repo; Enter says yes, Esc no, other keys do nothing, and any
  other click lets the question go. Each file: never in `.git`, never one
  whose name isn't UTF-8; `readTextFile`, every listed line must still read as
  the JSON's `lines.text` (else the file is left alone: it changed since the
  search), the lines swapped, then `writeTextFile(file, new, old)`, which
  writes only over the text it was given. A file `writeTextFile` can't take
  (over 1 MiB or not UTF-8) goes through a shell script and a plan file (each
  change's line number, the line as found and the new one, escaped) in the
  window's own `mktemp -d` folder: it refuses a file with a NUL (binary, or
  UTF-16, which ripgrep transcodes), swaps only lines that still read as found
  (awk on the bytes, `LC_ALL=C`), adds a last line end only if the file had
  one, keeps the file's mode and writes through its link, keeps a copy for
  undo and moves the new file in after checking `cksum` again. `Alt-Z` puts
  back the last replace's files, each only while it's still what the replace
  wrote (the last 50 replaces). Nothing closes the window while a replace or
  undo runs. The note row says what was replaced and what was left alone, and
  why; the preview reads the files again. It's off for a space on another
  machine (`writeTextFile` writes the files of the computer Herdr runs on).
- lazygit: a GIT line, a stick's git line or `^b g` opens `lazygit <folder>`
  in a tab (see Tools), one per repo, for the repo the space is named after
  (the repo top of its first terminal's folder; GIT, LANG and the stick's git
  line use that one too); quitting it closes the tab and RAM goes back to
  where you came from. A folder that isn't a repo: GIT says "not a repo" and
  its dialog opens instead of lazygit's terminal questions; Create runs
  `git init` (with `--initial-branch=` when a name is typed) and then lazygit,
  and a recent repo opens lazygit there. While the BP view shows that GIT line
  (its side column not hidden), or Rift that folder, and the window is active,
  the folder's `.git` is read every 2 s (a file read: `git.js` `lookForGit()`;
  a `.git` folder's `HEAD` too, so an empty one, or one `git init` hasn't
  written `HEAD` in yet, isn't asked of git). git is asked only about a `.git`
  that's new there or reads otherwise than when git was last asked (another
  `HEAD`, another `.git` file, one made again), once more at the next read
  (one that landed halfway through a `git init`), and else a minute after the
  last look there: so a `git init` made elsewhere turns it into the repo's
  line within 2 s (4 s when the read lands halfway through it), and a `.git`
  git refuses (a worktree whose repository was deleted, another user's) costs
  a read or two every 2 s and a look a minute. A machine whose git is older
  than 2.17 gets one notice in plain words ("This computer has git 2.16.2; RAM
  needs git 2.17 or newer") instead of GIT's dialog. In other layouts the key
  bar does the same at the focused terminal's repo.
- The keyboard: `^b h` from the terminal gives the side column the keyboard
  (Herdr's `pane.go` sends it `"focus"`): ↑↓ or `j` `k` move the outline,
  Enter does what a click does, `r` renames, ← → fold the main stick's spaces,
  Esc goes back to the terminal it came from (`pane.focus` on the pane the
  shown tab has focused; with none, `pane.go right`). The strip, the sticks
  and the hint bar hand the keyboard straight back (`pane.go` the way it
  came). In LANG's and GIT's dialogs ↑↓ choose, Enter opens, ← or Backspace go
  back, Esc closes.
- Files: `^b F`, or the switch's Files, shows it in the BP view's side column
  (`ram.files.on`; from the SP view it goes to the BP view first) with the
  keyboard, even when it shows already; `^b S`, or Stack, shows the stack and
  leaves the keyboard with the terminal. Either key shows the side column when
  that view hid it. It starts at the shown space's repo (else its folder), and
  each space's place comes back where you left it (`ram.files.where`). A
  listing is one `sh -c` script (`LIST`) on the machine shown (`exec` with
  `on`), parsed and sorted in JS (folders first; by name in natural order
  unless `,` picked another), at most 5,000 rows; this computer's folder is
  watched (`watchFolder`) and listed again after a change, another machine's
  every 3 s while the window is active. A press anywhere in Files gives it the
  keyboard as `^b h` does (`pane.go left`, a step per pane of a tab split side
  by side; in a zoomed tab the column takes it itself, so the zoom stays).
  `^b F` leaves the time it asked in `ram.files.claim`, and the side column's
  copy asks once it has drawn Files (a claim 3 s old is let be). `q`, or Esc
  with nothing left to take back, hands it to the terminal it came from
  (`pane.focus`), and so do `^b l` and `^b S`. A plain click on one of several
  marked files picks just that one, as Finder does; the press keeps them
  marked, so a drag from it takes them all. `g s` and the button after home go
  to the space's folder (where Files starts in it, on its machine; this
  computer's home with no space open). Its keys are yazi's defaults
  (`filekeys.js`: one table for the keys, the which-key box and the key list)
  with RAM's `u` and `@`, Finder's ⌘ keys (Super- on Linux, but for Super-⌫:
  `MAC_ONLY`, left out of Linux's key list, since Omarchy keeps
  Super+Backspace; `d` trashes there) and, on Linux, `^c` and `^v` for copy
  and paste (`ON`: an entry's keys on one system only, as Linux's file
  managers have them and as Omarchy sends a person's Super+C and Super+V to
  Herdr's window; on a Mac `^c` goes back to the terminal, as `q`) and
  Ctrl-Insert, Shift-Insert and Ctrl-X (`LINUX_ONLY`: the key list leaves them
  out on a Mac); `ctrl-b` is never Files'. While Files has the keyboard the
  hint bar shows its badge and main keys (`ram.files.bar`, written only when
  it changes). A menu's, a question's, the preview's or a jump window's answer
  comes back through `ram.files.do`, and the side column acts on it just after
  the render.
- Files' actions run as `sh -c SCRIPT sh ARG...` (`fileops.js`: `LIST`,
  `TRASH`, `PUT`, `NAMES`, `LINK`, `CREATE`, `RENAME`, `BACK`) on the machine
  shown, and the footer shows the command each stands for. `d` moves to the
  Trash (macOS 15's `trash -v -s`, else `~/.Trash`; elsewhere
  `${XDG_DATA_HOME:-~/.local/share}/Trash` with a `.trashinfo` each), and `D`
  runs `rm` (`rm -r` with a folder), both after the question. A taken name
  gets `_1` (then `_2`, and so on; folders `name_1`), in the Trash too; `P`,
  and a rename onto a taken name, ask, then send what was there to the Trash.
  `u` undoes the last 20 actions from what each script printed about where
  things went: what an action made goes to the Trash, and what it moved or
  trashed moves back, stopping rather than overwriting when a name is in the
  way. A copy or cut between machines checks the names there first (which
  items are folders is noted when you copy, since that folder isn't listed by
  then), runs one `scp` per item, then sends a cut's originals to the Trash. A
  command may run 10 minutes (exec's cap); the footer counts its seconds.
  After a move, a new file, a paste or a jump the cursor is on the item and
  nothing is marked, so a `d` right after acts on that one only.
- Drags: each row is also Herdr's file drag (`drag_paths`, its machine as
  `on`, none while it's being renamed), carrying its path, or every marked
  one's when it's one of several marked, so a terminal it's dropped on types
  them (another machine's files only in a terminal there) and Files' own
  folders and path parts still take it as a move. Herdr's drag starts 2 px
  into a press and then no click comes, so a folder let go on within 5 px of
  its press goes in anyway. While it lasts every part reads the pointer as
  gone, so leaving the side column ends nothing: Files' own drag ends on a
  release anywhere in the window (`on_window_mouse_up`; it acts just after the
  part under the pointer has had the release) or, let go outside the window,
  on the next move without the button, and out of Files no folder in it
  lights.
- On a Mac, `y` and ⌘C (this computer's files only) also run `CLIP_FILES`
  (`fileops.js`) with `osascript -l JavaScript`: the files as file URLs, as
  Finder copies them, with their quoted paths as the text, after
  `write_to_clipboard` has put the text there. The script clears the
  clipboard, puts the files on and then the text, on the first file's item as
  Finder does (set first, the text would be an item of its own ahead of the
  files, which apps may paste as text), and puts the text on in a `finally`,
  so a clipboard that takes no files still gets the text instead of being left
  empty. One runs at a time; copies made meanwhile wait, and only the newest
  of them goes. Another machine's files stay text: Herdr pastes copied files
  into a terminal as if dropped, so a copy fetched here would give a terminal
  there the copy's path.
- Find, filter and the jumps, as you type: `/` and `?` open a line in the
  footer; each change finds from where the find started (down, or up for `?`;
  a capital makes it match case), lights every match in the names
  (`splitMatches`), and puts the cursor back where it was when nothing
  matches; `f` keeps the rows whose names match. Enter keeps it (`n` / `N` go
  on), Esc stops typing, Esc again clears it, and a blur ends the line only
  after 80 ms with the window active. `z` lists the folder once
  (`fd --hidden --follow --exclude .git`, else `find`, at most 20,000) into a
  `mktemp` file, since `exec` has no stdin, and each keystroke runs
  `fzf --filter=<typed> --no-sort < <file>` (exit 97 when there's no fzf: a
  plain match instead); `Z` does the same with `zoxide query --list`. Enter
  goes there (a file: its folder, the cursor on it); the file is removed when
  the window closes. A folder opened in Files runs `zoxide add`.
- The key list: `^b ?` in RAM runs `ram.keys` (the key bar sends `app.help`
  there), and so does a click on the side column's Keys (a ⇧-click opens the
  key bar instead, with `openOverlay` and props `{find: true}`, so it opens
  with its finder line); Files' and Rift's `~`, F1 and `?` button open it with
  only their own keys (`only`). It lists `keys()` in words (`keys.js`, written
  by `keytext.js`; the key bar's section is the global `mod.open:<name>` whose
  `mod:<name>` section exists; one row per action, a shift twin like `shift-,`
  for `<` dropped) and Files' and Rift's (`FILE_KEYS`, `RIFT_KEYS`, each entry
  with its system's keys: `rowKeys()`, `riftRowKeys()`; on Linux without the
  `MAC_ONLY` ones), in a `v_virtual_list` whose rows have ids, so their hover
  light follows the pointer. Typing filters and lights the first row; ↑↓, `^p`
  `^n`, PgUp and PgDn move the lit row. A newer list closes an older one
  (`ram.keys.top`); Esc closes it.
- The terminal menu's Copy and Paste focus the right-clicked pane
  (`pane.focus`), run `terminal.copy` / `terminal.paste`, then close the menu.
- Find, the side column's last button, runs `terminal.search`: Herdr's find
  bar in the terminal you're in, wherever the keyboard is. When the shown
  tab's focused pane is a panel, `pane.focus` on that tab's first terminal
  goes first. It shows the key keys.json gives `terminal.search` as the
  terminal menu writes keys (`^⇧F`; on a Mac a `cmd-` key first, and off a Mac
  never one).
- Rift changes files only when you say so: Enter keeps a waiting change, `m`
  stages (reviewed is staged: `rift stage` with the lines as `+N` / `-N` runs,
  or whole files; again, or in `staged`, `--unstage`), `d` throws away what
  isn't reviewed after asking (`rift discard`; staged lines never go, and in
  `staged` nothing does: it says "That's reviewed: Rift never throws a review
  away (m takes the review back first)"), `u` undoes the last of them
  (`rift undo` with the file each one left) and `U` (or ⇧⌘Z) does it again
  (`rift undo` with the `redo` file the undo answered; a new change forgets
  what could be done again, also what an undo asked before it and still on its
  way would let `U` do, and a change refused whole gives that back). Each
  shows on the screen at once, and the program's answer confirms it or puts it
  back; then only the files it changed are read again. While something waits,
  what would take it off the screen (closing its file, folding its space, `b`,
  `H` / `L`, `m`, `d`, `f`, `/`, another paste or drop) is held back, with a
  word in the footer, and the clipboard dragged over Rift lands nowhere (the
  footer says why); `l` opens and Enter keeps, so `l` never keeps by mistake.
  Waiting code keeps the text of the lines it goes beside and follows them
  when the diff is read again; when they're gone it can't be kept. Its space
  stays shown until Enter or Esc, wherever the SP view goes. `d` remembers the
  file as it was when it asked: if it changed before yes, nothing is thrown
  away. Its question says what goes in plain words ("Throw away the change at
  line 40 of app.ts?", "Lines 40–42 go back to how they were before.", "Delete
  notes.md? It's new, so throwing its change away deletes it.", one line a
  file for several), and `d` on one half of a replaced line takes its
  unreviewed other half too, so the line goes back whole.
- **Rift:** everything it reads and changes goes through the `rift` program
  (on PATH, else `~/.local/bin` or `~/.cargo/bin`), one run per machine for
  every folder of the spaces it shows (git.js's folders): `rift scan` for the
  files (with how many of each one's changed lines are staged), `rift diff`
  for each open file (every changed line says whether it's staged),
  `rift show` for a place, `rift places` for `file:line` text, `rift patch`
  for what a change would do, `rift apply` to make it, `rift stage` for `m`,
  `rift discard` for `d`, `rift undo` for `u` and `U`, and `rift grep --all`
  for `/` (every line the diffs show, in the files whose diff isn't read; one
  at a time, the newest text next; a machine it fails on leaves those files
  unknown, so `n` and `N` open them to look, closing one they opened and found
  nothing in, and the find says why in red, `rift is older than RAM` when that
  rift refuses `--all`; it's asked again 5 s on, at a draw or a key); what it
  compares goes along as `--source` (`diff`, `todo`, `staged`, or `show` with
  its commit). It answers in JSON; a refusal has a code, a sentence and a line
  of help, and stays on the footer until the next key (a search's goes on the
  find instead); a machine whose git is older than 2.17 (`old_git`) is said
  once, on its first folder, until its git answers. Each folder's answer says
  which folder it is for, as given (`given`), since its real path can be
  spelled otherwise (`/private/tmp`, a link, a name's case on a Mac's disk).
  It reads again what RAM's git watch says changed: the scan, then the open
  diffs of the files that changed (everything of a repository whose HEAD,
  branch or config moved), and every 5 s another machine's folders; a folder
  of this computer it shows that isn't a repository has its `.git` read every
  2 s while the window is active (see lazygit). The spaces it shows are SP's
  (`ram.sp`) and the ones linked to it (`ram.rift.links`, one list per space);
  a diff that closed only because its space left opens again when the space is
  back. A pick's files are written to `$TMPDIR/rift-out` (else
  `/tmp/rift-out-<uid>`) as the pick changes: one with the message
  (`rift-<hash>.json`, for `c m`), one with just the code
  (`rift-<hash>.<ext>`, for `c y`; neither ever written over: a file an agent
  changed keeps its text, and the new one gets `-2`), and for lines the one a
  drag carries, `rift-lines-<the JSON's hash>.txt`, made new each time (`-2`,
  `-3`… when the name is taken), since Herdr fixes a drag's file when it
  starts. Each reaches its place whole: its text goes into a temp beside it
  (`.rift-….part`), which then takes the name in one step (`ln`, which never
  goes over a file there), so nothing reads half a file. This computer's text
  never goes on a command line: Herdr's `writeTextFile` writes the temp (in
  parts of at most 1 MiB, joined with `cat`) and the script gets only paths;
  another machine's goes in pieces of at most 100,000 bytes, one command each
  (Linux refuses an argument over 128 KiB). Each write checks that the folder
  is still Rift's (not a link, the person's, `chmod 700`), and a folder gone
  is said and made again before the next write. A pick whose files couldn't
  all be written is tried again 5 s later at a draw (then 10 s, 20 s… up to a
  minute), and at once for `c m`, `c y` or a press on it. The drag's file
  holds the JSON; while the drag is held Rift writes it again as just the code
  when ⇧ goes down and as the JSON when it goes up, one write at a time
  (Herdr's `writeTextFile` swaps this computer's whole, given what it held;
  another machine's: a temp there, then `mv` over it), and the bottom line
  says what the file holds once a write has landed (`Writing just the code…`
  until then): from the window's pointer moves at a new place (a Mac repeats
  the last move every 16 ms with the keys held then), the side column's
  `on_modifiers_changed` (it has the keyboard, which the press asked for) and
  the release's own keys, whose write starts in the release itself, before
  Herdr drops the file (a terminal on another machine copies it only after the
  drop). Let go, it's never written again: it's the agent's, and the next drag
  of that pick gets a new file. A press on a row that isn't picked picks it
  (the cursor there, the marks gone), so a drag carries it; a press on a
  marked row keeps every mark; the click, on release, does the rest. Who made
  a change: every agent Herdr shows working (or waiting on you) in any space
  with a folder in that repository (on that machine: one at the same path on
  another machine is another repository) in the 15 s before RAM's git watch
  saw the file change, or the agent whose answer Rift kept (its `from`), each
  kept with its time until the file has nothing left to commit. A change is
  new counts, or the file new in git's list; a file git doesn't track yet has
  no counts (`?`, whatever its edits), so once it's in the list its changes
  are RAM's watch seeing it written (this computer's watched repos). A review
  changes git's letters, not the file: nobody is added, a new file staged or
  unstaged included. What a repository shows the first time Rift sees it (Rift
  starting, a space opened on it) was there before, and a look that fails for
  a moment (over ssh) forgets nothing; a file changed before Rift started, or
  by no agent (you, a `git pull`, a formatter), has no name. Nothing of it is
  written down.
- The clipboard button writes the clipboard to `$TMPDIR/rift-out`
  (`clip-<hash>.txt`, as Rift writes its files) when the pointer reaches it,
  so its drag carries that file (not for more than Rift's MAX_OUT, 524,288
  characters: that's never hashed nor written, and the button neither drags
  nor edits it); a click opens it in `$EDITOR` in a tab of the space on screen
  (see Tools; labelled `ram.clip=<path>`), and when that tab's terminal is
  gone, the file goes back on the clipboard if it changed. On Linux under
  Wayland, with wl-clipboard installed,
  `wl-copy -t 'text/plain;charset=utf-8' < <file>` puts it on the clipboard
  (`-n` leaves out a last newline the clipboard didn't have), with Herdr's
  window in front or in the back, since it goes through the compositor's
  data-control, and `wl-paste -n -t text` reads it back (their `cksum`s
  compared); the text never goes on a command line, and `wl-copy` stays in the
  background serving it until something else is copied. Elsewhere (a Mac, X11,
  no wl-clipboard, a `wl-copy` that fails) Herdr writes it and reads it back,
  and while it isn't there writes it again 250 ms on, 8 times, then each
  second while the window is active; on Wayland only while the window is
  active (Herdr's write does nothing there without the pointer or the
  keyboard, and its read says what the clipboard held as the window went), so
  quit with the window in the back, it's written once the window is active
  again. Something else copied meanwhile stays.
- ⌘+ / ⌘− change the terminals' text size in settings.json (`font_size`, 1 a
  step, 8 to 32, as Settings does); RAM's panels keep their size.

**Built from:**

- `layouts/ram.json`: column `ram-root` (`titlebar: none`, theme `ram`,
  `terminal_menu: ram-menu`, `toast: ram-toast`, background gradient `#08110c`
  to `#050806`, not resizable) with block `ram-map` (mod `ram`, 74px,
  `window_drag`), row `ram-work` (resizable: its 10px gap is the drag handle)
  holding block `sidebar` (mod `ram`, role `side`, min 240) and column
  `ram-main`: `ram-terminals` (`tab: active`, weight 2, cards with a 1px
  `#24402f` border, amber on focus, `lone`), and `ram-rams` (role `rams`,
  weight 1, min 190: a stick's fixed parts and a row in each half, hidden);
  last, block `ram-hint` (mod `ram`, role `hint`, 26px), the hint bar along
  the bottom. `ctrl-b b` toggles `sidebar`.
- `mods/ram/` is one mod in roles: none = the strip, which sizes the blocks
  for the view (`layout.resize`, `layout.show`/`hide`), keeps each view's side
  column shown or hidden (it watches `sidebar`'s `hidden` in `layout()`, since
  `^b b` is Herdr's `layout.toggle`), keeps the running commands (`ram.procs`)
  and follow's return address (`ram.ret`), and is the only copy with the
  command loop (`ram.<command>` from `nextCommand()`: meta, space, git, rg,
  follow, bp, peek (the sticks), changes, credits, settings, files, stack,
  keys, clip, zoom and back); `side`; `rams`; `hint` (the hint bar); and the
  dialogs `lang`, `git-init`, `search` (also `ram-search`'s tab), `credits`,
  `settings`, `keys` (the key list) and Files' `file-menu`, `file-ask`,
  `file-preview` and `file-jump`. Its mod.json is
  `{"place": "none", "focusable": true}`, so `pane.go` can give a copy the
  keyboard (it gets `"focus"` from `nextCommand()`; the side column keeps it,
  the others hand it back). Each copy has one timer (`ui.js` `Ticker`): its
  jobs say when they can next find something, and it sleeps until the soonest
  (none: until a draw or a batch of a watched repo wakes it). `main.js` draws
  the views (the sticks' row past 32 sticks draws only the sticks within the
  copy's width of what shows, each way); `halves.js` STACK's and HEAP's halves
  (the divider, each half's scrolling, only the rows on screen and two of the
  median row's height past each edge drawn, counted on whole screen pixels as
  GPUI lays them out) and the gold pins (as many as fit inside a row's
  padding, on screen pixels); `pointers.js` keeps SP, BP and the other places
  (shared state, since Herdr shows one tab per space); `procs.js` the running
  commands (`terminals()`: a shell whose foreground program isn't the shell,
  never an agent's terminal; their last lines from `hc read`); `gitinit.js`
  GIT's dialog; `credits.js` the credits; `settings.js` the settings window;
  `files.js` Files and its windows; `fileops.js` Files' scripts, the listing's
  parser, sorting and paths; `filekeys.js` Files' keys (`FILE_KEYS`; `ON`, the
  keys an entry has on one system only: Linux's `^c` `^v`, a Mac's `^c` for
  `q`); `keys.js` the key list; `keytext.js` how RAM writes every key (a Mac's
  way or Linux's) and how a line you type in takes keys (the same file in
  `mods/ram-menu` and in the key bar's folder, since a mod can't import
  another mod's files; `tests/verify.mjs` checks the copies are the same);
  `search.js` the search window (its run script, the preview, the keys, the
  replace and its two scripts; Tab, Shift-Tab and Esc bound with
  `cx.bind_keys` in its own key context); `ram-search` the shell entry for a
  file list; `all.js` the main stick (its tree past 200 rows draws the spaces'
  groups on screen and those within two median groups' height of each edge,
  the rest as empty boxes of their height); `rift.js` Rift (the panel, and its
  error window, question and right-click menus: roles `rift-error`,
  `rift-ask`, `rift-menu`); `riftkeys.js` its keys (`RIFT_KEYS`, Files'
  wherever they do the same; `RIFT_ON` as Files' `ON`); `widths.js` how wide
  GPUI lays out a run of monospaced text on each platform, so Rift wraps where
  GPUI would; `git.js` branch and counts per space (`git status`,
  `git rev-parse`, `git diff --numstat`; again on `watchFolder` changes of a
  repo's work tree and its git folder, and every minute; one look per place
  for every copy); `model.js` the agents and exit history, grouped once a
  scene (`heapOf()`, `faultsIn()`, `doneIn()`); `ui.js` the colors, small
  parts, the hints (`hint()` on a part, `hintLine()` for a dialog,
  `beginHints()` and `endHints()` around every render) and one render's reads
  of Herdr (`beginFrame()` and `endFrame()`: each asked once a render);
  `langs.js` LANG: the language table (name, GitHub's color, kind, extensions,
  file names), `git ls-tree -r -l -z --full-tree HEAD` at the repo's top on
  its machine (again when HEAD moves), the summary and the dialog (role
  `lang`, modes `list`, `files`, `ext`); `arrow.svg` the frames' arrow head,
  `find.svg` Find's icon, `view.svg` and `behavior.svg` the settings'
  sections', and `icons/` the line icons: Files', Rift's robot, link, find,
  undo and redo (Lucide's undo-2 and redo-2, under the ISC License: NOTICE),
  the clipboard's and the check Settings and Rift tick with (24-unit, drawn in
  `currentColor`).
- The `rift` program (Rust, its own repo:
  https://github.com/officialparacite/rift) does Rift's reading and changing:
  `scan`, `diff`, `show`, `places`, `patch`, `apply`, `stage`, `discard`,
  `undo` (which answers with a `redo`) and `grep` (and `check` and `propose`
  for messages made elsewhere), each answering in JSON (errors too, with a
  code and a line of help); it compares `diff`, `todo`, `staged` or a commit
  (`--source`), needs git 2.17 or newer and refuses an older one (`old_git`)
  before anything is written. Its messages are in that repo's
  `docs/protocol.md`.
- Shared state: `ram.zoom` (`meta` for the SP view, else the BP view),
  `ram.sp` (SP: space, tab, pane), `ram.bp` (each space's BP tab), `ram.frame`
  (the space you work in), `ram.came` (where you were when a tool's tab
  showed), `ram.goto` (what the next view change shows), `ram.ret` (follow's
  return address), `ram.sticks` (the SP view's `P`), `ram.procs` (the running
  commands), `ram.side` (dragged widths), `ram.side.hidden` (where you hid the
  side column), `ram.all.fold` (the main stick's folded spaces), `ram.follow`,
  `ram.opening`, `ram.tool.made` (the tab RAM just made for a tool, a tool's
  from the start), `ram.tool.open` (what GIT's dialog picked), `ram.git.again`
  (a folder git init made a repo), `ram.lang.include` (what else LANG counts:
  language names and `.ext`s), `ram.search.last` (each space's last search,
  and the window's look and divider), `ram.search.top` (the newest search
  window), `ram.settings.top` (the newest settings window), `ram.files.on`
  (where each view shows Files), `ram.files.where` (each place's machine and
  folder), `ram.files.do` (what a Files window answered), `ram.files.hidden`,
  `ram.files.sort`, `ram.files.bar` (Files' keys for the hint bar),
  `ram.files.claim` (when `^b F` last asked for the keyboard), `ram.rift.on`
  (where each view shows Rift), `ram.rift.links` (the spaces each space shows
  beside it), `ram.rift.source` (what it compares), `ram.rift.open` (the files
  whose diffs are open), `ram.rift.wrap`, `ram.rift.split`, `ram.rift.bar`
  (Rift's keys for the hint bar), `ram.rift.do` (what a Rift window answered),
  `ram.rift.claim` (when `^b d` last asked for the keyboard), `ram.menu.hint`
  (the lit menu item's words), `ram.kb.took` (when the side column last took
  the keyboard: a RAM dialog or menu open since then takes it back),
  `ram.clip.drag` (the clipboard button's drag on its way), `ram.clip.edits`
  (the clipboards open in an editor), `ram.alerts` (agent notifications: off
  when false), `ram.keys.top` (the newest key list), `ram.hint` (the parts
  under the pointer: id, words, key, how deep, the dialog and the copy that
  drew them; kept on disk with the rest, so the hint bar clears it when it
  starts), and `navigate.space` (`{id, at}`, set by the key bar).
- Commands: `tab.select`, `space.select`, `pane.focus`, `pane.go`, `tab.move`,
  `space.move`, `tab.close`, `tab.rename`, `space.rename`, `space.new`,
  `tab.new` (a language's file, search's editor; GIT's dialog outside RAM),
  `agent.focus`, `terminal.peek`, `terminal.copy`, `terminal.paste`,
  `pane.close`, `layout.resize`, `layout.show`, `layout.hide`,
  `layout.toggle`, `mod.open` (machine-add), `app.settings`, `app.help` and
  `app.palette` (Settings, Keys and Commands), `terminal.search` (Find);
  `setAgentOrder()` on every render. lazygit's and the clipboard editor's tabs
  are made with
  `herdr-app do tab.new --space --name --folder --argv '["exec", ...]'` (so
  quitting the program closes its tab), then labelled with `hc label`. It also
  runs `hc machine ls --json` (when Herdr's list of machines changes, and
  every 15 s while the window is active and one isn't connected and ready, or
  hc's last answer failed), `hc ls --all --json`, `hc read` (the running
  commands' last lines, every 2 s while one runs and the window is active),
  and for GIT's dialog `git var GIT_DEFAULT_BRANCH`,
  `lazygit --print-config-dir` (then it reads lazygit's `state.yml`) and, when
  you press Create, `git init`; and on Linux, when the clipboard's editor
  quits with its text changed, an `sh -c` that on Wayland, with wl-clipboard
  there, runs `wl-copy`, `wl-paste` and `cksum` on its file. Search runs
  `sh -c` (ripgrep, fzf, awk), `bat`, `rg --json` and `cat`, `kill` and `rm`
  on its own folders in `$TMPDIR`; a replace `readTextFile` and
  `writeTextFile`, and for a big file its own `sh -c` (awk, `cksum`, `cp -p`,
  `mv`). Files runs its scripts with `sh -c` on the machine shown,
  `file --mime-type`, `open` or `xdg-open` (on a Mac `qlmanage` for Quick
  Look), `scp` between machines, `fd` or `find`, `fzf` and `zoxide`, and
  `tab.new` (a terminal in the folder, `$EDITOR` on a file) and `space.new`
  (the folder as a space). No mod opens a network connection itself: Files'
  `scp` reaches only the person's own machines, and a click on the credits'
  address hands it to the browser (`cx.open_url`).
- `mods/ram-menu`: the terminals' right-click menu, named by the layout root's
  `terminal_menu`. Herdr opens it as a popup with
  `{tab: "pane", target: {pane, terminal}}` (its mod.json makes it 270x300).
  Copy and Paste run `pane.focus` on that pane (or terminal), then
  `terminal.copy` / `terminal.paste`, then close the menu, since those act on
  the focused terminal; the rest are Herdr's own menu items, each with its
  key.
- `mods/ram-toast`: the notification cards, named by the layout root's
  `toast`. It is Herdr's own `toast` mod (its dot, title and first line, a
  login notice's command with Copy; a click runs the card's action and closes
  it) with one switch: while `ram.alerts` is false (Settings' Agent
  notifications), a card whose action is `agent.focus` (an agent needs you or
  finished) closes in `init`, before it's drawn, and one showing when it's
  turned off closes just after. Herdr gives a layout's own card a fixed
  340x72, room for one line of the text, so a card cut short (a second line,
  or more than fits) without an action says `Click to read it all`, and a
  click opens the notice whole in a dialog of the same mod (`props.notice`)
  with Copy and Close.
- `mods/prefix` + `keys.json` (the bar's name is `NAME` in its main.js and
  `BAR` in `mods/ram/ui.js`): `global` binds `ctrl-b` → `mod.open:prefix` and
  ⌘+/⌘− → `mod.open:text-bigger` / `text-smaller`. The second keys are the
  `mod:prefix` section, each `prefix.<command>[:<first argument>]`; Herdr runs
  a bound key as that binding, so it reaches the bar's `nextCommand()` as its
  action and never its `on_key_down`. The bar runs it once
  (`run(command, {<first arg name from commands()>: value})`, digits become
  numbers), then closes: closed first, it would hand the keyboard back to a
  mod block that had it (RAM's side column) before a `pane.go` away from it
  ran, and the block would take it back after. Extras: `prefix.passthrough`
  (`hc keys <terminal> ctrl+b`), `prefix.worktree` (the shipped `worktree`
  dialog), `prefix.lazygit` (`ram.git` in RAM, else a lazygit tab at the
  focused terminal's repo), `prefix.rg` (`ram.rg` in RAM, else RAM's search
  window, mod `ram` role `search`, for the focused terminal), `prefix.newmenu`
  (the new-tab menu), `prefix.tab.left` / `tab.right` and
  `space.earlier` / `space.later` (`tab.move` / `space.move` one place) and
  `prefix.navigate`, which maps each later action back to its key (`j` is
  `pane.go:down`). A folder that isn't a repo gets RAM's GIT dialog (mod
  `ram`, role `git-init`) from `prefix.lazygit` too. In RAM,
  `space.next` / `space.prev` and navigate show a space at its BP (shared
  `ram.bp`), and `app.help` (`?`) opens RAM's key list (`ram.keys`) instead of
  Herdr's. The bar's overlay is a frameless popup whose root is
  `w_full().h(4000).justify_end()`, so Herdr clips it to the window and the
  bar lands on the bottom edge. `prefix.find` (`^b r`) turns the bar into its
  finder: a line you type in (`keytext.js` `editLine()`, the search field's
  keys) over the keys it lists, matched by fzf's rule (the letters in order)
  on each key's words (its area and label; words apart match apart, in any
  order) or on the key itself, the matched letters lit: a query that is a key
  as the bar writes it (`v`, `T`, `^b`, `<`, `Space`) puts that key first, and
  one that is only a key's spelling in `keys.json` (`space`, `shift-c`) finds
  it after every key whose words match, so `space` lists the spaces' keys
  first. Enter or a click runs the chosen key through the same path a key
  press takes, so `^b w` there turns the bar into navigate mode. While the
  line is open the bar's layer claims every `prefix.*` action with `on_action`
  (the innermost element that names an action handles it, before Herdr's
  window sends it to `nextCommand()`), so a bound key typed there lands in the
  order it came; one that reaches `nextCommand()` anyway is typed from there.
  The bar opens with its line when it's opened with props `{find: true}`:
  Keys' ⇧-click opens it so, with `openOverlay` and the overlay its mod.json
  gives `mod.open`, which takes no props. It writes keys with its own copy of
  `keytext.js`.
- `mods/text-bigger`, `mods/text-smaller`: empty frameless windows that, on
  open, step `font_size` in settings.json (read, edit, `writeTextFile` with
  the old text, up to 3 tries; a file that doesn't parse is left alone) and
  close.
- `nvim/` (optional): described in README.md.

**Install (for an agent):**

This branch is the owner's exact setup for the owner's own machines (the
`main` branch is the shared package). Here the owner's choice replaces Herdr's
usual rules for someone else's layout: the keymap is replaced, not merged, and
no keybind of the old one is kept; older copies of these mods are replaced,
not renamed. Everything replaced goes first to
`~/.config/herdr-app/.backup-ram-<time>/` (one `<time>` for the whole install,
`date +%Y%m%d%H%M%S`).

1. Read every file first. Tell the person: RAM runs `git` (status, diff) in
   their spaces' repos and, only when they press Create in GIT's dialog,
   `git init`; it runs `hc` and `herdr-app do`, and for search ripgrep, fzf
   and bat (its runs write their results to `$TMPDIR`), and reads lazygit's
   `state.yml`. Files runs the commands its actions show (`ls`, `mkdir`, `mv`,
   `cp`, `ln`, `rm`, the Trash's), `scp` between the person's machines,
   `file`, `open` or `xdg-open`, and fd, fzf and zoxide for its jumps. Rift
   runs the `rift` program, which runs `git` and changes only what they say: a
   change they keep (`git apply`), what they mark reviewed (reviewed is
   staged: `git add`, `git reset`, `git update-index`) and what they throw
   away (`git checkout`, or the file written back without those lines); it
   keeps its messages and undo files in `$TMPDIR`. The clipboard button writes
   the clipboard there too, and opens it in `$EDITOR` only on a click; on
   Linux under Wayland it puts what the editor saved back with `wl-copy` (from
   that file) and reads it back with `wl-paste`. Nothing else reaches the
   network.
2. Install the tools and the editor the person picks (Watch out: the tools,
   the editor, Linux).
3. Copy `layouts/ram.json`, `layouts/ram.svg` and `themes/ram.json` to the
   same paths in `~/.config/herdr-app`. Then each of `mods/ram`,
   `mods/ram-menu`, `mods/ram-toast`, `mods/prefix`, `mods/text-bigger` and
   `mods/text-smaller`: copy it next to `mods/` (without `gpui-kit.d.ts`,
   `herdr.d.ts` and `jsconfig.json`), move the old one into the backup, then
   move the new one in whole. Link `~/.config/herdr-app/mods/ram/ram-search`
   as `ram-search` in a folder on the login shell's PATH (`~/.local/bin`), and
   `~/.cargo/bin/rift` (Watch out: the tools) as `rift` there too.
4. Then replace `keys.json` with this one, the old one into the backup: the
   same file on the Mac and on Linux.
5. With Neovim on LazyVim: copy `nvim/`'s files to the same paths under
   `~/.config/nvim`, keeping any file they change as `<file>.bak-<time>`. On
   Omarchy only RAM's own go in: its schemes
   (`lua/plugins/herdr/colors/herdr-ram.lua`,
   `lua/plugins/herdr/lua/lualine/themes/herdr-ram.lua`) and
   `ram = "herdr-ram",` in the `BY_LAYOUT` of the `lua/config/herdr_theme.lua`
   there (Traveler's install brought one; with none,
   `lua/config/herdr_theme.lua` and `lua/plugins/herdr.lua` go in too: they do
   the switching); never `aether.lua` or `colorscheme.lua`: Omarchy's theme
   brings its own.
6. `herdr-app check` each mod; when they all pass,
   `herdr-app do layout.switch '{"name":"ram"}'`.
7. If `~/.config/herdr-app` is a git repo with an allowlist `.gitignore`, add
   `!/mods/<name>/` for each new mod and commit only the new files.
8. Confirm `herdr-app status` shows no errors with `ram` shown, and that
   `RAM_HOME=~/.config/herdr-app node tests/verify.mjs` and
   `RAM_HOME=~/.config/herdr-app node tests/rift-e2e.mjs` pass.

**Watch out:**

- The tools: adding RAM installs everything it uses, so every key works from
  the start. Check what's there first (`command -v`, and `git --version`: RAM
  and rift need git 2.17 or newer), tell the person what's missing and how
  you'll install it, ask once, then install it the device's own way. RAM needs
  git, lazygit (`^b g`), for search (`^b /`) ripgrep, fzf and bat, and for
  Files' jumps (`z`, `Z`) fd and zoxide (without fd, `z` lists with `find`).
  Homebrew, where there is one, has all of them:
  `brew install git lazygit ripgrep fzf bat fd zoxide`. On Omarchy and Arch
  pacman has them too:
  `sudo pacman -S --needed git lazygit ripgrep fzf bat fd zoxide`, with
  `wl-clipboard` added whatever the editor: on Wayland RAM puts the
  clipboard's edited text back with its `wl-copy` and reads it back with its
  `wl-paste` (without them that waits until Herdr's window is in front again),
  Neovim's clipboard uses them too, and Omarchy ships it. Debian and Ubuntu
  call bat `batcat` and fd `fdfind` (link them as `bat` and `fd`), and have
  `wl-clipboard` too. Rift (`^b d`) needs the `rift` program, built with
  Rust's `cargo` (Homebrew's `rust`, the system's rust package, or rustup):
  `cargo install --git https://github.com/officialparacite/rift` (with
  `--force` over a rift installed before: an older one can't do all RAM asks,
  and Rift's find says `rift too old`), then link `~/.cargo/bin/rift` as
  `rift` into `~/.local/bin`; without it Rift says so and how to get it. hunk
  and rg-fzf (and the jq it needs) aren't part of RAM any more; leave an
  installed one as it is.
- The editor: LANG, search and the clipboard button open files in `$EDITOR`,
  so ask the person which editor they want: Neovim, set up with LazyVim and
  RAM's theme (`nvim/`), or Fresh (https://github.com/sinelaw/fresh), which
  works like a desktop editor and has no learning curve. Install it if it's
  missing (Homebrew's `neovim` or `fresh-editor`; else the system's Neovim
  package, or Fresh's installer:
  `curl -fsSL https://raw.githubusercontent.com/sinelaw/fresh/refs/heads/master/scripts/install.sh | sh`).
  Make it `EDITOR` in the login shell's startup file, asking first when
  `EDITOR` already names another editor. For Neovim with no `~/.config/nvim`
  yet, start it from LazyVim's starter
  (`git clone https://github.com/LazyVim/starter ~/.config/nvim`, then delete
  its `.git`) before the theme files go in; a config that isn't LazyVim (no
  `lua/config/lazy.lua`) keeps its own look, without RAM's theme files.
- Linux: one codebase and one `keys.json` for both; what differs is checked,
  not assumed. Keys are written Linux's way there (`^`, `Alt-`, `⇧`, `Super-`:
  Herdr's `cmd-` keys are the Super key), and Super-⌫, which Omarchy keeps, is
  left out of RAM's lists (typed lines clear with Ctrl-Shift-Backspace there).
  Omarchy's clipboard keys also turn a person's Super+C and Super+V into
  Ctrl+C and Ctrl+V for Herdr's window, which it doesn't count as a terminal,
  so on Linux Files and Rift take `^c` and `^v` as copy and paste (as Linux's
  file managers do), and `^c` doesn't leave them there: `q` and Esc do.
  Herdr's Linux file watch skips ignored folders and refuses a tree of over
  4096 folders: RAM looks at such a repo every 2 s while the window is active,
  and tries the watch again every minute. On Wayland Herdr's own clipboard
  write does nothing while its window has neither the pointer nor the
  keyboard, so the clipboard's editor goes back by `wl-copy` (wl-clipboard).
  Fonts and row heights differ from a Mac's, so RAM measures them (Rift's rows
  and text widths, the halves' pixels) rather than assume them. With no
  `$TMPDIR`, Rift's files go to `/tmp/rift-out-<uid>`.
- Never test by driving a window someone is using: `^b` keys act on the
  focused pane, tab and space, and RAM's own resizes move their columns.
  `tests/verify.mjs` checks the mods with a stand-in for Herdr instead; for
  the real app, run a copy of Herdr of its own (`HERDR_APP_HOME`,
  `HC_SESSION`, `XDG_STATE_HOME`, `XDG_DATA_HOME`) where nobody works.
- A key keys.json binds never reaches the focused mod's `on_key_down`; it
  arrives at `nextCommand()` as its action, unless the focused element names
  that action with `on_action` (one listener an element, matched by name: the
  innermost one that names it handles it, and it goes no further). The key
  bar's finder line takes typed keys that way. Esc in a popup is Herdr's
  `overlay.close`, so the bar only gets `close()`.
- `on_size_change` reports screen points; `w()`/`h()` and layout px are
  design px, which the zoom setting scales. Divide by `settings().zoom`.
- Nothing may run past a stick's edge: every row is sized in JS to the
  stick's inner width (monospace text is 0.6 em a character). A frame's arrow
  shortens first (26 down to 12, x1.25), then its blocks narrow to three
  letters, then `+n` counts the rest; FAULT n turns into `!n`, then `@machine`
  goes; heap rows drop the state's word before the name truncates.
- Draw symbols that must line up (the arrow head is `arrow.svg`, centered with
  its line by flex): a glyph placed with absolute offsets sits off the line.
- Rows of a `v_virtual_list` can't take clicks; the main stick's tree is a
  plain scrolling list for that reason. RAM draws no tooltips (the hint bar
  says it instead), and a hint is one line. GPUI keeps one hover handler per
  element: a part that has one of its own (a tab chip shows its `✕` on hover)
  hands it to `hint()`, and the copies' roots, which watch the pointer for
  drags, take none.
- Herdr refuses what a stand-in might allow: a handler's `cx` is good for that
  call only (after an `await`, use a task's own: `cx.spawn(async cx => …)`),
  and nothing may redraw or make state while drawing (`cx.notify()` throws in
  `render`, and so do focus and new inputs). An answer a dialog leaves in
  shared state is read in render and acted on just after, from
  `cx.timer.after(0, …)`: a task that awaits from render is stranded when that
  dialog closes in the same frame. Such an error only reaches Herdr's log, so
  in the app the action just stops. `tests/verify.mjs`'s stand-in refuses the
  same things.
- Herdr cuts a render off at 50 ms (the last picture that worked stays, with a
  red note), and each `spaces()`, `panes()`, `terminals()`, `theme()` or
  `shared()` call builds its answer anew: ask for each once a render, and keep
  what's costly to work out (Rift's rows, Files' sorted list) until what it's
  made from changes; sort a big list outside the render. A long list draws
  only what's near the screen, the rest as empty boxes of their size (the
  halves: the rows on screen and two of the median row's height past each
  edge; the sticks' row past 32 sticks: those within the copy's width of what
  shows, each way; the main stick's tree past 200 rows: the groups on screen
  and those within two median groups' height of each edge, as two of the
  tallest, a space with 150 changed files, would be hundreds of rows), and a
  row drawn in part must still track the copy's own scroll handle, or Herdr
  keeps the position in a handle of its own and the row jumps when it changes
  over. A render that's cut off is lost, but a `scroll_to_item` it asked still
  lands (the handle keeps it): ask it before drawing the rows, and keep what a
  drawing found out for later (which sticks it drew, the frame under the
  pointer) only once it's whole. Each call of a timer costs Herdr's engine its
  entry whatever it finds: one timer a copy, woken only when a job is due.
- A 1 px line drawn as a box's border must be its bottom border: GPUI's quad
  shaders (on Linux and on the Mac) give each pixel the border of the side its
  centre is on, and a box one pixel tall has its pixel's centre on its middle,
  so a top border draws nothing there. The halves' dashed line is a box of no
  height with `border_b(1)`. GPUI also rounds every length to whole screen
  pixels, so a list of rows ends where their rounded heights add up;
  `halves.js` counts them that way once it has measured the screen's scale.
- A part that lights on hover needs an id or a handler: GPUI redraws a plain
  part's light only at the window's next redraw (an input's caret blinks twice
  a second), so it lags. `v_virtual_list` rows take no handlers, so the key
  list gives each row an id; `tests/verify.mjs` fails on a part with neither.
- Tab never reaches the side column's `on_key_down` either: Files' Tab (the
  preview) is bound with `cx.bind_keys` in the column's own key context
  (`RamSide`), again at each `^b h`.
- Herdr knows a mod block has the keyboard only when `pane.go` moved it there,
  and only then hands it back there after a dialog or popup closes. A copy
  that takes the keys itself (`handle.focus()`) isn't known, so `^b l` and Esc
  from it do nothing: a click in Files moves the keyboard the way `^b h` does,
  and the way back is `pane.focus` on the pane the shown tab has focused. A
  `pane.go` while a popup is open (the key bar's own keys, a right-click menu)
  takes effect when it closes.
- The key bar runs its command before it closes, and closes in a `finally`:
  Herdr's `run` throws at once on arguments it refuses (a pane given as a
  number), and a bar left open would cover the window, taking every key and
  click until Esc. Closed first, Herdr would hand the keyboard back to the
  side column if it had it, then run the `pane.go` away from it, and the
  column's `"focus"` would arrive after and take the keys back (`^b l` needed
  two presses from Files, `^b n` left the keys there). `^b S` moves the keys
  away on purpose, so the column passes on the one `"focus"` that comes within
  500 ms of its `stack`.
- Herdr sizes its own `toast` mod's cards to their text but a layout's own
  card at 340x72, so RAM's card shows a notice's first line and opens one
  that's cut short whole on a click.
- Files on the clipboard are a Mac thing: Herdr on Linux reads only text and
  pictures from the clipboard, so `y` there copies the paths as text.
- A drag to reorder starts on the press and ends on the release, but a click's
  release doesn't always reach the row it began on (a click on a STACK space
  runs `tab.select`): a move with no button held (no `pressed_button`) ends
  the drag too, or the drop line follows the pointer after a plain click.
- During any drag in the window (Herdr's file drag from a Files row too) GPUI
  reads every part as not hovered, so a copy's root sees the pointer leave the
  moment one starts, and a release over a terminal never reaches the copy.
  Files therefore ends its own drag on a window-wide release
  (`on_window_mouse_up`, which hears it before the part under the pointer
  does, hence `cx.timer.after(0, …)`), not on leaving. What a mod gets while a
  drag is held (Herdr 0.1.20): `on_window_mouse_move` on every move, with that
  event's own modifiers (on a Mac also the last move again every 16 ms with
  its old keys while the pointer is still, so a move to the same place must
  not count); `on_modifiers_changed` only on the focus path (the focused
  element and its ancestors); the release (`on_window_mouse_up`) carries the
  keys and comes before the drop; a modifier alone never makes a `key_down`;
  Escape cancels the drag without telling the mod (the release still comes,
  nothing is dropped); and a mod's `on_drop` hears only drops from outside the
  app (Finder), never another mod's `drag_paths` drag.
- `exec` in a tool tab's argv makes quitting the program close the tab.
- `image()`/`svg()` paths are relative to the Herdr home: keep `mods/ram/...`.
  `herdr-app check` writes `gpui-kit.d.ts` and `jsconfig.json` into each mod;
  they are ignored here.
- Herdr shows one tab per space, so RAM keeps its pointers itself (`ram.sp`,
  `ram.bp`, shared) and shows a view's own place again when the view changes;
  until that place shows, nothing is taken for it.
- `^b b` (and Settings' side column row for the view you're in) is Herdr's
  `layout.toggle:sidebar`, so RAM learns of a show or hide from the layout and
  keeps it for the view shown. On a view change, one it hasn't seen yet
  belongs to the view being left, and RAM's own show or hide for the new view
  (waited for, up to 2 s) never counts as the person's; otherwise one view's
  setting leaks into the other.
- A hidden block's copy keeps running, timers too: the sticks' copy reads
  nothing while they're hidden.
- A command shows once Herdr's terminal list says a shell's foreground
  program isn't the shell, so one that starts and ends between two lists
  never shows. Herdr keeps "done, unseen" only for agents; RAM keeps the
  commands' own (`ram.procs`).
- `terminal.copy` and `terminal.paste` act on the focused terminal, and a
  right-click doesn't focus it: the menu focuses the right-clicked pane first.
- Search: `exec` gives a program's output only when it ends, so results stream
  through files: a run started in the background (every descriptor redirected,
  so `exec` returns at once; Herdr starts it in a session of its own, so
  `kill -- -$$` stops all of it) writes chunk files the window polls. macOS's
  awk cuts a line at its first NUL, so fields are split by `\x1f`. Tab and
  Shift-Tab never reach a mod's `on_key_down` (the UI kit's root takes them to
  move focus): bind them with `cx.bind_keys` in a key context of the window's
  own, on every open (a keys.json reload clears script bindings).
  `readTextFile` refuses text that isn't UTF-8: read such files with `cat`.
- Replace: `writeTextFile` takes at most 1 MiB of UTF-8, on the computer Herdr
  runs on, and `readTextFile` refuses the rest; that's why big and non-UTF-8
  files go through the script. ripgrep's JSON leaves a UTF-8 BOM out of line
  1's `lines.text` and transcodes UTF-16, so keep the BOM and refuse a file
  with a NUL. In tests, `rg --passthru -r` gives a whole file as ripgrep
  replaces it, but adds a line end to a last line that had none. macOS's `tr`
  refuses a file name that isn't UTF-8 unless `LC_ALL=C`.
- Rift's files: `exec` gives a program no stdin and passes every argument
  through this computer's `execve`, even with `on` (Herdr runs
  `hc exec … -- sh -c …` here, and the other machine's `sh` gets them as
  arguments again): Linux refuses one over 128 KiB, a Mac all of them with the
  environment over 1 MiB. So Rift never passes a whole text as one argument:
  this computer's files are written with `writeTextFile` (1 MiB at most a
  call; it makes a folder that isn't there, an ordinary 755 one, so Rift looks
  for its own first), another machine's go in pieces of at most 100,000 bytes,
  one command after another.
- Tested on Herdr 0.1.20 on macOS and on Linux (Omarchy, on Hyprland).
  Re-check after app updates.

**Done when:**

- Every mod passes `herdr-app check`, `node tests/verify.mjs`,
  `node tests/search-e2e.mjs`, `node tests/files-e2e.mjs` and
  `node tests/rift-e2e.mjs` pass, and `herdr-app status` shows no errors with
  `ram` shown.
- `command -v git lazygit rg fzf bat rift` finds each one, `git --version`
  says 2.17 or newer (and `fd` and `zoxide` when the person took them,
  `wl-copy` and `wl-paste` on Linux, `ram-search` once it's linked), and
  `$EDITOR` in a new login shell is the editor the person picked (`nvim` or
  `fresh`).
- `^b m` shows every space as a stick under the terminal with the main stick
  beside it, `SP▸` on the tab the SP view shows and a `BP▸` on each stick;
  `^b i` gives the terminal the room at the bright BP, with STACK and HEAP
  (two halves, a dashed line between them), `.rodata`, GIT and LANG beside it;
  switching back and forth, each view comes back to its own tab.
- In the SP view each stick's STACK and HEAP are two halves with a dashed line
  halfway between them; scrolling one leaves the other where it was, and
  nothing says `+n more`.
- `^b b` in the BP view hides its side column there only: `^b m` still shows
  the main stick, and `^b i` finds it hidden again. `P` in the SP view hides
  the sticks and gives the terminal their room; `^b d` brings the SP view's
  side column back.
- With follow on, in the SP view, an agent that asks takes SP there and `RET▸`
  marks where it was; answering takes SP back. In the BP view nothing moves.
- `^b r` turns the key bar into a line you type in: `next tab` lists `n`
  first, Enter runs it and the bar closes, and Esc closes it at once. A
  ⇧-click on the side column's Keys opens the same line.
- `^b g` opens lazygit at the space's repo and quitting it closes its tab; in
  a folder that isn't a repo it opens GIT's dialog, and Create makes it a repo
  and opens lazygit there.
- `^b d` in the SP view shows Rift with the changed files of the space SP
  shows; a click on one shows its diff in color; a marked line and `c j` copy
  its JSON; that JSON pasted back with `replace_with` filled (or its `code`
  edited in place) waits as a change that Enter keeps and `u` puts back; `m`
  on a file stages it (a green `✓`, and `git diff --cached` shows it), and `b`
  to `todo` leaves it out until it changes again, while `b` again, to
  `staged`, shows it; `u` takes the review back and `U` does it again.
- A command run in a shell tab shows in HEAP while it runs; one that ends in
  another tab stays Done, with a cyan `+1` on its space, until you look at
  that tab. An agent started in a shell tab is one row: a command until its
  first report, then the agent, never Done.
- In the BP view, LANG (under GIT) shows the repo's languages with the same
  shares GitHub would give its committed code; `ext` and a tick on YAML makes
  YAML count; a file with no extension makes a gray piece of its bar; a click
  on LANG lists the languages, and a language's file opens in `$EDITOR`.
- `^b /` opens the search window at the space's repo: typing shows the matches
  as they come, the preview shows the file at the line, Enter puts the picked
  files at the prompt of the terminal you came from, and Esc closes it.
- With `Ctrl-R` and a new text, the list strikes each match out with its new
  text after it; `Alt-A` and Enter replace every listed line and the preview
  shows the files as they are now; `Alt-Z` puts them back. `Ctrl-R` again
  turns replace off, and the next `^b /` opens to search.
- `^b w`, `j` shows the next space at once, with a cyan outline on it while
  navigating; `l` shows its next tab, `L` the pane to the right, and Esc goes
  back to where you started.
- `^b h` gives the side column the keyboard: Enter on a row does what its
  click does, and Esc goes back to the terminal.
- `^b F` shows Files at the space's repo with the keyboard in it: `a`,
  `notes.md` and Enter make that file with the cursor on it, `d` and `y` move
  it to the Trash, and `u` brings it back. `/` and two letters light the
  matching names as you type, `f` narrows the list, and `z` with a few letters
  narrows the jump window as you type; Esc takes back one thing at a time,
  then gives the keyboard back.
- Dragging a file from Files onto a terminal types its path there (no Enter),
  and dragging it onto a folder in Files moves it.
- A click on a file in Files, then ⌘C, copies it, and `^b l` gives the
  keyboard back to the terminal in one press; `^b S` shows the stack with the
  keys in the terminal.
- The button after Files' home, or `g s`, goes back to the space's folder, and
  is dim there.
- With Agent notifications off (Settings, Notifications), an agent that needs
  you shows no card at the bottom right; the stack still marks its space with
  `FAULT`.
- `^b ?`, or the side column's Keys, opens RAM's key list with Files' keys in
  it; each row lights at once under the pointer, and typing filters it. A
  ⇧-click on Keys opens the key bar's finder instead.
- On Linux, the key list, the hint bar and the menus write no ⌘ or ⌥ (`^⇧C`,
  `Alt-F`, `Super-` for Herdr's `cmd-` keys), and the key list has no Super-⌫.
- Right-clicking a terminal offers Copy and Paste.
- Text copied in another app turns the strip's clipboard button red, and the
  pointer on it makes it plain again; a click opens it in `$EDITOR` in the
  space on screen (the button amber meanwhile), and quitting the editor puts
  what was saved on the clipboard (on Wayland by `wl-copy`, with Herdr's
  window in front or in the back) and goes back to the tab you were on.
- `^b o`, or a ⇧-click on the side column's Settings, opens RAM's Settings: a
  click on the BP view's side column row hides that column as `^b b` does, and
  Esc closes it. A plain click on Settings opens Herdr's.
- Hovering a STACK row shows on the hint bar, in gray, what it is and what a
  click does; off RAM's parts the bar lists the view's keys.
- A click on the strip's space name, or `^b R`, opens the credits, and Esc
  closes them; the side column's Find opens Herdr's find bar in the terminal
  you're in.
- ⌘+ makes the terminals' text bigger and leaves RAM's panels as they were.
- With the nvim files installed, nvim in a RAM pane loads `herdr-ram` with no
  `Normal` background, and the usual colorscheme in any other layout.
