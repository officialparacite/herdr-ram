# RAM

Work on many projects at once and see them all on one screen. Each space is
one project (a repo with its agents and terminals), drawn as a stick of RAM.
The SP view lines every space up below your terminal, so one glance shows
which agents are working, which need you (in red), what's running and what
changed in each repo. Click a stick to go there; the BP view gives the one you
work in the room. Comes with a file manager, lazygit, hunk, search and
replace, a ctrl-b key bar and a Neovim theme.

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
  needs you; long names truncate), one square `+`, and on the right a 26x26
  clipboard button (`icons/clipboard.svg`, amber while the clipboard has
  text), two fixed 40x26 view buttons with the views' pointers, `SP▸` (amber)
  and `BP▸` (white), the view you're in lit (`SP▸` red and pulsing while SP is
  on an agent that needs you), then a 26x26 settings button (`sliders.svg`).
  The left 100 points stay clear of the macOS window buttons.
- **The side column** (block `sidebar`) is 390px in the SP view and 340px in
  the BP view. Its edge drags (down to 240px), and each view keeps the width
  you leave it at and whether it shows (`^b b`, Settings).
- **The SP view:** the terminal on top (two thirds), under it every space as a
  stick (one third, block `ram-rams`, which `P` hides to give the terminal the
  room). A stick: a header (address, name, `◆n` open reviews, `@machine`,
  `FAULT n`, a cyan boxed `+n` for agents and commands that finished unseen),
  `STACK ↓ n`, one frame per tab (its pointers' mark, `*n` where a pointer
  points or `&n`, an arrow, then a block per agent or running command with its
  light and name, sub-agents smaller), free space, the heap (one row per agent
  and running command: light, `&n`, name, what it does or a command's last
  output line, its state) over `HEAP ↑ n`, the git line (`branch ↑2 ↓1 ±3 ⌂`,
  or `✓`, and a `+` for a new tab), and gold pins. The pointers' marks have a
  column of their own: `SP▸` (amber, pulsing) on the one tab the SP view
  shows, across all the sticks; `BP▸` on each space's work tab, white in the
  space you work in and dim in the others; `RET▸` (dim amber) on follow's
  return address while it's away; two on one tab by their initials (`SB▸`,
  `BR▸`). Sticks share one width, 200x1.25, narrowing to 128x1.25 before the
  row scrolls. Right of the last stick, a dashed 30x1.25 `+` (a new space);
  the space you're in has an amber outline, another machine's a dashed one.
  The side column is the **main stick** `0x00 @`: its STACK is every space
  with its changed files as a tree (letter, folder/name, `+added −removed`, an
  arrow folds a space, `+` makes a space; a click on a file opens its diff in
  Rift, and the files open there are lit), its HEAP every agent and command of
  every space (space name first), and its last line `@` with every repo's
  marks added up. Its header's `d rift` box (and `^b d`) puts Rift in its
  place; above it the column's top is a `Stack | Rift` switch (28x1.25), as
  with Files. Under it `.rodata` (other machines, `Add a machine`, `+`) and
  Settings / Keys / Commands / Find with their keys (`^b s`, `^b ?`, `^b :`
  and Find's, `⌘F` with Herdr's own keys on a Mac), or only their icons in a
  column too narrow for every key.
- **The BP view:** the terminal fills the rest. The side column has STACK
  (every space from `0x01` down, a white `◂BP` on the one you work in,
  `@machine`, FAULT, `◆n`, `+n`, and on its label row `^b w`, a `/ search`
  button drawn as the main stick's `d rift`, and `+` for a new space), HEAP
  (this space's agents and commands, the oldest at the bottom), `.rodata`, GIT
  (`repo · branch`, marks, changed files), HUNK, LANG and the keys row, which
  never gets cut off; lists that don't fit end in `+n more`.
- **Files** (`^b F`, or the switch at the side column's top, in either view):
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
  `RIFT` in cyan, what it compares as a small button (`diff`, `todo`, `show`,
  `show~n`; cyan when it isn't `diff`), a link button (`icons/link.svg`, with
  how many spaces are linked, amber when any are), the file count,
  `+added −removed`, a find button (Find…, Filter the files…, Search the lines
  the changes add…), a `?` for Rift's keys, the `w` and `‖` boxes), the rows,
  and a 20x1.25 footer. Rows: a space (20x1.25, drawn as the main stick's: a
  fold arrow when it has files, address, a link icon when it's linked, name,
  git marks), a repository's name and branch when a space has several, a file
  (17x1.25: `▸`, or `▾` in amber while its diff is open, its letter in the
  letter's color, dim folder, name (amber while open), a green `✓` when all of
  it is reviewed or `NN%` when some is, `+n` green, `−n` red, and when agents
  made it `icons/bot.svg` with their names in the muted color), and under each
  open file its diff (15x1.25 rows in the terminal font at 10.5x1.25: the
  number, `+`/`-`, the code in its syntax colors; added lines on `#0d2e18`
  with `#d6ffe0` text and `#1d6f36` behind the changed words, removed ones on
  `#3a1016`, `#ffd7dc` and `#8b1e2b`; reviewed (staged) ones darker, `#0a1c11`
  and `#15442a`, `#210c10` and `#531720`, their text at 0.62 opacity; a
  change's header `@@ start,count` and its section, raised, with a green `✓`
  when all its lines are reviewed). A space with nothing changed is only its
  row; a folder that can't be read gets a red line saying why, and a commit
  (`show`) a line with its subject and author. The cursor's row and marked
  rows are on the theme's `selected` color, a marked one with a 3x1.25 amber
  bar down its left edge, as Files draws them; nothing is outlined. A change
  waiting to go in comes first, under an amber `WAITING` head (red `WON'T FIT`
  when it doesn't) with `✓ keep` and `✕ drop` on it, its files and each change
  with a tick box, and pasted code waits at its line with a cyan bar (side by
  side too, the width of both sides; over marked lines, one copy after each
  run of them); its head dragged onto another line moves it there, an amber
  line showing where. Places come under a cyan `PLACES` head (`FOUND` for a
  search), each `path:lines` with its note, the open one's lines under it as
  the file is now. A note from a message is set off with an amber bar and
  wraps to the column. The footer says what's marked, waiting, found or
  filtered, a passing notice for 3 s, or what went wrong in red (a click opens
  the whole error, with Copy). After a first key (`g`, `c`) a which-key box
  lists the second keys. A right-click on a row opens Rift's menu there, drawn
  as Files' with a key per item, above the hint bar (scrolling when it's
  taller than the room). The clipboard button dragged over Rift: an amber line
  where it would land, or an amber outline round the list.
- **Files' windows:** the right-click menu, a 250px popup drawn as Herdr's
  menu, each item with its key (for what's marked: Open, Open with…, Preview,
  Rename, Copy, Cut, Paste, Copy path, Show in Finder, Open a terminal here,
  Open as a space, Search here, Move to the Trash, and Delete for good in red;
  on empty space New file or folder, Paste, the same places and Show hidden
  files; on the machine, every machine and its state); the question (0.44 of
  the window wide, as tall as it needs): a trash icon, the question, a note
  (red for `D`: it can't be undone), the names (40, then `+n more`), `Yes y`
  (`Delete y` in red for `D`) and `No n`; the preview (0.8 x 0.8): the file's
  icon, name, folder, size and date over the file in Herdr's read-only code
  view (the first 400 KB of a bigger one); the jump windows (0.7 x 0.6):
  `Jump to a file or folder in <folder>` or `Jump to a folder you use`, an
  amber field, `n of N`, and rows of 20x1.25 (folders cyan, the cursor's row
  lit).
- **The peek strip** (block `ram-peek`, BP view only), under the terminal and
  as tall as the side column from the line over `.rodata` down, so its top is
  on that line: a box for SP's tab (`SP▸`, the space and tab, what runs there,
  its state, and as many of its last lines as fit; a red border while an agent
  there needs you), and under a review opened from the BP view a box for where
  you came from (`↩`) on its left. No box repeats the tab you're on or another
  box; with nothing to show, or with `P` off, it hides. While the side column
  is hidden it keeps the height it had.
- **HUNK** (BP view, with a repo, between GIT and LANG): `HUNK` and how many
  (its `^b r` key where it fits) with a `+`, then one line per review RAM
  opened in this space: `◆` (amber for the one shown), what it shows, `✎n`
  notes, how long ago it opened (`now`, `5m`, `2h`, `3d`) and a hover `✕`.
  Other spaces' reviews aren't listed.
- **LANG** (BP view, with a repo, under HUNK): a line `LANG`, `n languages`
  and an `ext` box; a 6x1.25 bar of segments as wide as each language's share
  of the bytes (at least 2 px, 1 px apart, GitHub's colors, the darkest lifted
  45% toward white so they show on black); then the three biggest (a dot, the
  name, `90.9%`, `2 files`) and `+n more`. In a short column its rows give way
  first, then the whole section, while the stack and heap have room for three
  and two rows. A language opens a 500x420 dialog of its files (biggest first,
  their sizes; a click runs `tab.new` with
  `exec sh -c 'exec "${EDITOR:-vi}" "$1"' sh <path>` at the repo's top);
  `LANG` and `+n more` open the list of every language; `ext` the picker of
  the repo's data, prose and unknown types (a tick each, its extensions, files
  and size).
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
- **Settings** (the settings button or `^b o`): a dialog 0.9 x 0.86 of the
  window (room for settings to come), laid out as Herdr's own Settings: on the
  left `Settings`, `RAM` and the sections with their icons (`View`,
  `Behavior`, `Notifications`; the shown one raised, its icon amber); on the
  right the section's title and one line on what it covers, then its settings
  in groups by view (`SP VIEW`, `BP VIEW`, the one you're in marked `current`
  in amber; `BOTH VIEWS` for a setting that's the same in both), each a row
  with its name, a dim line on what it does, its `^b` key in a small box and a
  checkbox (amber with a check while on), the rows parted by lines and no
  wider than 700x1.25; a `✕` at the top right and a hint line at the bottom.
  View: the side column and the sticks for the SP view, the side column and
  the peek strip for the BP view. Behavior, for the SP view: Follow mode and
  Open tools in the BP view (`e`). Notifications, for both views: Agent
  notifications (on to start with; no key).
- **The hint bar** (block `ram-hint`, 26px, along the bottom): with the
  pointer on a part of RAM, what it is and what a click (or a drag,
  double-click or right-click) does, in the muted text color, and its key in
  amber on the right; with the pointer on nothing, the main keys of the view
  you're in, as many as fit (`^b i BP view`, `^b f follow`, `^b I BP here`,
  `^b d rift`, `^b / search`, `^b F files` (`^b S stack` while Files shows),
  `^b w navigate`, `^b o settings`, `^b ? all keys` in the SP view;
  `^b m SP view`, `^b h side column`, `^b w`, `^b /`, `^b F files` (or
  `^b S stack`), `^b g lazygit`, `^b r hunk`, `^b o`, `^b ?` in the BP view);
  while Files or Rift has the keyboard, `FILES` or `RIFT` (or `VISUAL`, a
  first key, or what you're typing) and its main keys instead, cut with `…`,
  `^b ?` last. While Rift's or Files' menu is open, the lit item's words.
  There are no tooltips. Every RAM dialog ends with a hint line of its own:
  its keys, or what's under the pointer.
- **The key list** (`^b ?` in RAM, the side column's Keys; `~`, F1 or the `?`
  button in Files and Rift for theirs only): a dialog 0.72 x 0.82 of the
  window: a keyboard icon, `Keys` (`Files' keys`, `Rift's keys`), a filter
  field, the count (`144 keys`) and a `✕`; then every key in words, one row
  per action (its keys in cyan, what it does, where it works in dim) under
  each group's name (RAM, Spaces, Tabs, Panes, Agents, Terminal, Window, then
  Files and Rift, their kinds of key in amber), keys written `^b /`, `⌘C`,
  `^⇧F` (`Super-` and `Alt-` off a Mac); no row lit until ↓; a hint line at
  the bottom.
- **The terminal menu** (right-click on a terminal, mod `ram-menu`): Copy and
  Paste, then Herdr's own items (split right and down, zoom, where
  right-clicks go, back to the parent, close pane), each with its key.
- **The key bar:** `ctrl-b` opens a full-width bar on the bottom edge,
  `popover` background, 1px amber top border, a `^b` badge and "then a key ·
  Esc cancels", then the keys grouped as tabs, spaces, panes, agents, git,
  search, RAM (only while RAM shows; its `P` reads `sticks` in the SP view and
  `peek` in the BP view) and app.

**How it behaves:**

- Agent states: working = green light (and a green dot runs along that tab's
  arrow); blocked = red light, a red heap row, `FAULT n` (or `!n`) on its
  stick and chip; done = cyan, a brighter block and heap row in the SP view
  and a cyan `+n` by its space; idle = dim. A running command is working until
  it ends, then done until you look at its tab. `SP▸` pulses while the window
  is active.
- The two views and their places: `^b m` (or `SP▸`) shows the SP view at SP
  (again: the BP view), `^b i` (or `BP▸`) the BP view at the bright BP. A view
  change shows that view's place, and nothing is taken for it until that has
  shown. SP is the tab the SP view shows: clicks there, `^b w` there and
  follow move it. A space's BP is the tab the BP view shows in it: tab changes
  in the BP view move it, and the space you're in there is the one you work in
  (its BP is the bright one). `^b I`, or a click on `SP▸`, moves the bright BP
  to SP's tab (from the SP view it shows there only with `e` on). A tool's tab
  (lazygit, a review) is never a BP: when it closes, RAM goes back to where
  you were when it showed, in that view.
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
- `e` (`^b e` or Settings' Open tools in the BP view, off by default): off, a
  tool opened from the SP view shows in its terminal (SP moves onto it and
  back when you quit it); on, the tools and `^b I` from the SP view go into
  the BP view.
- Settings: a click anywhere on a row ticks it; ↑↓ or `j` `k` move the outline
  (cyan), ← → or `h` `l` the sections (each from its first row), Enter or
  Space tick the outlined row, and `b`, `P`, `f` and `e` tick what their `^b`
  key changes in the view you're in. The side column's row for the view you're
  in runs `layout.toggle` (as `^b b` does); the other view's is kept for that
  view (`ram.side.hidden`) and nothing moves now. A newer settings window
  closes an older one (`ram.settings.top`); Esc or the `✕` closes it.
- Hints: every part that does something says so on `on_hover` (what it is,
  what a click does, its key); the bar shows the deepest part under the
  pointer (a badge inside a row, rather than the row), and a dialog's hints
  stay on that dialog's line. A part that goes away under the pointer never
  says it was left, so after each render a copy drops the hints of parts it no
  longer draws and refreshes the words of the rest (shared `ram.hint`).
- More keys: `^b r` hunk (the space's last review for its repo, else the menu;
  on a review, back where you came from, and the review stays open), `^b d`
  Rift with the keyboard (from the BP view: the SP view with Rift; it shows
  the SP view's side column if you hid it), `^b g` lazygit, `^b /` search,
  `^b P` what's under the terminal off or on (the sticks in the SP view, the
  peek strip in the BP view), `^b b` the side column (each view keeps its
  own), `^b o` settings, `^b y` the clipboard in `$EDITOR` (as the clipboard
  button's click), `^b C` the new-tab menu, `^b <` `>` move the tab, `^b {`
  `}` move the space, `^b R` the credits.
- `^b w` navigate mode, each move shown at once: the bar shows one row
  (`navigate`, the space's name, `@machine`, `i of n`, `tab n` and its name,
  `i of n`); `j`/down and `k`/up the next and previous space, `h`/left and
  `l`/right that space's tabs (round the ends, settled tabs skipped), `H` `J`
  `K` `L` the pane that way (`pane.go`). Enter, any other key or a click
  outside the bar stays; Esc goes back to the space, tab and pane it started
  on (those still there). RAM outlines that space in cyan in every list of
  spaces, and shows each space at its BP.
- The commands in HEAP: a shell's terminal whose foreground program isn't the
  shell runs a command. It shows from the moment RAM sees it (Herdr's
  terminal list, read every second and on every change; quick ones flicker),
  as working with its last output line (`hc read`, every 2 s), and when it
  ends while its tab isn't on screen in an active window, as done with that
  line until you look at its tab or peek. Agents, sub-agents, RAM's tool tabs,
  programs that wait for you (editors, pagers, lazygit, top, ssh, tmux,
  database shells, fzf, hunk, watch) and a bare interpreter (a REPL) aren't
  commands. Commands never take part in follow, faults or `agent.next`.
- Search: `^b /` or the `/ search` button opens the window for the terminal
  you're in (its folder, and its repo's top from
  `git rev-parse --show-toplevel`; with no terminal, the space's repo, and
  picks are copied). Each change of the query or an option starts a run:
  `sh -c` with a script that stops the run before (`kill` on its process
  group) and removes its folder, makes one with `mktemp -d` in `$TMPDIR`, and
  runs ripgrep in the background with rg-fzf's options (`--ignore-case`, or
  `--case-sensitive` with `Alt-M`; the default engine or `--engine pcre2`,
  `--max-columns 500 --max-columns-preview`, `--hidden`, `--invert-match`,
  `--max-count 1`, and `--word-regexp` with `Alt-B`, `--fixed-strings` with
  `Alt-L`; an empty query lists the files with `rg --files`; content mode's
  file name query picks the files searched and filename mode picks the results
  by file name, both with `fzf --filter`), writing 500-line files the window
  reads every 40 ms, up to 20,000 lines. The last results stay until the new
  ones come, and only the newest query runs; until then (after `Alt-S`, say)
  the rows' paths are from the folder they were found in, and Enter, `Ctrl-E`
  and the preview use that folder. The preview runs `bat --line-range` around
  the line. `Alt-Shift-W` wraps the list: a row on as many lines as it needs,
  the cursor's row kept whole on screen. Enter, `Ctrl-O` and `Alt-Enter` put
  the files (once each, sorted, quoted, on one line), the lines
  (`file:line:column:text`) or rg-fzf's JSON (`rg --json` for the whole lines
  and what matched) on the clipboard, focus the terminal you came from and
  paste (`terminal.paste`), then close; paths are relative to that terminal's
  folder when they're under it. `Alt-C` copies instead. `Ctrl-E` or a
  double-click runs `exec sh -c 'exec ${EDITOR:-vim} "+$1" "$2"'` in a new
  tab. Closing stops the run and removes its folder. Each space keeps its
  query and options (`ram.search.last`), and a second `^b /` closes the first
  window (`ram.search.top`). `ram-search` (paths, or a list on stdin) opens
  the window in a tab of its own (`tab.new` with `mod: ram`) for those files,
  and a pick closes that tab.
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
  in a tab, one per repo, for the repo the space is named after (the repo top
  of its first terminal's folder; GIT, HUNK, LANG and the stick's git line use
  that one too); quitting it closes the tab and RAM goes back to where you
  came from. A folder that isn't a repo: GIT says "not a repo" and its dialog
  opens instead of lazygit's terminal questions; Create runs `git init` (with
  `--initial-branch=` when a name is typed) and then lazygit, and a recent
  repo opens lazygit there. In other layouts the key bar does the same at the
  focused terminal's repo.
- hunk: the menu offers `diff` and `diff --staged` (both `--watch`), `show`,
  `log`, `stash show` and `status`, with an optional ref. Each review is a tab
  labelled `ram.hunk=<what>`, moved to the end of the space's tabs and kept
  out of the strip and the sticks; a plain diff loads `<repo>/.hunk/notes.json`
  when there is one. HUNK's `✕` asks first when the review has notes.
- The keyboard: `^b h` from the terminal gives the side column the keyboard
  (Herdr's `pane.go` sends it `"focus"`): ↑↓ or `j` `k` move the outline,
  Enter does what a click does, `x` what a `✕` does, `r` renames, ← → fold the
  main stick's spaces, Esc goes back to the terminal it came from
  (`pane.focus` on the pane the shown tab has focused; with none,
  `pane.go right`). The strip, the sticks, the peek strip and the hint bar
  hand the keyboard straight back (`pane.go` the way it came). In LANG's and
  GIT's dialogs ↑↓ choose, Enter opens, ← or Backspace go back, Esc closes.
- Files: `^b F`, or the switch's Files, shows it in the view you're in (each
  view keeps its own, `ram.files.on`) with the keyboard, even when it shows
  already; `^b S`, or Stack, shows the stack and leaves the keyboard with the
  terminal. Either key shows the side column when that view hid it. The BP
  view's starts at the shown space's repo (else its folder), the SP view's at
  home, and each place comes back where you left it (`ram.files.where`). A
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
  with RAM's `u` and `@`, Finder's ⌘ keys and, for Omarchy (which sends
  Super-C, Super-V and Super-X to a terminal app as Ctrl-Insert, Shift-Insert
  and Ctrl-X), those three too (`LINUX_ONLY`: the key list leaves them out on
  a Mac); `ctrl-b` is never Files'. While Files has the keyboard the hint bar
  shows its badge and main keys (`ram.files.bar`, written only when it
  changes). A menu's, a question's, the preview's or a jump window's answer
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
  there), and so does the side column's Keys; Files' and Rift's `~`, F1 and
  `?` button open it with only their own keys (`only`). It lists `keys()` in
  words (`keys.js`; the key bar's section is the global `mod.open:<name>`
  whose `mod:<name>` section exists; one row per action, a shift twin like
  `shift-,` for `<` dropped) and Files' and Rift's (`FILE_KEYS`, `RIFT_KEYS`),
  in a `v_virtual_list` whose rows have ids, so their hover light follows the
  pointer. Typing filters and lights the first row; ↑↓, `^p` `^n`, PgUp and
  PgDn move the lit row. A newer list closes an older one (`ram.keys.top`);
  Esc closes it.
- The terminal menu's Copy and Paste focus the right-clicked pane
  (`pane.focus`), run `terminal.copy` / `terminal.paste`, then close the menu.
- Find, the side column's last button, runs `terminal.search`: Herdr's find
  bar in the terminal you're in, wherever the keyboard is. When the shown
  tab's focused pane is a panel, `pane.focus` on that tab's first terminal
  goes first. It shows the key keys.json gives `terminal.search` as the
  terminal menu writes keys (`⌘F` for Herdr's own on a Mac, `^⇧F` for
  `ctrl-shift-f`; on a Mac a `cmd-` key first).
- Rift changes files only when you say so: Enter keeps a waiting change, `m`
  stages (reviewed is staged: `rift stage` with the lines as `+N` / `-N` runs,
  or whole files; again, `--unstage`), `d` throws away what isn't reviewed
  after asking (`rift discard`; staged lines never go), and `u` undoes the
  last of them (`rift undo` with the file each one left). While something
  waits, what would take it off the screen (closing its file, folding its
  space, `b`, `H` / `L`, `m`, `d`, `f`, `S`, another paste or drop) is held
  back, with a word in the footer; `l` opens and Enter keeps, so `l` never
  keeps by mistake. Waiting code keeps the text of the lines it goes beside
  and follows them when the diff is read again; when they're gone it can't be
  kept. Its space stays shown until Enter or Esc, wherever the SP view goes.
  `d` remembers the file as it was when it asked: if it changed before yes,
  nothing is thrown away.
- **Rift:** everything it reads and changes goes through the `rift` program
  (on PATH, else `~/.local/bin` or `~/.cargo/bin`), one run per machine for
  every folder of the spaces it shows (git.js's folders): `rift scan` for the
  files (with how many of each one's changed lines are staged), `rift diff`
  for each open file (every changed line says whether it's staged),
  `rift show` for a place, `rift places` for `file:line` text, `rift patch`
  for what a change would do, `rift apply` to make it, `rift stage` for `m`,
  `rift discard` for `d`, `rift undo` for `u` and `rift grep` for `S`. It
  answers in JSON; a refusal has a code, a sentence and a line of help, and
  stays on the footer until the next key. Each folder's answer says which
  folder it is for, as given (`given`), since its real path can be spelled
  otherwise (`/private/tmp`, a link, a name's case on a Mac's disk). It reads
  again when RAM's git watch sees a change (and every 5 s for another
  machine's folders). The spaces it shows are SP's (`ram.sp`) and the ones
  linked to it (`ram.rift.links`, one list per space); a diff that closed only
  because its space left opens again when the space is back. A drag out writes
  the message and the code to `$TMPDIR/rift-out` (else `/tmp/rift-out-<uid>`;
  named after what's in them, and never written over: a file an agent changed
  keeps its text, and the new one gets `-2`) as the pick changes, since Herdr
  bakes a drag's files when it draws; ⇧ is watched in the window, so it must
  be down before the press. A press on a row that isn't picked picks it (the
  cursor there, the marks gone), so a drag carries it; a press on a marked row
  keeps every mark; the click, on release, does the rest. Who made a change:
  the agents Herdr shows working (or waiting on you) in that space in the 15 s
  before RAM's git watch saw the file change, or the agent whose answer Rift
  kept (its `from`); a file changed before Rift started, or by you, has no
  name. Nothing of it is written down. The clipboard button writes the
  clipboard to `$TMPDIR/rift-out` (`clip-<hash>.txt`) when the pointer reaches
  it, so its drag carries that file; a click opens it in `$EDITOR` in a tab of
  the space you work in (labelled `ram.clip=<path>`), and when that tab's
  terminal is gone, the file goes back on the clipboard if it changed.
- ⌘+ / ⌘− change the terminals' text size in settings.json (`font_size`, 1 a
  step, 8 to 32, as Settings does); RAM's panels keep their size.

**Built from:**

- `layouts/ram.json`: column `ram-root` (`titlebar: none`, theme `ram`,
  `terminal_menu: ram-menu`, `toast: ram-toast`, background gradient `#08110c`
  to `#050806`, not resizable) with block `ram-map` (mod `ram`, 74px,
  `window_drag`), row `ram-work` (resizable: its 10px gap is the drag handle)
  holding block `sidebar` (mod `ram`, role `side`, min 240) and column
  `ram-main`: `ram-terminals` (`tab: active`, weight 2, cards with a 1px
  `#24402f` border, amber on focus, `lone`), `ram-rams` (role `rams`, weight
  1, min 168, hidden) and `ram-peek` (role `peek`, 180px until the side column
  sizes it, hidden); last, block `ram-hint` (mod `ram`, role `hint`, 26px),
  the hint bar along the bottom. `ctrl-b b` toggles `sidebar`.
- `mods/ram/` is one mod in roles: none = the strip, which sizes the blocks
  for the view (`layout.resize`, `layout.show`/`hide`, the peek strip's height
  too), keeps each view's side column shown or hidden (it watches `sidebar`'s
  `hidden` in `layout()`, since `^b b` is Herdr's `layout.toggle`), keeps the
  running commands (`ram.procs`) and follow's return address (`ram.ret`), and
  is the only copy with the command loop (`ram.<command>` from
  `nextCommand()`: meta, space, hunk, git, rg, follow, enter, bp, peek,
  changes, credits, settings, files, stack, keys, clip, zoom and back);
  `side`; `rams`; `peek`; `hint` (the hint bar); and the dialogs `hunk-menu`,
  `lang`, `git-init`, `search` (also `ram-search`'s tab), `credits`,
  `settings`, `keys` (the key list) and Files' `file-menu`, `file-ask`,
  `file-preview` and `file-jump`. Its mod.json is
  `{"place": "none", "focusable": true}`, so `pane.go` can give a copy the
  keyboard (it gets `"focus"` from `nextCommand()`; the side column keeps it,
  the others hand it back). `main.js` draws the views; `pointers.js` keeps SP,
  BP and the other places (shared state, since Herdr shows one tab per space);
  `procs.js` the running commands (`terminals()`: a shell whose foreground
  program isn't the shell; their last lines from `hc read`); `gitinit.js`
  GIT's dialog; `credits.js` the credits; `settings.js` the settings window;
  `files.js` Files and its windows; `fileops.js` Files' scripts, the listing's
  parser, sorting and paths; `filekeys.js` Files' keys (`FILE_KEYS`);
  `keys.js` the key list; `search.js` the search window (its run script, the
  preview, the keys, the replace and its two scripts; Tab, Shift-Tab and Esc
  bound with `cx.bind_keys` in its own key context); `ram-search` the shell
  entry for a file list; `all.js` the main stick; `rift.js` Rift (the panel,
  and its error window, question and right-click menus: roles `rift-error`,
  `rift-ask`, `rift-menu`); `riftkeys.js` its keys (`RIFT_KEYS`, Files'
  wherever they do the same); `hunk.js` the reviews (it runs
  `hunk session list --json` every 3 s while a review is open, else every
  15 s); `git.js` branch and counts per space (`git status`, `git rev-parse`,
  `git diff --numstat`, again on `watchFolder` changes and every minute);
  `model.js` the agents and exit history; `ui.js` the colors, small parts and
  the hints (`hint()` on a part, `hintLine()` for a dialog, `beginHints()` and
  `endHints()` around every render); `langs.js` LANG: the language table
  (name, GitHub's color, kind, extensions, file names),
  `git ls-tree -r -l -z --full-tree HEAD` at the repo's top on its machine
  (again when the branch changes and every minute), the summary and the dialog
  (role `lang`, modes `list`, `files`, `ext`); `arrow.svg` the frames' arrow
  head, `find.svg` Find's icon, `sliders.svg` the settings button's,
  `view.svg` and `behavior.svg` its sections', and `icons/` Files' 25 line
  icons, Rift's robot and the clipboard's (24-unit, drawn in `currentColor`).
- The `rift` program (Rust, its own repo:
  https://github.com/officialparacite/rift) does Rift's reading and changing:
  `scan`, `diff`, `show`, `places`, `patch`, `apply`, `stage`, `discard`,
  `undo` and `grep` (and `check` and `propose` for messages made elsewhere),
  each answering in JSON (errors too, with a code and a line of help). Its
  messages are in that repo's `docs/protocol.md`.
- Shared state: `ram.zoom` (`meta` for the SP view, else the BP view),
  `ram.sp` (SP: space, tab, pane), `ram.bp` (each space's BP tab), `ram.frame`
  (the space you work in), `ram.came` (where you were when a tool's tab
  showed), `ram.goto` (what the next view change shows), `ram.ret` (follow's
  return address), `ram.enter` (`e`), `ram.peek` (the BP view's `P`),
  `ram.sticks` (the SP view's `P`), `ram.peek.h` (the peek strip's height),
  `ram.procs` (the running commands), `ram.side` (dragged widths),
  `ram.side.hidden` (where you hid the side column), `ram.all.mode`,
  `ram.all.wrap`, `ram.follow`, `ram.opening`, `ram.tool.open` (what GIT's
  dialog picked), `ram.git.again` (a folder git init made a repo),
  `ram.hunk.*`, `ram.lang.include` (what else LANG counts: language names and
  `.ext`s), `ram.search.last` (each space's last search, and the window's look
  and divider), `ram.search.top` (the newest search window),
  `ram.settings.top` (the newest settings window), `ram.files.on` (where each
  view shows Files), `ram.files.where` (each place's machine and folder),
  `ram.files.do` (what a Files window answered), `ram.files.hidden`,
  `ram.files.sort`, `ram.files.bar` (Files' keys for the hint bar),
  `ram.files.claim` (when `^b F` last asked for the keyboard), `ram.rift.on`
  (where each view shows Rift), `ram.rift.links` (the spaces each space shows
  beside it), `ram.rift.source` (what it compares), `ram.rift.open` (the files
  whose diffs are open), `ram.rift.wrap`, `ram.rift.split`, `ram.rift.bar`
  (Rift's keys for the hint bar), `ram.rift.do` (what a Rift window answered),
  `ram.rift.claim` (when `^b d` last asked for the keyboard), `ram.menu.hint`
  (the lit menu item's words), `ram.clip.drag` (the clipboard button's drag on
  its way), `ram.clip.edits` (the clipboards open in an editor), `ram.alerts`
  (agent notifications: off when false), `ram.keys.top` (the newest key list),
  `ram.hint` (the parts under the pointer: id, words, key, how deep, the
  dialog and the copy that drew them; kept on disk with the rest, so the hint
  bar clears it when it starts), and `navigate.space` (`{id, at}`, set by the
  key bar).
- Commands: `tab.select`, `space.select`, `pane.focus`, `pane.go`, `tab.move`,
  `space.move`, `tab.close`, `tab.rename`, `space.rename`, `space.new`,
  `tab.new` (a language's file, search's editor; GIT's dialog outside RAM),
  `agent.focus`, `terminal.peek`, `terminal.copy`, `terminal.paste`,
  `pane.close`, `layout.resize`, `layout.show`, `layout.hide`,
  `layout.toggle`, `mod.open` (machine-add), `app.settings`, `app.help` and
  `app.palette` (Settings, Keys and Commands), `terminal.search` (Find);
  `setAgentOrder()` on every render. lazygit and hunk tabs are made with
  `herdr-app do tab.new --space --name --folder --argv '["exec", ...]'` (so
  quitting the program closes its tab), then labelled with `hc label`. It also
  runs `hc machine ls --json` every 15 s, `hc ls --all --json`, `hc read` (the
  peek strip, and the running commands' last lines every 2 s), and for GIT's
  dialog `git var GIT_DEFAULT_BRANCH`, `lazygit --print-config-dir` (then it
  reads lazygit's `state.yml`) and, when you press Create, `git init`. Search
  runs `sh -c` (ripgrep, fzf, awk), `bat`, `rg --json` and `cat`, `kill` and
  `rm` on its own folders in `$TMPDIR`; a replace `readTextFile` and
  `writeTextFile`, and for a big file its own `sh -c` (awk, `cksum`, `cp -p`,
  `mv`). Files runs its scripts with `sh -c` on the machine shown,
  `file --mime-type`, `open` or `xdg-open` (on a Mac `qlmanage` for Quick
  Look), `scp` between machines, `fd` or `find`, `fzf` and `zoxide`, and
  `tab.new` (a terminal in the folder, `$EDITOR` on a file) and `space.new`
  (the folder as a space). No mod opens a network connection itself: Files'
  `scp` reaches only the person's own machines, and a click on the credits'
  address hands it to the browser (`cx.open_url`).
- `mods/ram-menu`: the terminals' right-click menu, named by the layout
  root's `terminal_menu`. Herdr opens it as a popup with `{tab: "pane",
  target: {pane, terminal}}` (its mod.json makes it 250x300). Copy and Paste
  run `pane.focus` on that pane (or terminal), then `terminal.copy` /
  `terminal.paste`, then close the menu, since those act on the focused
  terminal; the rest are Herdr's own menu items, each with its key.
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
- `mods/ram-prefix` + `keys.json` (the bar's name is `NAME` in its main.js and
  `BAR` in `mods/ram/ui.js`): `keys.json` holds only RAM's keys, merged into
  the person's. `global` binds `ctrl-b` → `mod.open:ram-prefix` and ⌘+/⌘− →
  `mod.open:ram-text-bigger` / `ram-text-smaller`. The keys after `ctrl-b` are
  the `mod:ram-prefix` section, each
  `ram-prefix.<command>[:<first argument>]`; they apply only while the bar is
  open. Herdr runs a bound key as that binding, so it reaches the bar's
  `nextCommand()` as its action and never its `on_key_down`. The bar runs it
  once (`run(command, {<first arg name from commands()>: value})`, digits
  become numbers), then closes: closed first, it would hand the keyboard back
  to a mod block that had it (RAM's side column) before a `pane.go` away from
  it ran, and the block would take it back after. Extras:
  `ram-prefix.passthrough` (`hc keys <terminal> ctrl+b`),
  `ram-prefix.worktree` (the shipped `worktree` dialog), `ram-prefix.lazygit`
  (`ram.git` in RAM, else a lazygit tab at the focused terminal's repo),
  `ram-prefix.rg` (`ram.rg` in RAM, else RAM's search window, mod `ram` role
  `search`, for the focused terminal), `ram-prefix.newmenu` (the new-tab
  menu), `ram-prefix.tab.left` / `tab.right` and
  `space.earlier` / `space.later` (`tab.move` / `space.move` one place) and
  `ram-prefix.navigate`, which maps each later action back to its key (`j` is
  `pane.go:down`). A folder that isn't a repo gets RAM's GIT dialog (mod
  `ram`, role `git-init`) from `ram-prefix.lazygit` too. In RAM,
  `space.next` / `space.prev` and navigate show a space at its BP (shared
  `ram.bp`), and `app.help` (`?`) opens RAM's key list (`ram.keys`) instead of
  Herdr's. The bar's overlay is a frameless popup whose root is
  `w_full().h(4000).justify_end()`, so Herdr clips it to the window and the
  bar lands on the bottom edge.
- `mods/ram-text-bigger`, `mods/ram-text-smaller`: empty frameless windows
  that, on open, step `font_size` in settings.json (read, edit,
  `writeTextFile` with the old text, up to 3 tries; a file that doesn't parse
  is left alone) and close.
- `nvim/` (optional): described in README.md.

**Watch out:**

- Adding it: RAM runs `git` (status, diff) in the person's repos and, only
  when they press Commit or Create, `git add -A` and `git commit`, or
  `git init`; it also runs `hunk session list`, `hc` (`read` too, for the peek
  strip and the running commands) and `herdr-app do tab.new`, reads lazygit's
  `state.yml`, and for search runs ripgrep, fzf and bat (its runs write their
  results to `$TMPDIR`). Files runs the commands its actions show (`ls`,
  `mkdir`, `mv`, `cp`, `ln`, `rm`, the Trash's), `scp` between the person's
  machines, `file`, `open` or `xdg-open`, and fd, fzf and zoxide for its
  jumps. Rift runs the `rift` program, which runs `git` and changes only what
  they say: a change they keep (`git apply`), what they mark reviewed
  (reviewed is staged: `git add`, `git reset`, `git update-index`) and what
  they throw away (`git checkout`, or the file written back without those
  lines); it keeps its messages and undo files in `$TMPDIR`. The clipboard
  button writes the clipboard there too, and opens it in `$EDITOR` only on a
  click. Nothing else reaches the network (installing the tools below does).
- The tools: adding RAM installs everything it uses, so every key works from
  the start. Check what's there first (`command -v`), tell the person what's
  missing and how you'll install it, ask once, then install it the device's
  own way. RAM needs git, lazygit (`^b g`), hunk (`^b r`), for search (`^b /`)
  ripgrep, fzf and bat, and for Files' jumps (`z`, `Z`) fd and zoxide (without
  fd, `z` lists with `find`). Homebrew, where there is one, has all of them:
  `brew install git lazygit hunk ripgrep fzf bat fd zoxide`. Without it, hunk
  comes from its installer (`curl -fsSL https://hunk.dev/install.sh | sh`),
  and Debian and Ubuntu call bat `batcat` and fd `fdfind` (link them as `bat`
  and `fd`). Rift (`^b d`) needs the `rift` program, built with Rust's `cargo`
  (Homebrew's `rust`, the system's rust package, or rustup):
  `cargo install --git https://github.com/officialparacite/rift`, then link
  `~/.cargo/bin/rift` as `rift` into `~/.local/bin`; without it Rift says so
  and how to get it. rg-fzf (and the jq it needs) isn't part of RAM any more.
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
- The layout uses its own theme: copy `themes/ram.json` too.
- `mods/ram/ram-search` opens the search window for files piped to it; ask
  whether to link it as `ram-search` in a folder on the login shell's PATH
  (`~/.local/bin`).
- And its own terminal menu: copy `mods/ram-menu` (the layout's
  `terminal_menu`). Without it Herdr falls back to its own menu, with no Copy
  and Paste.
- And its notification cards: copy `mods/ram-toast` (the layout's `toast`).
  Without it Herdr uses its own card, which RAM's Agent notifications setting
  can't turn off.
- Copy each mod folder next to `mods/` and move it in whole: Herdr docks a mod
  folder it sees without its `mod.json` into the layout on screen and rewrites
  that layout.
- Put the mods in before merging `keys.json`: Herdr drops a `<mod>.<command>`
  key whose mod folder isn't there when it loads the keys.
- The keys: `ctrl-b` stops reaching programs directly (a shell's back one
  character, less and vim's page up); `ctrl-b` `ctrl-b` sends it. ⌘+/⌘−
  replace Herdr's zoom keys with the terminals' text size (`ctrl-b +`/`_`
  still zoom); on Linux ⌘ is Super, which desktops often use. Ask before
  replacing either. If the person keeps their `ctrl-b`, bind another key to
  `mod.open:ram-prefix`; RAM shows whichever key opens the bar.
- The mod names are prefixed `ram-` so they don't meet another layout's. A
  rename has to change `NAME` in the bar's main.js, `BAR` in
  `mods/ram/ui.js` and every key name in `keys.json`, or the bar loses its
  keys.
- RAM draws in its own colors (`mods/ram/ui.js`), not the person's theme.
- `nvim/` goes in only when the person picks Neovim, and only for LazyVim:
  never overwrite the person's files. An existing `herdr_theme.lua` gets
  `ram = "herdr-ram",` in its `BY_LAYOUT`; on Omarchy leave out
  `colorscheme.lua` and `aether.lua`.
- Never test by driving a window someone is using: `^b` keys act on the
  focused pane, tab and space, and RAM's own resizes move their columns.
  `tests/verify.mjs` checks the mods with a stand-in for Herdr instead; for
  the real app, run a copy of Herdr of its own (`HERDR_APP_HOME`,
  `HC_SESSION`, `XDG_STATE_HOME`, `XDG_DATA_HOME`) where nobody works.
- A key keys.json binds never reaches the focused mod's `on_key_down`; it
  arrives at `nextCommand()` as its action. Esc in a popup is Herdr's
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
  does, hence `cx.timer.after(0, …)`), not on leaving.
- A review's notes live only in the open hunk window, which is why `^b r`
  leaves it open; `exec` in a tab's argv makes quitting the program close the
  tab.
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
  nothing while they're hidden, and the side column's doesn't share the peek
  strip's height while it's hidden.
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
- Tested on Herdr 0.1.18 on macOS. Re-check after app updates.

**Done when:**

- Every mod passes `herdr-app check`, `node tests/verify.mjs`,
  `node tests/search-e2e.mjs`, `node tests/files-e2e.mjs` and
  `node tests/rift-e2e.mjs` pass, and `herdr-app status` shows no errors with
  `ram` shown.
- `command -v git lazygit hunk rg fzf bat rift` finds each one (and `fd` and
  `zoxide` when the person took them, `ram-search` once it's linked), and
  `$EDITOR` in a new login shell is the editor the person picked (`nvim` or
  `fresh`).
- `^b m` shows every space as a stick under the terminal with the main stick
  beside it, `SP▸` on the tab the SP view shows and a `BP▸` on each stick;
  `^b i` gives the terminal the room at the bright BP, with STACK, HEAP,
  `.rodata`, GIT, HUNK and LANG beside it; switching back and forth, each view
  comes back to its own tab.
- In the BP view the peek strip shows SP's tab, its top on the line over
  `.rodata`, with as many of its last lines as fit; `P` hides it.
- `^b b` in the BP view hides its side column there only: `^b m` still shows
  the main stick, and `^b i` finds it hidden again. `P` in the SP view hides
  the sticks and gives the terminal their room; `^b d` brings the SP view's
  side column back.
- With follow on, in the SP view, an agent that asks takes SP there and `RET▸`
  marks where it was; answering takes SP back. In the BP view nothing moves.
- `^b r` in a repo opens the review menu, then a review in a tab of its own,
  listed under HUNK; `^b r` again goes back.
- `^b g` opens lazygit at the space's repo and quitting it closes its tab; in
  a folder that isn't a repo it opens GIT's dialog, and Create makes it a repo
  and opens lazygit there.
- `^b d` in the SP view shows Rift with the changed files of the space SP
  shows; a click on one shows its diff in color; a marked line and `c j` copy
  its JSON; that JSON pasted back with `replace_with` filled waits as a change
  that Enter keeps and `u` puts back; `m` on a file stages it (a green `✓`,
  and `git diff --cached` shows it), and `b` to `todo` leaves it out until it
  changes again.
- A command run in a shell tab shows in HEAP while it runs; one that ends in
  another tab stays Done, with a cyan `+1` on its space, until you look at
  that tab.
- In the BP view, LANG (under GIT and HUNK) shows the repo's languages with
  the same shares GitHub would give its committed code; `ext` and a tick on
  YAML makes YAML count; a language's file opens in `$EDITOR`.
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
  it; each row lights at once under the pointer, and typing filters it.
- Right-clicking a terminal offers Copy and Paste.
- `^b o`, or the settings button, opens Settings: a click on the BP view's
  side column row hides that column as `^b b` does, and Esc closes it.
- Hovering a STACK row shows on the hint bar, in gray, what it is and what a
  click does; off RAM's parts the bar lists the view's keys.
- A click on the strip's space name, or `^b R`, opens the credits, and Esc
  closes them; the side column's Find opens Herdr's find bar in the terminal
  you're in.
- ⌘+ makes the terminals' text bigger and leaves RAM's panels as they were.
- With the nvim files installed, nvim in a RAM pane loads `herdr-ram` with no
  `Normal` background, and the usual colorscheme in any other layout.
