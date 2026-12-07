"""Check hook variants written in the HOOK_STACK.md format.

Usage: .venv/bin/python tools/hook_check.py deliverables/<video>/hooks.md

Per hook: Text Overlay up to 6 words, Spoken Line up to 7 words, and the two
must not repeat each other word for word. Exit code 1 if any hook fails.
"""
import re
import sys
from pathlib import Path

LIMITS = {"Text Overlay": 6, "Spoken Line": 7}


def words(text):
    return re.findall(r"[\w\d][\w\d,.%-]*", text.replace("—", " "))


def norm(text):
    return [w.lower().strip(",.") for w in words(text)]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    text = Path(sys.argv[1]).read_text(encoding="utf-8")
    hooks = re.split(r"^### ", text, flags=re.M)[1:]
    if not hooks:
        sys.exit("No hooks found: each hook starts with '### '.")
    failed = False
    for hook in hooks:
        title = hook.splitlines()[0].strip()
        fields = {}
        for name in LIMITS:
            m = re.search(rf"{name}:\s*(.+)", hook)
            fields[name] = m.group(1).strip().strip("«»\"") if m else ""
        problems = []
        for name, limit in LIMITS.items():
            n = len(words(fields[name]))
            if not fields[name]:
                problems.append(f"no {name}")
            elif n > limit:
                problems.append(f"{name} has {n} words, limit {limit}")
        if fields["Text Overlay"] and norm(fields["Text Overlay"]) == norm(fields["Spoken Line"]):
            problems.append("Text Overlay repeats Spoken Line word for word")
        counts = ", ".join(f"{name} {len(words(fields[name]))}" for name in LIMITS)
        print(f"{'FAIL' if problems else 'OK  '} {title}: {counts}" + (f" — {'; '.join(problems)}" if problems else ""))
        failed |= bool(problems)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
