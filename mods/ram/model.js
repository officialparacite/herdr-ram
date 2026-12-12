// Pure data mapping. Native unseen-done belongs to agents(), never to raw children.
export const HISTORY_LIMIT = 64;
export const HISTORY_AGE = 24 * 60 * 60 * 1000;
// Two texts in RAM's one order, the same in Herdr's engine and in node: by
// UTF-16 code unit, as < and sort() order them (localeCompare isn't the same
// in both: Herdr's compares code points after NFC, node's by ICU's rules,
// case aside, so "a" before "B" is 1 there and -1 in node).
export const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const normal = (status, child = false) => status === "error" ? "blocked"
  : child && status === "done" ? "idle" : status ?? null;

export const agentTitle = (agent, record) => agent.title || record?.report?.title ||
  agent.program?.name || agent.address;

export function scene(spaceList, paneList, agentList, raw) {
  const rawByAddress = new Map(raw.map(t => [t.address, t]));
  // Each space by its id, found once for every agent (and every stick: main.js).
  const spaceById = new Map();
  for (const s of spaceList) if (!spaceById.has(s.id)) spaceById.set(s.id, s);
  const list = agentList.map(a => ({ ...a, title: agentTitle(a, rawByAddress.get(a.address)), status: normal(a.status), child: false,
    machine: spaceById.get(a.space)?.machine ?? null,
    status_ms: rawByAddress.get(a.address)?.status_ms ?? null }));
  const mapped = new Map(list.map(a => [a.address, a]));
  // Repeat until stable so descendants work even if core order is child first.
  for (let pass = 0; pass < raw.length; pass++) {
    let added = false;
    for (const t of raw) {
      if (mapped.has(t.address) || !t.parent || t.state === "finished") continue;
      const parent = mapped.get(t.parent);
      if (!parent) continue;
      const status = normal(t.status ?? t.report?.state, true);
      const a = { address: t.address, pane: null, parent: t.parent, child: true,
        space: parent.space, space_name: parent.space_name, machine: parent.machine,
        tab: parent.tab, tab_name: parent.tab_name, tab_index: parent.tab_index,
        status, title: agentTitle({ title: t.title, program: t.program, address: t.address }, t),
        program: t.program, status_ms: t.status_ms ?? null, focused: false };
      mapped.set(a.address, a); list.push(a); added = true;
    }
    if (!added) break;
  }
  const blockers = list.filter(a => a.status === "blocked").sort((a, b) =>
    (b.status_ms ?? 0) - (a.status_ms ?? 0) || byText(a.address, b.address));
  const descendants = new Map();
  for (const a of list.filter(a => a.child)) {
    const seen = new Set();
    let parent = a.parent;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      if (!descendants.has(parent)) descendants.set(parent, []);
      descendants.get(parent).push(a);
      parent = mapped.get(parent)?.parent;
    }
  }
  return { spaces: spaceList, panes: paneList, list, mapped, rawByAddress, blockers, descendants, spaceById,
    blinking: new Set(blockers.slice(0, 3).map(a => a.address)) };
}

// What a HEAP shows for a space (null: every space): its agents and its commands
// (DATA.procs: main.js readScene()), in a new list (callers sort it). Grouped by
// space once per scene (every stick and stack row asks), in the scene's order.
export function heapOf(data, spaceId = null) {
  if (!data.heapBy) {
    data.heapBy = new Map();
    for (const a of [...data.list, ...(data.procs ?? [])]) {
      const list = data.heapBy.get(a.space);
      if (list) list.push(a); else data.heapBy.set(a.space, [a]);
    }
  }
  if (spaceId === null) return [...data.list, ...(data.procs ?? [])];
  return [...(data.heapBy.get(spaceId) ?? [])];
}
// How many agents need you in a space (its FAULT n), counted once per scene.
export function faultsIn(data, spaceId) {
  if (!data.faultBy) {
    data.faultBy = new Map();
    for (const a of data.blockers) data.faultBy.set(a.space, (data.faultBy.get(a.space) ?? 0) + 1);
  }
  return data.faultBy.get(spaceId) ?? 0;
}
// Finished and not seen yet in a space: its agents' and its commands', counted
// once per scene.
export function doneIn(data, spaceId) {
  if (!data.doneBy) {
    data.doneBy = new Map();
    for (const a of [...data.list, ...(data.procs ?? [])]) if (a.status === "done" && !a.child) data.doneBy.set(a.space, (data.doneBy.get(a.space) ?? 0) + 1);
  }
  return data.doneBy.get(spaceId) ?? 0;
}

export function remember(previous, current, raw, now) {
  const byAddress = new Map(previous.filter(a => a && typeof a.address === "string" &&
    Number.isFinite(a.lastSeen) && now - a.lastSeen < HISTORY_AGE).map(a => [a.address, a]));
  for (const a of current) byAddress.set(a.address, {
    address: a.address, title: a.title, space: a.space, space_name: a.space_name,
    tab: a.tab, tab_name: a.tab_name, tab_index: a.tab_index, machine: a.machine,
    program: a.program, child: a.child, parent: a.parent, lastSeen: now
  });
  const live = new Set(raw.map(t => t.address));
  return [...byAddress.values()].sort((a, b) => b.lastSeen - a.lastSeen).slice(0, HISTORY_LIMIT)
    .map(a => live.has(a.address) ? { ...a, missing: false, dead: false, ended: null, asked: null }
      : { ...a, missing: true });
}

// DEAD: core's listing (it came) lists it finished: so it stays (main.js
// asks no more of it). One the listing doesn't have (its machine away, its
// core restarted) is unavailable for now: ASKED is when (main.js asks again
// a minute on, or as its machine comes back: it may be listed finished
// then). One listed live, or asked while no listing came, is asked again
// as before (main.js exitsDue()).
export function confirm(history, listing, now) {
  const rows = Array.isArray(listing) ? listing : listing?.terminals;
  const listed = Array.isArray(rows);
  const indexed = new Map((listed ? rows : []).map(t => [t.address, t]));
  return history.map(a => {
    if (!a.missing) return a;
    const t = indexed.get(a.address);
    const dead = t?.state === "finished";
    return { ...a, dead, ended: dead ? t.finished_ms ?? a.ended ?? now : null, asked: listed ? (t ? null : now) : a.asked ?? null };
  });
}

export function ghosts(history) {
  return history.filter(a => a.missing).map(a => ({ ...a, focused: false,
    status: a.dead ? "dead" : "unavailable" }));
}

// DRAWN(k, n): whether the tower in place K of N (in the order towers()
// gives) is drawn (main.js's sticks draw those near what shows); one that
// isn't is its space alone, without floors (none worked out for it).
export function towers(data, history, drawn = null) {
  const all = ghosts(history);
  const spaces = data.spaces.map(s => ({ ...s, tabs: [...s.tabs] }));
  // (Spaces by id, and the agents gone by their space and tab, found once:
  // not a look through every space for each one, nor through all of them
  // for each tab.)
  const byId = new Map(), gone = new Map();
  for (const s of spaces) if (!byId.has(s.id)) byId.set(s.id, s);
  for (const a of all) {
    let s = byId.get(a.space);
    if (!s) { s = { id: a.space, name: a.space_name, machine: a.machine, active: false, tabs: [] }; spaces.push(s); byId.set(a.space, s); }
    if (!s.tabs.some(t => t.id === a.tab)) s.tabs.push({ id: a.tab, name: a.tab_name, active: false, settled: true });
    let tabs = gone.get(a.space);
    if (!tabs) gone.set(a.space, tabs = new Map());
    const list = tabs.get(a.tab);
    if (list) list.push(a); else tabs.set(a.tab, [a]);
  }
  // Each tab's panes, in their order, found once (not once per tab).
  const byTab = new Map();
  for (const p of data.panes) {
    const list = byTab.get(p.tab);
    if (list) list.push(p); else byTab.set(p.tab, [p]);
  }
  const sorted = spaces.sort((a, b) => Number(!!a.machine) - Number(!!b.machine));
  return sorted.map((s, k) => {
    if (drawn && !drawn(k, sorted.length)) return s;
    const floors = s.tabs.map(t => {
      const windows = (byTab.get(t.id) ?? []).map(p => data.mapped.get(p.terminal) ?? {
        address: p.terminal, pane: p.pane, title: p.title, status: p.terminal ? "shell" : "mod", program: p.program });
      windows.push(...(gone.get(s.id)?.get(t.id) ?? []));
      const attic = 12 * Math.max(0, ...windows.map(a => data.descendants.get(a.address)?.length ?? 0));
      return { ...t, windows, height: 24 + attic };
    });
    const maxPanes = Math.max(1, ...floors.map(f => f.windows.length));
    const paneCount = s.tabs.reduce((n, t) => n + (byTab.get(t.id)?.length ?? 0), 0);
    // +14 everywhere: the floor-number column main.js draws on each floor, so the
    // windows keep the room they had before it.
    return { ...s, floors, width: Math.max(104 + 14, 24 * floors.length + 16 + 14, 14 * maxPanes + 18 + 14),
      height: Math.max(70, floors.reduce((n, f) => n + f.height, 0) + 22 + Math.min(60, paneCount * 3)) };
  });
}

// Fit the complete towers, including scaled roof signs, below the fixed HUD.
// A crowded city keeps its base geometry and scrolls instead of shrinking text.
// `extra`: fixed px under the towers (their git lines), outside the scaling.
export function skylineGeometry(blocks, band, extra = 0) {
  const river = blocks.some(s => s.machine);
  const total = blocks.reduce((n, s) => n + s.width, 0) +
    24 * Math.max(0, blocks.length - 1) + (river ? 116 : 0);
  const tallest = Math.max(1, ...blocks.map(s => s.height + 54));
  const availableHeight = Math.max(1, band.height - 40 - 24 - extra);
  const availableWidth = Math.max(1, band.width - 48);
  const scale = Math.max(1, Math.min(2.5, availableHeight / tallest, availableWidth / Math.max(1, total)));
  return { scale, width: Math.max(band.width, total * scale + 48),
    height: Math.max(band.height - 40, tallest * scale + 24 + extra), river };
}
