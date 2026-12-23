#!/usr/bin/env python3
"""Bump the app version and cache-busting numbers for a release.

Usage (from the repo root):
  python3 .claude/skills/release/bump.py            # next patch version, e.g. v1.15.33 -> v1.15.34
  python3 .claude/skills/release/bump.py 1.16.0     # a chosen version
  python3 .claude/skills/release/bump.py --check    # show the current version and what would change; change nothing

It reads the higher of the local version and origin/main's (run `git fetch` first), then:
  1. sets the version in index.html (menu info and version stamp), trip.html and sw.js (CACHE name);
  2. for every CSS or JS file changed since HEAD (staged, unstaged or new), sets its ?v= number to the
     new version in all HTML pages and in sw.js's STATIC list, so browsers fetch the new copy.
"""
import os, re, subprocess, sys

ROOT = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True, check=True).stdout.strip()
os.chdir(ROOT)

PLACES = [  # (file, pattern with one group around the version number)
    ('index.html', r'(?<= · v)(\d+\.\d+\.\d+)(?=</div>)'),
    ('index.html', r'(?<=aria-label="App version">v)(\d+\.\d+\.\d+)'),
    ('trip.html', r'(?<=<span class="version">v)(\d+\.\d+\.\d+)'),
    ('sw.js', r"(?<=trainspotting-shell-v)(\d+\.\d+\.\d+)"),
]


def vtuple(v):
    return tuple(int(x) for x in v.split('.'))


def read(path, ref=None):
    if ref:
        r = subprocess.run(['git', 'show', f'{ref}:{path}'], capture_output=True, text=True)
        return r.stdout if r.returncode == 0 else ''
    with open(path, encoding='utf-8') as f:
        return f.read()


def current(ref=None):
    found = []
    for path, pat in PLACES:
        m = re.search(pat, read(path, ref))
        if m:
            found.append(m.group(1))
    return found


def changed_assets():
    out = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True, check=True).stdout
    files = []
    for line in out.splitlines():
        path = line[3:].split(' -> ')[-1].strip().strip('"')
        if line[:2].strip() == 'D':
            continue
        if path.endswith(('.css', '.js')) and path != 'sw.js' and not path.startswith(('tests/', '.claude/', 'worker/', 'led/')):
            files.append(path)
    return sorted(set(files))


def pages():
    result = []
    for dirpath, dirs, names in os.walk('.'):
        dirs[:] = [d for d in dirs if not d.startswith('.') and d not in ('node_modules', 'tests', 'worker', 'led')]
        result += [os.path.join(dirpath, n)[2:] for n in names if n.endswith('.html')]
    return sorted(result) + ['sw.js']


def main():
    args = sys.argv[1:]
    check = '--check' in args
    args = [a for a in args if a != '--check']
    local, remote = current(), current('origin/main')
    if len(set(local)) != 1:
        sys.exit(f'Version places disagree locally: {local}. Fix them by hand first.')
    have = max([local[0]] + remote, key=vtuple)
    if args:
        new = args[0].lstrip('v')
        if vtuple(new) <= vtuple(have):
            sys.exit(f'v{new} is not newer than v{have} (local v{local[0]}, origin/main {remote or "unknown"}).')
    else:
        a, b, c = vtuple(have)
        new = f'{a}.{b}.{c + 1}'
    assets = changed_assets()
    print(f'Local v{local[0]}, origin/main {"v" + remote[0] if remote else "unknown"} -> v{new}')
    print('Cache-busting ?v= bumps:', ', '.join(assets) if assets else 'none (no CSS/JS changed)')
    if check:
        return
    edits = {}
    for path, pat in PLACES:
        text = edits.get(path) or read(path)
        text, n = re.subn(pat, new, text, count=1)
        if n != 1:
            sys.exit(f'Could not find the version in {path} ({pat}).')
        edits[path] = text
    for path in pages():
        text = edits.get(path) or read(path)
        before = text
        for asset in assets:
            name = re.escape(os.path.basename(asset))
            text = re.sub(r'((?:^|[\'"/])' + name + r'\?v=)[0-9][0-9.]*', r'\g<1>' + new, text, flags=re.M)
        if text != before:
            edits[path] = text
    for path, text in edits.items():
        with open(path, 'w', encoding='utf-8') as f:
            f.write(text)
        print('updated', path)
    left = [p for p in pages() if any(re.search(r'v' + re.escape(local[0]) + r'(?![\d.])', read(p)) for _ in [0]) and p in ('index.html', 'trip.html', 'sw.js')]
    if left:
        print('Note: the old version still appears in', ', '.join(left), '- check whether it should change too.')


if __name__ == '__main__':
    main()
