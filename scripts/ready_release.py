"""Plan approved fixture releases and check the exact pin again inside the render lock."""
import argparse
import datetime
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path


PINS = "config/slot-pins.json"
HISTORY = "history/used-topics.json"


def git(*args):
    return subprocess.check_output(["git", *args])


def output(**values):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
        for key, value in values.items():
            print(f"{key}={value}", file=out)


def fixture(pin):
    return None if pin.get("hold") else pin.get("fixture")


def identify(path, data):
    video = json.loads(data)
    name = video["id"]
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", name) or path != f"config/fixtures/{name}.json":
        raise ValueError(f"Invalid fixture identity at {path}")
    return name, hashlib.sha256(data).hexdigest()


def plan(pins, previous, changed, current, catch_up=""):
    """A release pin on main is the QA signal. Ignore notes, unpinned drafts and old slots."""
    if catch_up and (catch_up not in pins or not fixture(pins[catch_up]) or catch_up < current):
        raise ValueError("Catch-up requires a current or future unheld pin")
    releases = {}
    for slot, pin in sorted(pins.items()):
        path = fixture(pin)
        if not path or slot < current or (catch_up and slot != catch_up):
            continue
        if not catch_up and path == fixture(previous.get(slot, {})) and path not in changed:
            continue
        if not re.fullmatch(r"[0-9]{8}-(04|10|16|22)", slot):
            raise ValueError(f"Invalid release slot {slot}")
        datetime.datetime.strptime(slot, "%Y%m%d-%H")
        name, digest = identify(path, Path(path).read_bytes())
        releases.setdefault(name, {"slot": slot, "digest": digest})
    return list(releases.values())


def current_slot():
    now = datetime.datetime.now(datetime.timezone.utc)
    return (now - datetime.timedelta(hours=(now.hour-4)%6)).strftime("%Y%m%d-%H")


def check(slot, expected, final=False):
    # A later merge may hold the slot, replace the pin or change its fixture while queued.
    def read(path):
        return git("show", "origin/main:" + path) if final else Path(path).read_bytes()

    pin = json.loads(read(PINS)).get(slot, {})
    path = fixture(pin)
    if not path:
        if final:
            raise ValueError("Pin removed or held during render")
        print(f"No active fixture for {slot}")
        output(go="false")
        return
    name, digest = identify(path, read(path))
    if expected and expected != digest:
        raise ValueError(f"Pin changed for {slot}, refusing stale release")
    if final:
        verify_pair(name)
        return
    # Also cover an artifact successfully uploaded immediately before a failed history push.
    # The render runner checks this again on 'Re-run failed jobs', which can skip the check job.
    if os.getenv("FORCE") != "true":
        used = json.loads(read(HISTORY))["used"]
        if any(row.get("slot") == slot or row.get("video_id") == name for row in used
               if row.get("source", "daily") == "daily"):
            print(f"Already recorded: {slot} or {name}")
            output(go="false")
            return
        query = f"repos/{os.environ['GITHUB_REPOSITORY']}/actions/artifacts?name=daily-video-{name}"
        result = json.loads(subprocess.check_output(["gh", "api", query]))
        if result["total_count"]:
            raise ValueError(f"Artifact exists for {name} without history. Reconcile before retrying.")
    print(f"Verified {slot} → {name}")
    output(go="true", slot=slot, digest=digest, video=name)


def verify_pair(name):
    folder = Path("output")
    if [v["id"] for v in json.loads(Path("scripts.json").read_bytes())["videos"]] != [name]:
        raise ValueError("Picker returned a different video")
    if not (folder / f"{name}.mp4").stat().st_size or not json.loads((folder / f"{name}.json").read_bytes())["title"]:
        raise ValueError("Incomplete Drive pair")
    licence = (folder / "voice-licence.txt").read_text()
    if not re.search(rf"^{re.escape(name)} commercial:\S+", licence, re.MULTILINE):
        raise ValueError("Missing matching commercial licence")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["plan", "resolve", "check", "final"])
    args = parser.parse_args()
    if args.command == "resolve":
        output(slot=os.getenv("SLOT") or current_slot())
    elif args.command == "plan":
        catch_up = os.environ.get("CATCH_UP", "").strip()
        manual = os.environ["GITHUB_EVENT_NAME"] == "workflow_dispatch"
        if manual and not catch_up:
            raise ValueError("Specify exactly one slot")
        previous = {} if manual or not json.loads(Path(PINS).read_bytes()) else json.loads(git("show", "HEAD^:" + PINS))
        changed = [] if manual else git("diff", "--name-only", "HEAD^", "HEAD").decode().splitlines()
        releases = plan(json.loads(Path(PINS).read_bytes()), previous, changed, current_slot(), catch_up)
        print("Eligible pins:", releases)
        output(releases=json.dumps(releases))
    else:
        slot = os.getenv("SLOT") or current_slot()
        check(slot, os.getenv("DIGEST"), args.command == "final")


if __name__ == "__main__":
    main()
