#!/usr/bin/env python3
"""Mutation runs for tests/verify.mjs: each mutation is applied to a fresh copy
of the files (never the originals), then the tests run against the copy with
RAM_HOME. A mutation that the tests don't notice ("SURVIVED") is a check missing.

    python3 tests/mutate.py muts.json             mutate this package's files
    RAM_SRC=~/.config/herdr-app python3 tests/mutate.py muts.json
    RAM_TEST=search-e2e.mjs python3 tests/mutate.py muts.json    against the end-to-end test
    RAM_MUT_DIR=/tmp/ram-mut-2 python3 tests/mutate.py part2.json   its own copy, so verify.mjs
                                                                   runs can go side by side
                                                                   (never the end-to-end test:
                                                                   it checks $TMPDIR's leftovers)

muts.json is a list of [name, path, old, new]: in the copy of PATH, OLD (which
must occur exactly once) becomes NEW.

Each kill says why, from what the suite printed: its first AssertionError
line, else the first line naming an Error (a crash). The suite's output goes
to files, not pipes: on macOS a pipe keeps only its first 64 KiB once node
exits, and a crash in a module loaded as a data: URL starts with that URL
(hundreds of KiB), so the line saying what went wrong was lost.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.expanduser(os.environ.get("RAM_SRC", os.path.dirname(HERE)))
TEST = os.environ.get("RAM_TEST", "verify.mjs")
COPY = os.environ.get("RAM_MUT_DIR", "/tmp/ram-mut")
PARTS = ["keys.json", ".gitignore", "RECIPE.md", "layouts", "themes", "mods/ram", "mods/ram-pane", "mods/prefix", "mods/text-bigger",
         "mods/text-smaller", "mods/ram-menu", "mods/ram-toast", "mods/ram-notice", "mods/ram-prefix", "mods/ram-text-bigger",
         "mods/ram-text-smaller", "mods/night-city", "mods/traveler-spaces"]
# How much of the line saying why a mutant was killed is printed.
MSG = 200


def fresh():
    shutil.rmtree(COPY, ignore_errors=True)
    os.makedirs(COPY + "/mods")
    for p in PARTS:
        src, dst = f"{SRC}/{p}", f"{COPY}/{p}"
        if os.path.isdir(src):
            shutil.copytree(src, dst)
        elif os.path.isfile(src):
            shutil.copy2(src, dst)


def suite():
    """Run the suite on the copy: its exit code, what it printed on stdout and on stderr."""
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        r = subprocess.run(["node", os.path.join(HERE, TEST)], env={**os.environ, "RAM_HOME": COPY},
                           stdout=out, stderr=err, timeout=600)
        out.seek(0)
        err.seek(0)
        return r.returncode, out.read().decode("utf-8", "replace"), err.read().decode("utf-8", "replace")


def why(out, err):
    """The line that says why a suite failed: the first AssertionError line,
    else the first line naming an Error, stderr's first (where node writes a
    crash); never a line of a data: URL (where a module loaded as one threw,
    or a stack frame in it: base64 that may spell anything); cut to MSG."""
    url = lambda l: l.lstrip().startswith("data:") or ";base64," in l
    lines = [l for l in (out + "\n" + err).splitlines() if not url(l)]
    pick = next((l for l in lines if "AssertionError" in l), None)
    if pick is None:
        pick = next((l for l in err.splitlines() + out.splitlines() if "Error" in l and not url(l)), "")
    return pick.strip()[:MSG]


def run(muts):
    results = []
    for name, path, old, new in muts:
        fresh()
        f = f"{COPY}/{path}"
        if not os.path.isfile(f):
            results.append((name, f"NO FILE {path} in {SRC}", ""))
            continue
        text = open(f).read()
        n = text.count(old)
        if n != 1:
            results.append((name, f"BAD MUTATION (found {n}x)", ""))
            continue
        open(f, "w").write(text.replace(old, new))
        code, out, err = suite()
        results.append((name, "killed" if code != 0 else "SURVIVED", why(out, err) if code != 0 else ""))
    shutil.rmtree(COPY, ignore_errors=True)
    for r in results:
        print(" | ".join(r))
    return all(r[1] == "killed" for r in results)


if __name__ == "__main__":
    sys.exit(0 if run(json.load(open(sys.argv[1]))) else 1)
