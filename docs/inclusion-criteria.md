# Inclusion criteria

Two things decide whether a project joins the list: a set of hard gates it must
pass, and five scores that we look at together on a radar chart. The scores do
not replace judgement, they make a decision comparable to the previous one.

## Hard gates

A project is out, regardless of scores, if any of these fail:

- **About Beni.** The description or readme must be about the Mondo Robotics
  Beni robot, not a different robot that happens to be called Beni.
- **Public and usable.** A public repository or page with something to open:
  code, a printable model, a Space, a playable demo.
- **Licensed.** A real licence, or a platform licence that clearly allows
  personal use. No "all rights reserved" resources presented as open.
- **Not exploitation.** No reverse engineering, jailbreaks, cracks, battery
  mods or firmware bypasses. This applies to 3D models as much as to code.
- **Not a duplicate.** If it is already covered by an entry, by a linked
  collection, or by another entry on the list, it does not get in twice.

## Five scores, 1-5

| Dimension | 1 | 3 | 5 |
| --- | --- | --- | --- |
| **Relevance** | Mentions Beni in passing | Built for Beni, limited scope | Only makes sense in a Beni context |
| **Substance** | A screenshot or a stub | Works, thin docs | Code or model plus docs, tests or print settings |
| **Maintenance** | Dead for a year | Occasional fixes | Commits or releases in the last month |
| **Adoption** | Nobody has used it | Some stars or likes | Clearly used by others (100+ stars, sustained likes) |
| **Novelty** | Another copy of an existing entry | Adds a variation | Covers a need nothing else on the list covers |

Adoption is deliberately the weakest signal for a young ecosystem: the official
SDK had single-digit stars for months. A low adoption score can still mean
"include and revisit".

## Where an entry goes

One project, one entry. Pick the section that matches what a reader has to do
with it:

| Section | Use when |
| --- | --- |
| **Projects** | Something you install or run: SDK, firmware, agent stack, training code |
| **Hugging Face** | A Space or model hosted on Hugging Face, linked as the way to try it |
| **Browser games** | Playable in a browser with no hardware |
| **Robot games** | Needs a Beni on the LAN to do anything. A simulation mode alone does not qualify |
| **3D models** | Printable parts, filed under Official / Ears / Protection / Mounts / Accessories / Builds |

When a project is both a game and ships training code, it stays in **Projects**
and the playable version is not duplicated in the games sections.

## Reading the radar

Generate a chart with:

```bash
python tools/radar.py scores.json -o scorecard.png
```

`scores.json`:

```json
[
  {"name": "OhMyBeni", "scores": {"relevance": 5, "substance": 5, "maintenance": 5, "adoption": 2, "novelty": 5}}
]
```

Rule of thumb used so far:

- **Include** when every score is at least 3, or when the total is 20+.
- **Discuss** between 15 and 19: usually strong relevance with weak adoption or
  maintenance, which is exactly what the list is for early in an ecosystem.
- **Skip** below 15, or when any score is 1 on substance.
- **Always skip** anything that fails a hard gate, whatever the total says.

## Recording a decision

When a candidate is rejected, add it to `skip` in
`.github/discover-config.json` with the reason in the pull request that rejects
it, so the daily scan stops proposing it. When it is accepted, the radar numbers
go in the pull request description, which keeps the reasoning next to the diff.
