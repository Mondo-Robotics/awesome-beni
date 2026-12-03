#!/usr/bin/env python3
"""Find Beni-related GitHub repositories and Hugging Face Spaces that are new.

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
TOKEN = os.environ.get("GITHUB_TOKEN", "")
DRY_RUN = os.environ.get("DRY_RUN", "").lower() in {"1", "true", "yes"}

# Only repos and Spaces that mention Beni together with a robot-ish word, or Mondo Robotics.
STRONG = re.compile(
    r"mondo\s*robotics|mondo\s*beni|open[- ]beni"
    r"|beni\s*(robot|wheel|camera|lz100|parkour|sdk)"
    r"|(robot|wheel|camera|sdk)\s*beni",
    re.I,
)


def fetch(url: str, headers: dict[str, str] | None = None, timeout: int = 30) -> bytes:
    request = urllib.request.Request(url, headers=headers or {"User-Agent": "awesome-beni-discover"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def github_api(path: str, params: dict[str, str] | None = None) -> dict:
    url = "https://api.github.com" + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    payload = fetch(
        url,
        {
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "awesome-beni-discover",
        },
    )
    return json.loads(payload)


def hf_spaces(query: str) -> list[dict]:
    url = "https://huggingface.co/api/spaces?" + urllib.parse.urlencode({"search": query, "limit": "50"})
    return json.loads(fetch(url))


def plain_text(markdown: str) -> str:
    text = re.sub(r"\A---.*?\n---\n", "", markdown, flags=re.S)
    text = re.sub(r"```.*?```", " ", text, flags=re.S)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"[#>*_`|]+", " ", text)
    for line in text.splitlines():
        candidate = re.sub(r"\s+", " ", line).strip()
        if len(candidate) > 25:
            return candidate
    return ""


def clean_description(text: str, fallback: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"^(a|an|the)\s+", "", text, flags=re.I)
    if not text:
        text = fallback
    sentence = re.search(r"[.!?](?:\s|$)", text)
    if sentence and sentence.end() <= 150:
        text = text[: sentence.end()]
    elif len(text) > 150:
        text = text[:150].rsplit(" ", 1)[0]
    text = text.rstrip(" .,;:").strip()
    return text[:1].upper() + text[1:] + "."


def insert_section(readme: str, section: str, entries: list[str]) -> str:
    if not entries:
        return readme
    block = "\n".join(entries)
    start = readme.find(section)
    if start == -1:
        return readme.rstrip() + "\n\n" + block + "\n"
    nxt = readme.find("\n## ", start + len(section))
    if nxt == -1:
        return readme.rstrip() + "\n" + block + "\n"
    prefix = readme[:nxt].rstrip()
    separator = "\n" if not prefix.endswith(section) else "\n\n"
    return prefix + separator + block + "\n" + readme[nxt:]


def main() -> int:
    if not TOKEN:
        print("GITHUB_TOKEN is missing", file=sys.stderr)
        return 1

    config = json.loads(CONFIG.read_text())
    readme = README.read_text()
    skip = {item.lower() for item in config.get("skip", [])}
    deny_words = [word.lower() for word in config.get("deny_keywords", [])]
    already = {item.lower() for item in re.findall(r"https?://[^\s)]+", readme)}

    rows: list[tuple[str, str, int | str, str, str]] = []
    sections: dict[str, list[str]] = {}

    # --- GitHub repositories -------------------------------------------------
    repo_hits: dict[str, dict] = {}
    for query in config["queries"]:
        try:
            results = github_api("/search/repositories", {"q": query, "sort": "updated", "per_page": "30"})
        except Exception as error:  # noqa: BLE001 - report and keep going
            print(f"github search failed for {query!r}: {error}", file=sys.stderr)
            continue
        for repo in results.get("items", []):
            name = repo["full_name"]
            key = name.lower()
            if key in skip or repo.get("fork") or repo.get("archived"):
                continue
            if repo["html_url"].lower() in already:
                continue
            haystack = f"{name} {repo.get('description') or ''}"
            if not STRONG.search(haystack) or any(word in haystack.lower() for word in deny_words):
                continue
            repo_hits[key] = repo

    for repo in sorted(repo_hits.values(), key=lambda item: item["stargazers_count"], reverse=True):
        description = clean_description(repo.get("description") or "", "Beni-related project found by the daily scan")
        sections.setdefault(config.get("section", "## Projects"), []).append(
            f"- [{repo['name']}]({repo['html_url']}) - {description}"
        )
        license_id = (repo.get("license") or {}).get("spdx_id") or "-"
        rows.append(("GitHub", f"[{repo['full_name']}]({repo['html_url']})",
                     repo["stargazers_count"], license_id, repo["pushed_at"][:10]))

    # --- Hugging Face Spaces -------------------------------------------------
    space_hits: dict[str, dict] = {}
    for query in config.get("hf_queries", []):
        try:
            results = hf_spaces(query)
        except Exception as error:  # noqa: BLE001 - report and keep going
            print(f"hugging face search failed for {query!r}: {error}", file=sys.stderr)
            continue
        for space in results:
            space_id = space["id"]
            key = space_id.lower()
            url = f"https://huggingface.co/spaces/{space_id}"
            if key in skip or url.lower() in already:
                continue
            title = (space.get("cardData") or {}).get("title") or space_id.split("/")[-1]
            haystack = f"{space_id} {title}"
            if not STRONG.search(haystack):
                continue
            if any(word in haystack.lower() for word in deny_words):
                continue
            space_hits[key] = space

    for space in sorted(space_hits.values(), key=lambda item: item.get("likes", 0), reverse=True):
        space_id = space["id"]
        url = f"https://huggingface.co/spaces/{space_id}"
        try:
            space = json.loads(fetch(f"https://huggingface.co/api/spaces/{space_id}"))
        except Exception:  # noqa: BLE001 - fall back to the search payload
            pass
        card = space.get("cardData") or {}
        title = card.get("title") or space_id.split("/")[-1]
        description = ""
        try:
            description = plain_text(fetch(f"{url}/raw/main/README.md").decode("utf-8", "replace"))
        except Exception:  # noqa: BLE001 - a Space without a readable readme is still worth listing
            pass
        sections.setdefault(config.get("hf_section", "## Hugging Face"), []).append(
            f"- [{title}]({url}) - {clean_description(description, 'Hugging Face Space related to Beni')}"
        )
        rows.append(("Hugging Face", f"[{title}]({url})", space.get("likes", 0),
                     card.get("license") or "-", (space.get("lastModified") or "")[:10]))

    BODY.parent.mkdir(parents=True, exist_ok=True)
    if not rows:
        BODY.write_text("No new Beni projects were found by today's scan.\n")
        print("No new candidates.")
        return 0

    updated = readme
    for section, entries in sections.items():
        updated = insert_section(updated, section, entries)

    print(f"{len(rows)} candidate(s):")
    for source, label, _, _, _ in rows:
        print(f"  [{source}] {label}")

    if DRY_RUN:
        return 0

    README.write_text(updated)
    (BODY.parent / "candidates").write_text(f"{len(rows)}\n")
    table = ["| Source | Project | Stars / likes | License | Last update |", "| --- | --- | --- | --- | --- |"]
    table += [f"| {source} | {label} | {stars} | {license_id} | {updated_at} |"
              for source, label, stars, license_id, updated_at in rows]
    BODY.write_text(
        "Found by the daily scan. Descriptions come from each project's own page,\n"
        "so edit them before merging.\n\n"
        + "\n".join(table)
        + "\n\nRemove any entry you do not want before merging.\n"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
