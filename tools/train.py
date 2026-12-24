"""Trains the recall model and writes everything the page needs.

Run from the repository root with Python 3.11 or later and scikit-learn. It downloads about 110 MB from openFDA.

    pip install scikit-learn numpy
    python3 tools/train.py

Recalls that began from 2012 to 2023 train the model, 2024 tunes its percentages, and 2025 onward tests it.
"""
import datetime
import io
import json
import re
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

KINDS = ["drug", "food", "device"]
# Chosen before looking at the results, as the search a careful person might set up.
KEYWORDS = re.compile(r"death|injur|fatal|salmonella|listeria|e\. ?coli|botul|undeclared|contamina|steril", re.I)


def get(url):
    with urllib.request.urlopen(url, timeout=600) as r:
        return r.read()


def records(kind, folder):
    """Reads a kind of recall from a local folder if one is given, or from openFDA."""
    if folder:
        files = [(Path(folder) / f"{kind}0.zip").read_bytes()]
    else:
        parts = json.loads(get("https://api.fda.gov/download.json"))["results"][kind]["enforcement"]["partitions"]
        files = [get(p["file"]) for p in parts]
    for f in files:
        z = zipfile.ZipFile(io.BytesIO(f))
        yield from json.loads(z.read(z.namelist()[0]))["results"]


def words(s):
    return re.findall(r"[a-z][a-z\-]{2,}", s.lower())


def clues(e):
    """Must stay the same as clues() in src/model.ts."""
    w, p, k = words(e["why"][:1500]), words(e["what"][:400]), e["kind"]
    return {f"k:{k}"} | {f"r:{x}" for x in w} | {f"r:{a} {b}" for a, b in zip(w, w[1:])} | {f"p:{x}" for x in p} | {f"{k[0]}:{x}" for x in w}


def date(s):
    return datetime.date(int(s[:4]), int(s[4:6]), int(s[6:]))


def short(s, n):
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "..."


def main(folder=None):
    events, waiting = {}, []
    for kind in KINDS:
        for r in records(kind, folder):
            e = {"kind": kind, "why": r["reason_for_recall"].strip(), "what": r["product_description"].strip(), "firm": r["recalling_firm"], "start": r["recall_initiation_date"], "done": r.get("center_classification_date"), "cls": r["classification"], "n": 0}
            if e["cls"] == "Not Yet Classified":
                waiting.append(e)
            elif e["cls"] in ("Class I", "Class II", "Class III"):
                # One problem often covers many products. Count it once, at its most serious class.
                key = (kind, r["event_id"], e["why"][:160])
                e = events.setdefault(key, e)
                e["n"] += 1
                e["cls"] = min(e["cls"], r["classification"], key=len)
    every = list(events.values())
    train = [e for e in every if "2012" <= e["start"][:4] <= "2023"]
    tune = [e for e in every if e["start"][:4] == "2024"]
    test = [e for e in every if e["start"][:4] >= "2025"]
    danger = lambda es: np.array([e["cls"] == "Class I" for e in es])

    v = CountVectorizer(analyzer=clues, min_df=12, binary=True, max_features=9000)
    m = LogisticRegression(C=0.1, max_iter=800, solver="liblinear").fit(v.fit_transform(train), danger(train))
    weights = {n: int(w) for n, w in zip(v.get_feature_names_out(), np.round(m.coef_[0] * 1000)) if abs(w) >= 8}
    bias = round(m.intercept_[0] * 1000)
    total = lambda e: (bias + sum(weights.get(c, 0) for c in clues(e))) / 1000
    cal = LogisticRegression(C=1e6).fit(np.array([[total(e)] for e in tune]), danger(tune))
    a, b = float(cal.coef_[0][0]), float(cal.intercept_[0])
    chance = lambda e: float(1 / (1 + np.exp(-(a * total(e) + b))))

    p, y = np.array([chance(e) for e in test]), danger(test)
    order = np.argsort(-p)
    flagged = np.array([bool(KEYWORDS.search(e["why"])) for e in test])
    n = int(flagged.sum())
    bins = []
    for lo, hi in [(0, 0.1), (0.1, 0.25), (0.25, 0.5), (0.5, 0.75), (0.75, 1.01)]:
        i = (p >= lo) & (p < hi)
        bins.append([int(i.sum()), round(float(p[i].mean()), 3), round(float(y[i].mean()), 3)])
    lag = [(date(e["done"]) - date(e["start"])).days for e in test if e["cls"] == "Class I" and e["done"]]
    row = lambda e, q: [KINDS.index(e["kind"]), e["start"], short(e["firm"], 60), short(e["what"], 110), short(e["why"], 190), round(q * 1000)]
    facts = {
        "train": len(train),
        "tune": len(tune),
        "test": len(test),
        "danger": int(y.sum()),
        "auc": round(float(roc_auc_score(y, p)), 3),
        "kinds": [round(float(roc_auc_score(y[i], p[i])), 2) for k in KINDS for i in [np.array([e["kind"] == k for e in test])]],
        "lag": int(np.median(lag)),
        "late": round(float(np.mean(np.array(lag) > 30)), 2),
        "keywords": {"read": n, "caught": int(y[flagged].sum()), "model": int(y[order[:n]].sum())},
        "bins": bins,
        "waiting": [[*row(e, chance(e))[:4], short(e["why"], 300), round(chance(e) * 1000)] for e in waiting],
        "asof": "2026-12-16",
    }
    print(json.dumps({k: x for k, x in facts.items() if k != "waiting"}))
    small = {"separators": (",", ":")}
    Path("public/recalls.json").write_text(json.dumps([[*row(e, q), len(e["cls"]) - 6, e["n"]] for e, q in zip(test, p)], ensure_ascii=False, **small))
    Path("public/model.json").write_text(json.dumps({"bias": bias, "a": round(a, 5), "b": round(b, 5), "words": weights}, **small))
    Path("src/facts.json").write_text(json.dumps(facts, indent=2) + "\n")
    # Full-length texts with their answers, so the browser version can be checked against this one.
    fixtures = [{"kind": KINDS.index(e["kind"]), "why": e["why"], "what": e["what"], "p": round(chance(e), 4)} for e in test[::260]]
    Path("tests/fixtures.json").write_text(json.dumps(fixtures, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:2])
