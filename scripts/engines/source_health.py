"""Publish observable source outcomes. Counts are per symbol, never per retry."""
from collections import Counter, defaultdict


STATES = ("ok", "late", "incomplete", "failed", "pending", "conflict")


def score(counts):
    n = sum(counts[k] for k in STATES if k != "pending")
    return round(100 * counts["ok"] / n) if n else None


def build_health(rows, recovery, history):
    probes = defaultdict(dict)
    for (source, key), outcome in recovery.probes.items():
        probes[source][key] = outcome
    # Disclosure and macro metrics describe usable delivered records, not HTTP uptime.
    for r in rows:
        key = r["key"]
        if key.endswith("/shares"):
            label = r["source"] + " · 份额"
        elif key.endswith("/nav"):
            label = r["source"] + " · 净值"
        elif key.startswith("wealth/"):
            label = r["source"] + " · 宏观与财报"
        elif key.startswith("macro/"):
            label = r["source"] + " · 指标"
        elif key in ("bonds", "southbound", "cot", "institutions"):
            label = r["name"]
        else:
            continue
        probes[label][key.split("/")[0] if key[0].isdigit() else r["name"]] = {
            "single":"ok", "verified":"ok", "cached":"late", "closed":"pending",
            "pending":"pending", "error":"failed"
        }[r["state"]]
    results = []
    for name, items in probes.items():
        tally = Counter(items.values())
        counts = {k:tally[k] for k in STATES}
        old = [r["scores"][name] for r in history[:6] if r.get("scores",{}).get(name) is not None]
        current = score(counts)
        samples = ([current] if current is not None else []) + old
        results.append(dict(name=name, counts=counts, score=current, samples=len(samples),
                            mean=round(sum(samples)/len(samples)) if samples else None,
                            issues={k:v for k,v in items.items() if v not in ("ok","pending")}))
    return sorted(results, key=lambda r: (r["score"] is None, r["score"] or 0, r["name"]))


def validate_health(doc):
    if "health" not in doc:
        return
    seen = {}
    for r in doc["health"]:
        counts = r["counts"]
        if (not r["name"] or r["name"] in seen or set(counts) != set(STATES)
                or not all(type(v) is int and v >= 0 for v in counts.values())
                or not sum(counts.values()) or r["score"] != score(counts)
                or Counter(r["issues"].values()) != Counter({k:v for k,v in counts.items()
                                                             if k not in ("ok","pending")})):
            raise ValueError("Invalid source health")
        recent = [h["scores"][r["name"]] for h in doc["history"][:7]
                  if h.get("scores", {}).get(r["name"]) is not None]
        if (r["samples"] != len(recent)
                or r["mean"] != (round(sum(recent)/len(recent)) if recent else None)):
            raise ValueError("Source health average mismatch")
        seen[r["name"]] = r["score"]
    if not doc["history"] or doc["history"][0].get("scores") != seen:
        raise ValueError("Source health history mismatch")
