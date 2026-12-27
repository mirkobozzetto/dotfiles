#!/usr/bin/env python3
"""Expose the Claude Code skills and instructions to Pi Roam.

Run again after adding a skill, or after editing CLAUDE.md, a rule or
pi-note.md.

Pi Roam reads skills from ~/.config/pi/skills and ~/.agents/skills, and fills
its `/` menu from ~/.config/pi/prompts. This links each skill (no copy: the
source stays the single version) and writes one `/name` prompt per skill.

Every skill is offered except those switched off in Claude Code and those
named in skills-off.txt: a new Claude skill needs no edit here.

Pi Roam reads its global instructions from ~/.config/pi/AGENTS.md. That file is
assembled from ~/.claude/CLAUDE.md, the rules Claude Code always loads (those
without `paths`), and pi-note.md, which says what differs in Pi Roam.

Only what this script made is ever replaced: symlinks in skills/, prompt files
carrying the `generated-by` field, and an AGENTS.md starting with it.
"""
import json
import re
from pathlib import Path

HOME = Path.home()
CLAUDE = HOME / ".claude"
SKILLS = HOME / ".config/pi/skills"
PROMPTS = HOME / ".config/pi/prompts"
OFF = Path(__file__).resolve().parent / "skills-off.txt"
AGENTS = HOME / ".config/pi/AGENTS.md"
NOTE = Path(__file__).resolve().parent / "pi-note.md"
MARK = "generated-by: sync-skills"
NAME = re.compile(r"[\w-]+")

# First source of a name wins, as in Pi Roam.
SOURCES = [
    Path(__file__).resolve().parent.glob("*/SKILL.md"),
    (HOME / "code/skills/arsenal/plugins").glob("*/skills/*/SKILL.md"),
    (HOME / "stuffs/espresso/skills").glob("*/SKILL.md"),
    (CLAUDE / "skills").glob("*/SKILL.md"),
]
# Pi Roam already reads these: they only need their `/name` prompt.
SHARED = (HOME / ".agents/skills").glob("*/SKILL.md")


def field(text, key):
    """A top-level frontmatter value: plain, quoted or block."""
    front = re.match(r"---\n(.*?)\n---", text, re.S)
    found = front and re.search(
        rf"^{key}:[ \t]*(.*(?:\n[ \t]+.*)*)", front[1], re.M
    )
    if not found:
        return ""
    value = re.sub(r"^[|>][+-]?\s*\n", "", found[1])
    return " ".join(value.split()).strip("\"'")


def write_instructions():
    head = f"<!-- {MARK}"
    if AGENTS.is_symlink() or (
        AGENTS.exists() and not AGENTS.read_text().startswith(head)
    ):
        print(f"kept as is, written by hand: {AGENTS}")
        return
    rules = sorted((CLAUDE / "rules").glob("**/*.md"))
    always = [r for r in rules if not field(r.read_text(), "paths")]
    sources = [CLAUDE / "CLAUDE.md", *always, NOTE]
    parts = [f"{head}. Do not edit: edit the sources, then run sync-skills.py. -->"]
    for source in sources:
        name = source.relative_to(HOME)
        parts.append(f"<!-- source: ~/{name} -->\n\n{source.read_text().strip()}")
    AGENTS.write_text("\n\n".join(parts) + "\n")
    print(f"AGENTS.md assembled from {', '.join(s.name for s in sources)}")


def main():
    settings = json.loads((CLAUDE / "settings.json").read_text())
    off = {k for k, v in settings.get("skillOverrides", {}).items() if v == "off"}
    lines = (line.split("#")[0].strip() for line in OFF.read_text().splitlines())
    off |= {line for line in lines if line}

    SKILLS.mkdir(parents=True, exist_ok=True)
    PROMPTS.mkdir(parents=True, exist_ok=True)
    for old in SKILLS.iterdir():
        if old.is_symlink():
            old.unlink()
    for old in PROMPTS.glob("*.md"):
        if MARK in old.read_text():
            old.unlink()

    seen, linked = set(), 0
    groups = [(s, True) for s in SOURCES] + [(SHARED, False)]
    for files, link in groups:
        for file in sorted(files):
            folder = file.parent
            if folder.name in off or folder.suffix == ".zip":
                continue
            text = file.read_text()
            name = field(text, "name") or folder.name
            description = field(text, "description")
            if name in off or name in seen or not description or not NAME.fullmatch(name):
                continue
            seen.add(name)
            path = file
            if link:
                target = SKILLS / name
                if target.exists():
                    print(f"kept as is, not a link: {target}")
                    continue
                target.symlink_to(folder.resolve())
                path = target / "SKILL.md"
                linked += 1
            prompt = PROMPTS / f"{name}.md"
            if prompt.exists():
                print(f"kept as is, written by hand: {prompt}")
                continue
            hint = field(text, "argument-hint")
            prompt.write_text(
                "---\n"
                f"description: {json.dumps(description[:160], ensure_ascii=False)}\n"
                + (f"argument-hint: {json.dumps(hint, ensure_ascii=False)}\n" if hint else "")
                + f"{MARK}\n---\n"
                f"Use the `{name}` skill: read `{path}` in full, then follow it.\n\n"
                "Arguments: $ARGUMENTS\n"
            )
    print(f"{linked} skills linked, {len(seen)} commands in the / menu")
    write_instructions()


if __name__ == "__main__":
    main()
