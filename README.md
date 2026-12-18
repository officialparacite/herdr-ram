# RAM

My exact setup, for my own machines. Installing it replaces the keymap, so
none of the machine's old keybinds stay. There is one branch now: `main` and
`private` hold the same files.

A Herdr layout for working on many projects at once. Each space is one project
(a repo with its agents and terminals), drawn as a stick of RAM, and all of
them fit on one screen. You see which agents are working, which need you,
what's running and what changed in each repo without opening anything. On
screen it's called CATALYST (the strip's corner, the credits, the settings and
the key lists say so); its files, keys and commands keep the name RAM.

![RAM's SP view](preview.png)

## Two views, two pointers

Press `ctrl-b` and then the view's key, or click its button on the strip at
the top. Each view keeps its own place, the way a stack keeps two pointers,
and switching takes you back to it.

- **The SP view** (`^b m`), above, at **SP▸** (amber): every space as a stick
  below your terminal. A stick shows the space's tabs, its agents and running
  commands (green working, red needs you, a cyan `+n` for what finished while
  you weren't looking) and its git branch. The `@` stick on the left lists
  every space with the files changed in each. Click a stick or a tab and the
  terminal shows it; you stay in the SP view. SP marks that tab: it's the
  pointer that jumps.
- **The BP view** (`^b i`), at **BP▸** (white): the space you work in, at its
  work tab, with its stack of tabs, heap of agents and commands, other
  machines, git and its repo's languages (LANG, below). Each space keeps its
  own BP, and it stays where you left it.

For example: you work in api `&2` and watch an agent in testing `*1` from the
SP view. `^b i` takes you back to api `&2`, and `^b m` to testing `*1`.

lazygit opens in a tab of its own, in the space on screen, and search and
replace (`^b /`) in a window over the tab you're in. Files (`^b F`) turns the
BP view's side column into a file manager that shows the command each action
runs, and Rift (`^b d`) turns the SP view's side column into a review of what
changed in the space it shows: reviewed is staged, lines go to an agent, and
its answers come back as changes you keep or throw away. The `ctrl-b` key bar
works in every layout, and `^b r` turns it into a line that finds a key by
what it does. An optional Neovim theme follows the layout. The side column's
Settings button opens Herdr's settings, and with ⇧ RAM's; a clipboard button
(or `^b y`) opens the clipboard in your editor or drags it into Rift; a CPU
and memory gauge beside it lists the busiest programs (`^b u`) and stops one a
terminal started, after asking; with
[comet](https://github.com/officialparacite/comet), the space monitor,
installed, its icon there opens it, docks it beside a terminal and tracks a
HEAP row dropped on it; a thin bar along the bottom says what the part under
the pointer does and its key; and `^b ?` lists every key in words. It runs on
macOS and on Linux, where it's tested on Omarchy.

## What's in it

| Path | What it is |
|---|---|
| `layouts/ram.json`, `layouts/ram.svg` | the layout, and the picture Settings shows for it |
| `themes/ram.json` | phosphor green on near-black, amber for the current thing |
| `mods/ram/` | the layout's mod: the strip, the side column, the sticks, LANG, GIT's dialog, the search window (and `ram-search`), Files, Rift, the clipboard button, the CPU and memory meter, comet's icon (with comet), the key list, the settings, the hint bar and the credits |
| `mods/ram-menu/` | the terminals' right-click menu: Copy and Paste, then Herdr's own items |
| `mods/ram-pane/` | every terminal's header: its state light, program, folder and branch, and split, zoom and close |
| `mods/ram-toast/` | the notification cards: Herdr's own, with a switch in RAM's settings for agents' cards |
| `mods/ram-notice/` | a notification's whole text, when its card cuts it short: a dialog with Copy and Close |
| `mods/prefix/` | the `ctrl-b` key bar, in every layout (with `^b w` navigate mode, `^b r` to find a key, `^b g` lazygit and `^b /` search) |
| `mods/text-bigger/`, `mods/text-smaller/` | ⌘+ and ⌘−: the terminals' text a size bigger or smaller |
| `keys.json` | my whole keymap, the same on my Mac and my Linux PC: the `ctrl-b` keys, ⌘+/⌘−, and my terminal keys |
| `nvim/` | my Herdr colorschemes (`herdr`, `herdr-ram`, `herdr-traveler`, `herdr-night-city`) and the switch that follows the layout (LazyVim) |
| `tests/` | `verify.mjs`, checks that need no Herdr window; `search-e2e.mjs`, the search window with real ripgrep, fzf and bat; `files-e2e.mjs`, Files' commands for real; `rift-e2e.mjs`, Rift with the real `rift` program and git; `bench-render.mjs` and `bench-idle.mjs`, what drawing and waiting cost; `bench-actions.mjs`, how soon Rift shows what `m`, `d`, `u`, `p` and `b` do, with the real `rift`; `same-picture.mjs`, that RAM draws what an older copy of it drew; `stub.mjs`, the stand-in for Herdr that `verify.mjs` runs in, and `world.mjs`, a window of 28 spaces in it for `bench-render.mjs`, `bench-idle.mjs` and `same-picture.mjs`; and `mutate.py` |
| `preview.png` | a picture of the SP view (the gallery shows it) |
| `RECIPE.md` | the brief to build RAM from scratch; an agent installs from it |

## What it installs

Adding RAM installs everything it uses that isn't there yet, the way your
system installs things (Homebrew on a Mac, pacman on Omarchy and Arch, apt and
so on). The agent says what it will install and asks once first.

- git 2.17 or newer (with an older one RAM and Rift say so, naming the
  machine) and [lazygit](https://github.com/jesseduffield/lazygit) for `^b g`
  and the GIT lines.
- [ripgrep](https://github.com/BurntSushi/ripgrep),
  [fzf](https://github.com/junegunn/fzf) and
  [bat](https://github.com/sharkdp/bat) for the search window (`^b /`).
- [fd](https://github.com/sharkdp/fd) and
  [zoxide](https://github.com/ajeetdsouza/zoxide) for Files' jumps (`z` and
  `Z`); without fd, `z` lists with `find`, and `Z` needs zoxide.
- [rift](https://github.com/officialparacite/rift), the program behind Rift
  (`^b d`), built with Rust's `cargo`
  (`cargo install --git https://github.com/officialparacite/rift`) and linked
  into `~/.local/bin`.
- No editor: Files, LANG, search and the clipboard (`^b y`) open files in your
  own, `$VISUAL` or else `$EDITOR`, as a new terminal's shell has them (one
  set only in `~/.zshrc` counts too). With neither set they say "no $EDITOR
  found" and open nothing. With Neovim on LazyVim the install adds RAM's theme
  (below).
- On Linux, [wl-clipboard](https://github.com/bugaevc/wl-clipboard) (`wl-copy`
  and `wl-paste`): on Wayland RAM puts the clipboard you edited back with
  them, even with Herdr's window in the back, and Neovim's clipboard uses them
  too.

It needs the [Herdr app](https://herdr.dev) 0.1.20 or later, with its
herdr-core, and an agent in a Herdr terminal. Tested on 0.1.21 on macOS and on
Linux (Omarchy, on Hyprland).
[rg-fzf](https://github.com/officialparacite/rg-fzf), the same search in a
terminal, isn't needed any more and isn't installed; it still works beside
RAM. Nor is [hunk](https://hunk.dev), which RAM opened reviews with before
Rift; a hunk you have stays as it is. The CPU and memory gauge needs nothing
new: on a Mac it reads `iostat`, `vm_stat`, `sysctl` and `ps`, on Linux
`/proc`. [comet](https://github.com/officialparacite/comet), the space
monitor, is optional and isn't installed either: without it the strip has no
comet icon, Settings' Monitor section says comet isn't installed and HEAP
reads Herdr as before (Comet, below).

## Install on one of my machines

In a Herdr terminal, ask your agent:

> Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/officialparacite/herdr-ram/tree/private

It installs the tools above, copies the layout, theme and mods into
`~/.config/herdr-app`, replaces `keys.json` with mine, links `ram-search` into
`~/.local/bin`, checks each mod and switches the window to RAM. On my Linux PC
(Omarchy) it does the same, with the same `keys.json`: the tools come from
pacman and rift from cargo, and Neovim gets only RAM's own scheme files and
its line in `herdr_theme.lua`. Everything it replaces goes to
`~/.config/herdr-app/.backup-ram-<time>/` first, and changed Neovim files are
kept as `<file>.bak-<time>`. RECIPE.md has the steps it follows.

To update a machine, ask it the same again.

`ctrl-b` then `space` switches layouts. `ctrl-alt-shift-escape` always goes back
to Herdr's `main` layout and default keys.

## The views

| View | The terminal | The side column | Under the terminal |
|---|---|---|---|
| the SP view (`^b m`) | on top, at SP | a Stack \| Rift switch: the main stick `0x00 @` (every space's changed files, every agent and command), or Rift (`^b d`): what changed in the space SP shows (and the spaces linked to it), and what agents send back | every space as a stick: its tabs (frames, with the pointers' marks), agents and commands (heap), git line |
| the BP view (`^b i`) | the most room, at the bright BP | a Stack \| Files switch: STACK (every space), HEAP (this space's agents and commands), `.rodata` (other machines), GIT and LANG, or Files (`^b F`) | nothing: the terminal goes down to the hint bar |

The strip on top shows CATALYST with the number of the space you're in, its
tabs, the CPU and memory meter, comet's icon (with comet installed), the
clipboard button and the views' buttons (`SP▸` and `BP▸`). The meter, comet's
icon and the clipboard button are plain icons with no box; only `SP▸`, `BP▸`
and the tabs have one. While follow is on, `SP▸` has a small blue light in its
top right corner. The sticks line up with the terminal above them: the first
at its left edge, the `+` for a new space at its right.

Every terminal has a thin header: a light for its agent's state (red needs
you, green working, cyan finished), its program, its folder and branch, and
split right, split down, zoom and close at the right, dim until the pointer is
on the header. The focused terminal's header has an amber line under it. `^b b` shows or
hides the side column in the view you're in, and `^b P` the sticks in the SP
view. Each view remembers its side column, so you can hide it in the BP view
and still have the main stick in the SP view. In the SP view, clicks only
select (the terminal shows it, you stay in the SP view). `^b d` always shows
Rift in the SP view's side column, with the keyboard (and the column, if you
hid it), and `^b S` brings the stack back.

STACK and HEAP, in the side column and in every stick, are two halves of one
height with a dashed line halfway between them. The line stays put whatever
each half holds, and each half scrolls on its own, so no list is cut short;
their labels count them all.

**Settings:** the side column's Settings button (bottom left) opens Herdr's
settings (`^b s`), and a ⇧-click RAM's (`^b o`). RAM's set
the side column for either view, the sticks, the CPU and memory meter, follow (below), where new tabs go
(at the end of their space, to start with, or right after the tab you're on,
as Herdr puts them), whether agents' notification cards show (an agent needs
you or finished; other notices, such as errors, always do), and which spaces
comet watches all the time (Monitor: Comet, below). A click on a row ticks it;
↑ ↓ and Enter do too, and `b`, `P` and `f` there do what their `^b` keys do.
Esc closes it.

**Keys:** the side column's Keys button lists every key in words (`^b ?`), and
a ⇧-click opens the `ctrl-b` bar with its line that finds a key (`^b r`,
below).

**The hint bar** along the bottom says what the part under the pointer is,
what a click does and its key, the key first; RAM has no tooltips, and no key
is written beside a button or an icon (the hint bar has them all). With the pointer on
nothing, it lists the main keys of the view you're in, and while Files or Rift
has the keyboard, its own keys. Keys are written your platform's way: `⌘C` and
`⌥F` on a Mac; on Linux `^⇧C` for a terminal's copy, `Alt-F`, and `Super-` for
Herdr's `cmd-` keys (the Super key there). RAM's dialogs end with a hint line
of their own.

Click CATALYST at the top left (or press `^b R`) for the credits: what the
word means, who made RAM, its license and its address. The side column ends
with Settings, Keys, Commands and Find, as icons; Find opens Herdr's
find bar in the terminal you're in (`ctrl-shift-f`).

## SP, BP and RET

- **SP▸** (amber) is the tab the SP view shows, one across all the sticks.
  Clicking a stick, a tab or an agent in the SP view moves it, and so do
  `^b w` and follow.
- **BP▸** is a space's work tab: the one the BP view shows in that space.
  Changing tabs in the BP view moves it. Every stick has one; the space you
  work in has the bright one (white), the others are dim. `^b I`, or a click
  on the `SP▸` mark, puts the bright BP on SP's tab, to work on what you were
  watching.
- **follow** (`^b f`, or Settings' Follow mode), in the SP view: when an agent
  starts needing you, SP goes to it. Agents that ask meanwhile wait their
  turn, the longest first, and once you've answered the last one SP goes back
  where it was. Until then a dim **RET▸** marks that tab, like a return
  address. In the BP view nothing jumps; back in the SP view, SP goes straight
  to the agent that has waited longest. `SP▸` turns red while SP's agent needs
  you.
- **Tools** (lazygit, the clipboard's editor) open in the space on screen, in
  the view you're in: SP's space in the SP view, where SP moves onto the
  tool's tab, and the space you work in in the BP view. Quit one and you're
  back on the tab you were on. Every tab RAM makes (`^b c`, the strip's `+`,
  lazygit, an editor, Files' `t t`) goes at the end of its space; Settings can
  put new tabs right after the one you're on instead, as Herdr does.

For example: you watch testing `*1` from the SP view and an agent in web asks
for approval. SP jumps to web and `RET▸` marks testing `*1`. You approve, and
SP is back on testing `*1`.

## HEAP: agents and commands

Every agent shows in its space's HEAP, in every state. So do the commands
running in your tabs' shells (a build, a test run, a dev server, an `ls`), as
soon as they start, with their last line of output:
`&2 Cargo · Running 48 tests · Working`. A command that ends while you aren't
looking at its tab stays there as Done, and its space shows a cyan `+n`, until
you look at that tab. Click a command to peek at its output over the tab
you're on. Editors, pagers, lazygit, top, ssh and REPLs wait for you rather
than work, so they don't show. A program that runs as a plain process until it
reports a state (a script, an agent Herdr doesn't know by name, any agent's
first moments) is a command until then and the agent from then on, in one row,
never a command that ended.

With comet watching a space on a Mac (marked, docked in a pane, or watched all
the time), HEAP hears of a command from comet as it starts and as it ends,
instead of when Herdr next names it, and leaves out the shell's own prompt
helpers (mise, starship, direnv, zoxide's `cd` hook and the like).

## CPU and memory

The meter left of the clipboard button shows this computer's CPU (every core
together) over its memory as two slim bars with round ends, no words or
numbers, filled in muted green, amber over 60% and red over 85%. On a Mac the memory bar follows macOS's memory pressure instead
(plain, amber on a warning, red when it's critical), since a Mac uses most of
its memory at rest. With the pointer on it, the hint bar says more and names
the three busiest programs ("This Mac: CPU 34% of 10 cores · memory 23.4 of 32
GB, pressure normal · busiest: …"). It reads every 2 s while Herdr's window is
in front, and nothing while it's behind. In a narrow window it goes before the
tabs give way. Settings › View › CPU and memory meter hides it; then nothing
is read for it.

A click, or `^b u`, opens the 10 busiest programs with their CPU (a share of
one core over the last second, so 100% is a whole core) and memory. A program
started in one of your terminals shows its space and tab, and its Stop button
(`d` on the lit row) asks first, then asks the program to end (SIGTERM: most
programs save what they must and quit; the terminal stays open). Other
programs are only shown, folded by name. `j` `k` move and Esc closes. Only
this computer's programs count, not those of a space on another machine.

## Comet: the space monitor

[comet](https://github.com/officialparacite/comet) is a layout of its own that
shows, as it happens, what agents and other programs do to a space's files.
RAM works without it: the strip shows no comet icon, Settings' Monitor section
says comet isn't installed, and HEAP reads Herdr as before. The right-click
items below are still there; without comet, picking one marks the space all
the same and a card says comet-core isn't installed. With comet installed, its
icon sits left of the clipboard button:

- **The icon:** a click opens comet's layout, which shows the marked space
  (with none marked, a plain grid); a right-click opens its menu: Show, Dock
  beside the terminal, Clear the mark, the spaces with alerts you haven't seen
  (a pick marks one) and Close every comet (every comet pane closes, the mark
  and the tracking clear, and comet stops recording every space but the ones
  it watches all the time). It's dim while nothing of comet's is open, and a
  red dot means alerts you haven't seen in the marked space or one watched all
  the time.
- **The mark:** right-click a space (in STACK, the main stick or a stick) for
  Watch in comet, or Stop watching in comet on the marked one. The marked
  space's row has comet's icon. Moving the mark closes the old space in comet,
  unless it's watched all the time or a docked pane shows it.
- **Tracking:** drag a HEAP row (the side column's in either view, or a
  stick's) onto the comet icon, or right-click it for Track in comet: comet
  marks its space and follows that terminal, the commands you run in it later
  too. The tracked row has comet's icon; Stop tracking in comet, in the same
  menu, ends it, and Esc stops a drag on its way.
- **Docking:** drag the comet icon onto the terminals and let go: a compass of
  four arrows opens at the pointer, and a click on an arrow docks comet as a
  pane on that side of the terminal you're on (with one pane in the tab, the
  half it will take lights up). The menu's Dock beside the terminal docks it
  without the compass. A docked pane shows the space it sits in.
- **Watched all the time:** Settings' Monitor section lists this computer's
  spaces, each with a Watch all the time box; comet keeps watching the ticked
  ones while its monitor is closed. Another machine's spaces can't be watched
  from here, and their rows say so.
- **HEAP sooner:** while comet watches, on a Mac, HEAP learns of commands from
  it (above).

No key does any of this yet: comet's keys wait until its design settles.

## Files: a file manager in the side column

`^b F`, or Files in the Stack | Files switch at the top of the BP view's side
column, turns the column into a file manager and gives it the keyboard (from
the SP view it takes you to the BP view first); `^b S`, or Stack, brings the
stack back and leaves the keyboard with the terminal. Either key shows the
side column if you hid it. It starts at the space's repo (else its folder),
and in each space it comes back where you left it. Every action runs the
command you'd type, on the machine it shows, and the line under the list shows
it (`$ mv notes.md docs/`, or `personal $ …` on another machine), so you pick
up the shell as you go.

Click a file to pick it (⌘-click adds one, shift-click a range; a plain click
on one of several marked picks just that one), a folder to go in, a part of
the path to go there; double-click a file to rename it, drag onto a folder or
a part of the path to move, or onto a terminal to type its path there (drag
one of several marked and they all go), and right-click for a menu. A click
anywhere in Files gives it the keyboard, as `^b h` does, so ⌘C and ⌘V right
after a click copy and paste files. Its keys are
[yazi](https://github.com/sxyazi/yazi)'s; the hint bar shows the main ones,
and `~` (or the `?` at Files' top) lists them all. Esc takes back one thing at
a time (a find, visual mode, a first key, the filter, the marks, what's
copied), then gives the keyboard back to the terminal; `q` always does, and so
do `^b l` and `^b S`.

| Area | Keys while Files has the keyboard |
|---|---|
| Move | `j` / `k` down / up · `h` out · `l` in · `H` / `L` back / forward · `g g` / `G` top / bottom · `^u` / `^d` half a page |
| Mark | `Space` mark and move down · `v` mark as you move · `V` unmark as you move · `^a` all · `^r` flip the marks |
| Copy | `y` copy · `x` cut · `p` paste (a taken name gets `_1`) · `P` paste over what's there (asks first) · `Y` forget · `-` link here (`_` by a relative path) · `c c` / `c d` / `c f` / `c n` copy the path, its folder's, the name, the name without its extension |
| Change | `a` new file (end with `/` for a folder) · `r` rename · `d` to the Trash · `D` delete for good · `u` undo · `;` run a command here (`:` in a new tab) |
| Find | `/` / `?` find as you type (`n` / `N` next / previous) · `f` filter as you type · `s` / `S` the search window by name / content · `z` jump to a file or folder (fzf) · `Z` jump to a folder you use (zoxide) |
| Open | `o` or Enter open (text in your editor in a new tab, the rest with its app) · `O` open with… · `Tab` preview |
| Go | `g h` home · `g s` the space's folder (home with no space open) · `g c` `~/.config` · `g d` `~/Downloads` · `g t` the Trash · `g space` a path you type · `g f` where a link points · `@` another machine |
| More | `.` hidden files · `,` then `n` name, `m` date, `s` size, `e` extension or `a` letter by letter (a capital: the other way) · `t t` a terminal here · `t s` this folder as a space · `~` Files' keys · `q` back to the terminal |

Finder's ⌘C ⌘X ⌘V ⌘A ⌘Z and ⌘⌫ work too. On Linux they're Super-C and so on,
but for Super-⌫, which Omarchy keeps for itself (`d` trashes), and `^c`, `^x`
and `^v` copy, cut and paste as well, as Linux's file managers have them
(`^Insert` and `⇧Insert` too); under Omarchy a person's Super+C and Super+V
reach Herdr as `^c` and `^v`, so they copy and paste there. `q`, or Esc, goes
back to the terminal; on a Mac `^c` does too. After `g`, `c`, `,` or `t`, a
box at the bottom lists the second keys.

- Nothing goes by accident: `d` moves to the Trash (the Mac's own; on Linux
  and other machines the standard Trash folder) and `D` deletes for good, both
  after a question (`y` or Enter yes, `n` or Esc no). A name that's taken gets
  `_1`, as in yazi; `P`, and a rename onto a taken name, ask first and send
  what was there to the Trash. `u` undoes the last 20 actions, `D` aside.
- Find and filter work as you type: `/` goes to the first match and lights
  every match in amber, `f` narrows the list. Enter keeps it, Esc stops
  typing, and Esc again clears it.
- `z` lists every file and folder under the one you're in (fd, else find) and
  lets fzf rank what you type; `Z` lists zoxide's folders, most used first.
  Folders you open in Files go into zoxide.
- The button after home, or `g s`, goes back to the space's folder (where
  Files starts in it, on the space's machine), or to your home when no space
  is open; it's dim when you're there.
- On another machine (`@`, or a space on one) Files shows that machine's
  files, and copying between machines works like any copy, with scp
  underneath. Its files drag only onto a terminal on that machine; this
  computer's files dropped onto another machine's terminal are copied there
  first (not folders), as Herdr does with any file drop.
- On a Mac, `y` and ⌘C put the files themselves on the clipboard as well as
  their paths, as Finder copies them, so ⌘V in Slack attaches them and a
  terminal gets their paths. Another machine's files go on as their paths
  only. Herdr can't drag files out to other apps yet, so copy them instead. On
  Linux the clipboard gets their paths only: Herdr there reads only text and
  pictures from it.
- `^b ?`, or the side column's Keys, lists every key in words, Herdr's, Files'
  and Rift's, with a filter; `^b r`, or a ⇧-click on Keys, finds one from the
  `ctrl-b` bar.

## Rift: what changed, and what comes back

`^b d`, or Rift in the Stack | Rift switch at the top of the SP view's side
column, shows Rift there with the keyboard, every time (`^b S`, or Stack,
brings the main stick back): what changed in the space the SP view shows. It
lists the space, its repos' changed files (letter, path, `+added −removed`,
how much of it you've reviewed), and under each file you open its diff, in the
code's own colors with the changed words lit. Several diffs can be open at
once (`|` side by side when the column is wide, `w` wraps long lines, both
halves of a row side by side too); `j` and `k` go on from one file's diff into
the next, and `^j` and `^k` jump to the next or previous file from anywhere in
a diff (at either end they say so). A click on a changed file in the main
stick opens it here, and a file of another space takes SP to that space first.
The `rift` program does the reading and the changing and answers in JSON, so
Rift itself only draws.

- **Which spaces:** the one the SP view shows, and the ones you link to it.
  `@`, or the link button at Rift's top, lists the other spaces, each with a
  tick box (from the keyboard the list opens under the button). Every space
  keeps its own links, so what shows with api needn't show with web; a linked
  space's row has a link icon.
- **Reviewed is staged:** `m` marks lines reviewed: the marked ones, else the
  change the cursor is in, else the file (or the marked files, or a space's).
  That stages them in git, and `m` again takes the review back. Reviewed lines
  turn darker, each with a small green ✓ at its right end (side by side, at
  the reviewed half's); a change with all its lines reviewed gets a green ✓,
  and a file a green ✓ when all of it is reviewed, or how much is (`40%`) when
  some is. lazygit and `git add -p` count the same, so Rift keeps no record of
  its own.
- **What it compares** (`b`, or the button at its top): `diff`, everything not
  committed yet; `todo`, what's left to review (what isn't staged); `staged`,
  what's reviewed (the last commit against what's staged), where `m` takes a
  review back and `d` throws nothing away (it says so); `show`, one commit's
  own change, that commit against the one before it (`H` one commit back, `L`
  one forward; the button says how far, `show~2`). `H` stops at the first
  commit, and in a space with several repos one with fewer commits says so in
  gray. Each view keeps its open diffs and its cursor for when you come back
  (`show` while it's on the same commit).
- **Out to an agent:** mark lines (`Space`, `v`, a click, ⌘-click (Ctrl-click
  on Linux), shift-click), then `y` (or ⌘C) copies their code and `c j` the
  JSON: the file, the lines, the code, whether they're reviewed, each line on
  its own too (added, removed or unchanged, its old and new numbers, its text,
  whether it's reviewed), and empty `replace_with` and `note` slots where an
  answer goes. A changed line brings the line it replaced (or that replaced
  it), so a replaced line is one place whichever half you mark. Drag them onto
  the agent's terminal and the path of a file holding the JSON is typed there;
  with ⇧ held as you let go, the file holds just the code (Rift's bottom line
  says which: "Dragging the JSON · ⇧: just the code", and with ⇧ down
  "Dragging just the code · let go of ⇧: the JSON"). Once you let go the file
  is the agent's, and the next drag gets a new one. A file goes out as its
  diff the same way. `c m` and `c y` copy the paths of a file holding the JSON
  and one holding just the code, and `c c`, `c d` and `c f` the file's path,
  folder and name (every marked file's, one a line, when the marks are in
  several files).
- **Back in:** `p` pastes below the line you're on, `P` above, and with lines
  marked over them, each run of marked lines getting its own copy. Code from
  the chat waits there in its own color, at that line's indent; `J` / `K` (or
  a drag of its line) move it, Enter or its ✓ keeps it, and Esc or its ✕ drops
  it. While something waits, nothing takes it off the screen (closing its
  file, `b`, `m`, `d`, a find, another paste): Enter or Esc first. If the diff
  is read again with other lines above, the waiting code follows its line; if
  that line goes, it says so and can't be kept. Pasted anywhere, a diff or an
  agent's answer (the JSON with `replace_with` filled, or its `code` edited
  where it is) waits as a change, with a tick box per file and per change, who
  it's from and what it's for; Enter keeps the ticked ones (all or nothing,
  through `git apply`), and a change that no longer fits says why before
  anything moves (an edited `code` counts only while the lines it lists still
  read so in the file). The path of the file a drag typed, pasted back, is
  read for what it holds: the JSON as a change, the code onto the line. The
  JSON back with notes and no code is the agent's review: it opens as places,
  each at its lines as they are now, the note under them. A `.diff`, `.patch`
  or Rift `.json` file dropped on Rift is taken as pasted.
- **Places from text:** text that names `file:line` places (an agent's reply,
  a compiler's errors, a stack trace), pasted or dropped on the list, opens
  those: `app.ts:12`, `app.ts:12:5` and `app.ts(12,5)` count, and so do a
  stack trace's frames, Python's `File "app.py", line 2, in f` too, each with
  the rest of its line as its note; `localhost:8080` and web addresses never
  do, and only files that are there. A line past the file's end is listed as
  written, and opening it says so.
- **The clipboard:** the button left of `SP▸` on the strip is plain; amber
  while the clipboard's editor is open; red when something new is copied,
  until the pointer reaches it, a click or a drag. Drag it onto a line in Rift
  to paste it there: an amber line shows where it lands and the bottom line
  says where ("Let go: below line 12 of app.ts"); with lines marked it goes
  over each run of them, as `p` does, and those lines light up; a diff or the
  JSON on the clipboard waits as a change wherever you let go. Drag it onto
  Rift's file list to open the places its text names, or onto a terminal to
  type the path of a file holding it. A click, or `^b y`, opens it in your
  editor, in a tab of the space on screen; quit, and what you saved is on the
  clipboard and you're back on the tab you were on. A clipboard of more than
  524,288 characters is too big to drag or edit: its hint says so.
- **Throw away:** `d` throws away what isn't reviewed, after asking in plain
  words ("Throw away the change at line 40 of app.ts?", "Delete notes.md? It's
  new, so throwing its change away deletes it."): the marked lines, the change
  the cursor is in, or the file. Reviewed lines always stay, and if the file
  changed while you were asked, nothing goes. `u`, or the ↶ at Rift's top,
  undoes the last thing Rift did, every kind (a kept change, a review, a
  throw-away), and `U` (or ⇧⌘Z; ⇧Super-Z on Linux), or the ↷, does it again;
  each is dim when there's nothing to do, and a new change forgets what could
  be redone. They work until the computer restarts (their files are in
  `$TMPDIR`, else `/tmp`).
- **Who made it:** a change an agent made shows a small robot on the file's
  row, and the hint bar names the agents and says when each changed it, the
  newest first: every agent working (or waiting on you) in any space with a
  folder in that repository, on that machine, when the file changed, or the
  one whose answer you kept; they stay until the file has nothing left to
  commit. A new file that git doesn't track yet counts when it shows up, and
  each later edit once RAM's watch sees it written (on this computer). A
  change no agent made (yours, a `git pull`, a formatter) shows nothing: Rift
  can't tell those apart.
- **Find:** the find button at Rift's top offers two, as the search window
  does. `f`, Find a file: only the files whose path has the letters you type
  in that order, lit amber as Files lights them; Enter or Esc keeps it, Esc
  again clears it. `/`, Find in the changes (`?` going up): every line the
  diffs show, in every file listed, lit as you type, with a count on each file
  and one beside the line you type in; `n` / `N` go to the next and previous,
  opening each file as they get to it (one they opened and found nothing in
  closes again). Enter keeps it and goes to the first; Esc clears it (while
  you type, the cursor goes back where it was). When nothing has it, Rift says
  so and the cursor stays where it was. If the `rift` program can't search the
  files that aren't open, the count says so in red (`rift too old`, and the
  hint bar says how to get a new one, or `search failed` and why), `n` and `N`
  look in those files themselves, and Rift asks again at the next key or draw
  5 s on.

Its keys are Files' wherever they do the same thing (on Linux `^c` copies and
`^v` pastes here too). Esc takes one thing off at a time (what waits, the
marks, the places, the open diffs, the find, the filter), then gives the
keyboard back; `q` always does. `~`, or the `?` at Rift's top, lists Rift's
keys, and `^b ?` every key. A right-click on any row opens a menu of what can
be done there, each item with its key, and the hint bar says what the item
under the pointer does. A folder that isn't a repository shows no changes but
takes them (`git apply` works there), and a `git init` there shows within 2 s.
With a git older than 2.17, Rift says so on that folder's row, naming the
machine. The program and its messages are in
[rift](https://github.com/officialparacite/rift).

## Keys

Press `ctrl-b`, let go, then one key. A bar along the bottom of the window
lists them; Esc, any other key or a click closes it. `r` turns it into a line
you type in: the keys narrow by what they do as you type (fzf's kind of match,
the letters that matched lit), ↑ ↓ or `^j` `^k` choose, Enter or a click runs
the chosen one, and Esc closes it. The line takes paste, a word back and clear
to its start, as the search window's field does.

| Area | Keys after `ctrl-b` |
|---|---|
| Tabs | `c` new · `C` new… (a terminal or an agent) · `n` / `p` next / previous · `1`…`9` go to · `<` / `>` move left / right · `T` rename · `X` close |
| Spaces | `w` navigate (`j` / `k` spaces, `h` / `l` tabs, `H` `J` `K` `L` panes; Enter stays, Esc goes back) · `N` new · `(` / `)` previous / next · `{` / `}` move up / down · `W` rename · `D` close (asks first) · `G` new worktree |
| Panes | `h` `j` `k` `l` focus · `H` `J` `K` `L` swap · `v` split right · `-` split down · `x` close · `z` zoom |
| Agents | `a` / `A` next / previous |
| Git | `g` lazygit at the repo you're in (a folder that isn't one: a dialog to make it one) |
| Search | `/` the search window, at the repo you're in (else its folder) |
| RAM | `m` SP view · `i` BP view · `I` BP here · `f` follow · `P` sticks (SP view) · `d` Rift (the SP view's side column, with the keyboard) · `F` Files (the BP view's side column, with the keyboard) · `S` the stack (the side column) · `o` RAM's settings · `y` the clipboard (in your editor; quit, and it's on the clipboard) · `u` the busiest programs (the gauge) · `R` credits |
| App | `:` palette · `?` all keys (in RAM, RAM's own list: every key in words, Files' and Rift's too) · `r` find a key · `s` Herdr's settings · `b` side column (each view keeps its own) · `Space` next layout · `+` / `_` / `0` zoom in / out / reset · `ctrl-b` sends `ctrl-b` to the program |

`^b w` is navigate mode, and each move shows at once: `j` and `k` (or up and
down) the next and previous space, `h` and `l` (or left and right) that space's
tabs, round the ends, and `H` `J` `K` `L` the pane that way. Enter, or any other
key, stays where you are; Esc goes back to where you started. RAM shows each
space at its BP and outlines the one it's on in cyan.

`^b h` from the terminal gives RAM's side column the keyboard: ↑ ↓ (or `j`
`k`) move an outline over everything a click reaches, Enter clicks it, `r`
renames, ← → fold a space in the main stick, and Esc goes back to the
terminal. The column's bottom row shows those keys meanwhile. With Files
shown, `^b h` (or a click in Files, or `^b F`) gives Files the keyboard
instead, with its own keys (above). Right-click a terminal for Copy and Paste,
then Herdr's own menu.

Direct keys: ⌘+ / ⌘− make the terminals' text a size bigger or smaller
(Settings' font size, 8 to 32; RAM's own panels keep their size). In
terminals: ⌘C / ⌘V or `ctrl-shift-c` / `ctrl-shift-v` copy / paste
(`ctrl-insert` / `shift-insert` too), `ctrl-v` paste image, `ctrl-shift-f`
search (the side column's Find button too), `ctrl-left` / `ctrl-right` jump a
word, `ctrl-backspace` delete a word, `ctrl-[` Escape (zsh/bash vi mode needs
it on macOS; on Linux it's the same key anyway). On Linux ⌘ is the Super key,
and Omarchy keeps some for itself: its clipboard keys take Super+C and Super+V
(Herdr gets them as `^c` and `^v`, which copy and paste in Files and Rift),
and Super+Backspace is its own, so RAM's typed lines clear to their start with
`ctrl-shift-backspace` there.

Every key is in `keys.json` (`mod:prefix` holds the second keys) and shows in
Herdr's keybinds screen. The same `keys.json` serves the Mac and Linux.

## LANG: the repo's languages

Under GIT in the BP view, LANG shows the space's repo by language, the way
GitHub's Languages section does: one line (how many languages, and how many
files have no extension) with an `ext` button, and a bar of each language's
share of the bytes. It counts the files committed at HEAD and finds each one's
language by its extension (or its name, like `Makefile`). Programming and
markup languages count, as on GitHub; vendored and generated files
(`node_modules/`, `vendor/`, lock files, `*.min.js`) never do. A file with no
extension that LANG can't name (`LICENSE`, a script called `deploy`) always
counts, as a gray "no extension" piece of the bar, so it stands out: the habit
is to give files their extension. A dotfile (`.gitignore`, `.env`) is named as
it should be, and counts once you pick it.

- Click `LANG` for every language and the files with no extension; click a
  language for its files, biggest first, and a file to open it in your editor
  in a new tab.
- `ext` picks what else counts: data (JSON, YAML...), prose (Markdown, text),
  dotfiles and extensions RAM doesn't know. Your picks apply to every repo.
- In a short column LANG gives way first, so the stack and heap keep room.

## lazygit

`^b g`, or a click on a GIT line, opens lazygit (`lazygit <repo>`) in a tab of
its own in the space on screen, in the view you're in (a stick's git line: in
that stick's space), one per repo, for the repo the space is named after (its
first terminal's). GIT, LANG and each stick's git line show that repo too,
even while another tab is somewhere else. Quitting lazygit closes the tab and
takes you back.

- In a folder that isn't a repo, a dialog asks what lazygit would: make one
  there (`git init`, with a first branch name or git's default) or open one of
  lazygit's recent repos. A repo made there some other way (another terminal,
  an agent) shows within 2 s while the BP view's GIT line or Rift shows that
  folder.
- In other layouts `^b g` does the same at the focused terminal's repo.

## Search

`^b /` (in any layout), or the `/ search` button at the top of the BP view's
column, opens a window over the tab you're in, at the repo of the terminal you
came from (else its folder). It does what
[rg-fzf](https://github.com/officialparacite/rg-fzf) does, with every key also
a button: ripgrep searches as you type and the results come in while it runs,
and the file under the cursor shows beside them in bat's colors, its line lit.
Drag the divider between them, or use `Alt-[` and `Alt-]`.

- Enter puts the picked files (else the current line's) at the prompt of the
  terminal you came from, on one line; `Ctrl-O` the lines as
  `file:line:column:text`; `Alt-Enter` rg-fzf's JSON. `Alt-C` copies them
  instead. They go through the clipboard, so it holds them afterwards.
- `Ctrl-E`, or a double-click, opens your editor at the line in a new tab.
- `Ctrl-F` switches to filename mode (fzf's fuzzy match, with a query of its
  own); `Alt-M` match case, `Alt-B` whole words, `Alt-L` literal (no regex),
  `Alt-P` PCRE2, `Alt-V` invert, `Alt-I` hidden files, `Alt-U` one result per
  file, `Alt-S` the terminal's folder instead of its repo.
- `Tab` / `Shift-Tab` pick and move, `Ctrl-A` / `Ctrl-Z` all or none; `Ctrl-P`
  the preview, `Ctrl-D` / `Ctrl-U` its scroll, `Alt-W` wraps its long lines
  and `Alt-Shift-W` the list's, `Alt-N` line numbers; `Alt-/` or `F1` lists
  every key. Esc closes.
- The query field takes ⌘V, ⌥⌫ (a word back) and ⌘⌫ (to its start) on a Mac;
  on Linux `Shift-Insert`, `Ctrl-V` and `Ctrl-Shift-V` paste, `Ctrl-Backspace`
  takes a word back and `Ctrl-Shift-Backspace` clears to its start (Omarchy
  keeps Super+Backspace). The `ctrl-b` bar's finder line takes the same keys.
- Each space keeps its last search (its new text too), and the window keeps
  its divider, for the next time.
- `git ls-files | ram-search` (or `ram-search <paths>`) opens it in a tab of
  its own for those files; picks go back to that terminal.

### Replace

`Ctrl-R` adds a row under the query for the new text, and the search becomes
ripgrep's replace: in the list each match is struck out in red with what it
becomes after it in green, and the preview shows each line that changes twice,
as it is and as it will be. `$1` or `${name}` put in the regex's groups and
`$$` a dollar sign; an empty new text deletes the match. `Ctrl-R` again turns
replace off: the search as it was, the new text kept for next time. Each
window opens to search.

- `Alt-Up` and `Alt-Down` (or a click) choose the field you type in.
- `Alt-R` replaces in the picked lines (else the current one), `Alt-A` in
  every line listed once the search is done. `Alt-A` always asks first, and so
  does `Alt-R` outside a git repo (Enter yes, Esc no). `Alt-Z` puts back what
  the last replace changed, while the window is open. `Alt-K` keeps each
  match's case: `User` becomes `Account`, `USER` becomes `ACCOUNT`.
- Only the lines listed change, and each is checked against the file first: a
  file that changed since the search is left alone, and the note row says so.
  Line ends, a last line without one, a UTF-8 BOM, permissions and links stay
  as they were, in files over 1 MiB and files that aren't UTF-8 too. Files in
  `.git`, binary files and UTF-16 files aren't touched.
- Replace changes the files of the computer the window runs on, so it's off in
  a space on another machine.

## Neovim (LazyVim + aether.nvim)

`nvim/` holds my files for `~/.config/nvim`:

| File | What it does |
|---|---|
| `lua/plugins/herdr.lua` | registers the local theme folder and starts the layout switch |
| `lua/plugins/herdr/colors/herdr.lua` | `herdr`: Herdr's graphite colors, for the `main` layout |
| `lua/plugins/herdr/colors/herdr-ram.lua` | `herdr-ram`: RAM's colors, transparent so the pane shows through (`local transparent = false` for solid) |
| `lua/plugins/herdr/colors/herdr-traveler.lua`, `herdr-night-city.lua` | the Traveler and Night City layouts' schemes, transparent too |
| `lua/plugins/herdr/lua/lualine/themes/` | the status bar for each of the three |
| `lua/config/herdr_theme.lua` | asks `herdr-app status` which layout is shown: a layout's own scheme in `traveler`, `night-city` and `ram`, the usual colorscheme otherwise; checks again when nvim gets focus |
| `lua/plugins/colorscheme.lua` | makes `herdr` the usual colorscheme (plain LazyVim only) |
| `lua/plugins/aether.lua` | aether.nvim (v3), which draws the schemes (plain LazyVim only) |

With Neovim on LazyVim, the install copies them to the same paths under
`~/.config/nvim`. Its `herdr_theme.lua` maps all three of my layouts
(`traveler`, `night-city`, `ram`) to their schemes, which are all here. On
Omarchy (my Linux PC) only RAM's own go in: `herdr-ram.lua` and its lualine
theme, and `ram = "herdr-ram",` in the `BY_LAYOUT` of the `herdr_theme.lua`
there (Traveler's install brought it; with none, `herdr_theme.lua` and
`herdr.lua` go in too, since they do the switching); never `aether.lua` or
`colorscheme.lua`, since Omarchy's theme brings its own.

## Speed

Herdr gives a layout's drawing 50 ms and cuts off one that takes longer, and
each call of a timer costs its engine something whether it finds anything or
not. So RAM keeps its work small:

- A drawing asks Herdr for each thing once (the spaces, the panes, the agents,
  the theme): with 28 spaces the sticks used to ask 2,232 times a drawing and
  now ask 17 times. A row of more than 32 sticks, or a list of more than 200
  rows, draws only what's near the screen (the rest as empty boxes of their
  size), so the sticks draw 400 spaces in about the time they draw 28. Rift
  keeps its rows, their colors and their wrapping until what they're made from
  changes.
- Nothing runs while nothing happens: each copy of RAM has one timer, woken
  when one of its jobs is due (a running command's last line every 2 s, the
  clipboard every second while the window is active, git's fallback every
  minute). `SP▸` pulses for 3 s after it moves, then stays still. Idle on my
  Linux PC, Herdr with RAM shown uses 0.7 to 1.2% of one core, and with
  Herdr's own `main` layout 1.3 to 1.4%.
- Rift shows what `m`, `d`, `u`, `p` and `b` do at once, and the `rift`
  program's answer confirms it or puts it back; then it reads again only the
  files that changed. `rift` runs its git commands side by side and loads only
  the colors a file needs: on a small repo a scan takes about 30 ms and a diff
  about 40 ms.
- The gauge reads only while Herdr's window is in front: a Mac's bars come
  from `iostat` and `vm_stat` left running meanwhile, and every program's
  share (`ps`) is read only while the pointer is on the gauge or its window is
  open. With comet watching, HEAP's one `comet-core` call at a time waits for
  news: one about every 20 s while it's quiet, at most 4 a second in a busy
  build.

`tests/bench-render.mjs` times each part's drawing and counts what it asks
Herdr, `tests/bench-idle.mjs` counts what each copy does per idle second, and
`tests/bench-actions.mjs` times Rift's actions with the real `rift` program,
from the key to the screen.

## Tests

```sh
node tests/verify.mjs                                 # this repo's files (Node 22+)
RAM_HOME=~/.config/herdr-app node tests/verify.mjs    # an installed copy
node tests/search-e2e.mjs                             # the search window, for real
node tests/files-e2e.mjs                              # Files' commands, for real
node tests/rift-e2e.mjs                               # Rift, with the real rift program and git
node tests/bench-render.mjs                           # how long each part takes to draw
node tests/bench-idle.mjs                             # what RAM does while nothing happens
node tests/bench-actions.mjs                          # Rift's actions, from the key to the screen
```

They load the mods with a stand-in for Herdr and check what they draw and run;
no window, terminal or network is touched. The stand-in refuses what Herdr
refuses (a redraw while it draws, a handler's state used once the handler is
done), so code that would fail in the app fails here. With comet installed,
`verify.mjs` also runs the real `comet-core` (`~/.local/bin/comet-core`, or
`COMET_CORE`) for the Monitor section, with comet's settings in a folder of
its own; without it, that part says SKIPPED. One part drives the search window
at random (keys, clicks, typing and results coming in, in any order; seeded,
so a failure repeats) and checks it after every step. `tests/mutate.py` breaks
the code in a copy, one change at a time, to show the checks notice.
`tests/search-e2e.mjs` runs the search window's code with real ripgrep, fzf,
bat and `ram-search` on a folder it makes in `$TMPDIR` (and removes), and
compares what it finds, and what each replace writes, with ripgrep's own.
`tests/files-e2e.mjs` runs Files' commands the same way, in a folder of its
own (with its own Trash), with real fd and fzf for `z`, and checks what each
did, undo included, and that nothing is left behind. `tests/rift-e2e.mjs`
drives Rift with the real `rift` program (on PATH, or `RIFT_BIN`) over
repositories it makes in `$TMPDIR`: it pastes, keeps, undoes and throws away
changes, reviews lines and files (stages and unstages them), and checks the
files and git each time.

## Removing

```sh
H=~/.config/herdr-app
herdr-app do layout.switch '{"name":"main"}'
rm -rf "$H"/mods/ram "$H"/mods/ram-menu "$H"/mods/ram-toast "$H"/mods/ram-notice "$H"/mods/ram-pane
rm -rf "$H"/data/ram "$H"/data/ram-menu "$H"/data/ram-toast "$H"/data/ram-notice "$H"/data/ram-pane
rm -f "$H"/layouts/ram.json "$H"/layouts/ram.svg "$H"/layouts/.state/ram.json "$H"/themes/ram.json
rm -f ~/.local/bin/ram-search
rm -f ~/.local/bin/rift; cargo uninstall rift   # the rift program, if nothing else uses it
```

Keep `mods/prefix`, `mods/text-bigger`, `mods/text-smaller` and `keys.json`
while Traveler or another of my layouts uses the `ctrl-b` bar. The keymap from
before the install is in the newest `"$H"/.backup-ram-*/keys.json`.

## License

Apache 2.0, see [LICENSE](LICENSE). [NOTICE](NOTICE) lists the parts that come
from Night City (MIT), Traveler and Herdr (Apache 2.0), GitHub Linguist (MIT)
and Lucide (ISC).
