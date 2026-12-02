#!/usr/bin/env python3
"""Find Beni-related repositories that are not on the list yet.

Runs daily from .github/workflows/discover.yml and leaves the readme modified so
that create-pull-request can open a draft PR for review.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
README = ROOT / "readme.md"
CONFIG = ROOT / ".github" / "discover-config.json"
BODY = ROOT / ".discover" / "pr-body.md"
# Only repos that mention Beni together with a robot-ish word, or Mondo Robotics.
STRONG = re.compile(
    r"mondo\s*robotics|mondo\s*beni|open[- ]beni"
    r"|beni\s*(robot|wheel|camera|lz100|parkour|sdk)"
    r"|(robot|wheel|camera|sdk)\s*beni",
    re.I,
)
TOKEN = os.environ.get("GITHUB_TOKEN", "")
DRY_RUN = os.environ.get("DRY_RUN", "").lower() in {"1", "true", "yes"}


def api(path: str, params: dict[str, str] | None = None) -> dict:
    url = "https://api.github.com" + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "awesome-beni-discover",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def known_repos(text: str) -> set[str]:
    found = re.findall(r"https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)", text)
    return {item.lower().rstrip("/") for item in found}


def clean_description(repo: dict) -> str:
    text = (repo.get("description") or "").strip()
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"^(a|an|the)\s+", "", text, flags=re.I)
    if not text:
        text = "Beni-related project found by the daily scan"
    text = text.rstrip(" .,;:").strip()
    text = text[:1].upper() + text[1:]
    return text + "."


def main() -> int:
    if not TOKEN:
        print("GITHUB_TOKEN is missing", file=sys.stderr)
        return 1

    config = json.loads(CONFIG.read_text())
    readme = README.read_text()
    skip = {item.lower() for item in config.get("skip", [])}
    deny_words = [word.lower() for word in config.get("deny_keywords", [])]
    already = known_repos(readme)

    candidates: dict[str, dict] = {}
    for query in config["queries"]:
        try:
            results = api("/search/repositories", {"q": query, "sort": "updated", "per_page": "30"})
        except Exception as error:  # noqa: BLE001 - report and keep going
            print(f"search failed for {query!r}: {error}", file=sys.stderr)
            continue
        for repo in results.get("items", []):
            full_name = repo["full_name"]
            key = full_name.lower()
            if key in already or key in skip or repo.get("fork") or repo.get("archived"):
                continue
            haystack = f"{full_name} {repo.get('description') or ''}"
            if not STRONG.search(haystack):
                continue
            if any(word in haystack.lower() for word in deny_words):
                continue
            candidates[key] = repo

    if not candidates:
        print("No new candidates.")
        return 0

    ordered = sorted(candidates.values(), key=lambda item: item["stargazers_count"], reverse=True)
    entries = [f"- [{repo['name']}]({repo['html_url']}) - {clean_description(repo)}" for repo in ordered]

    block = "\n".join(entries)
    section = config.get("section", "## Projects")
    start = readme.find(section)
    if start == -1:
        updated = readme.rstrip() + "\n\n" + block
    else:
        nxt = readme.find("\n## ", start + len(section))
        if nxt == -1:
            updated = readme.rstrip() + "\n" + block
        else:
            prefix = readme[:nxt].rstrip()
            separator = "\n" if not prefix.endswith(section) else "\n\n"
            updated = prefix + separator + block + "\n" + readme[nxt:]

    print(f"{len(ordered)} candidate(s):")
    for repo in ordered:
        print(f"  {repo['full_name']} ({repo['stargazers_count']} stars)")

    if DRY_RUN:
        return 0

    README.write_text(updated)
    BODY.parent.mkdir(parents=True, exist_ok=True)
    rows = [
        "| Repository | Stars | License | Last push |",
        "| --- | --- | --- | --- |",
    ]
    for repo in ordered:
        license_id = (repo.get("license") or {}).get("spdx_id") or "-"
        rows.append(
            f"| [{repo['full_name']}]({repo['html_url']}) | {repo['stargazers_count']} | {license_id} | "
            f"{repo['pushed_at'][:10]} |"
        )
    BODY.write_text(
        "Found by the daily scan. Descriptions are generated from each repository's own\n"
        "description, so edit them before merging.\n\n"
        + "\n".join(rows)
        + "\n\nRemove any entry you do not want, then merge or close this PR.\n"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
