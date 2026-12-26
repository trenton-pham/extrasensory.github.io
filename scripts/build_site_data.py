"""Generate assets/data/*.json for the site from the hourly dataset and the saved charts.

Usage: python scripts/build_site_data.py path/to/ExtraSensory_hourly.csv path/to/minute_files
Needs pandas and scikit-learn. Stops if any output disagrees with the README.
"""
import base64
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupShuffleSplit

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
OUT = ASSETS / "data"
TARGET = "label:SITTING"
WATCH_MEAN = "watch_acceleration:magnitude_stats:mean"
WATCH_STD = "watch_acceleration:magnitude_stats:std"
PHONE_STD = "raw_acc:magnitude_stats:std"
MOTION_EDGES = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.4]  # in g


def decode(value):
    if isinstance(value, dict) and "bdata" in value:
        array = np.frombuffer(base64.b64decode(value["bdata"]), value["dtype"])
        if "shape" in value:
            array = array.reshape([int(n) for n in str(value["shape"]).split(",")])
        return array.tolist()
    return value


def read_figure(name):
    html = (ASSETS / f"{name}.html").read_text()
    start = html.index("[", html.index("Plotly.newPlot("))
    traces, length = json.JSONDecoder().raw_decode(html[start:])
    layout, _ = json.JSONDecoder().raw_decode(html[start + length:].lstrip(" ,\n"))
    return traces, layout


def histogram(values, max_bins):
    """Bin like Plotly: the smallest 1/2/5 step giving at most max_bins."""
    values = np.array([v for v in values if v is not None and not math.isnan(v)])
    rough = np.ptp(values) / max_bins
    power = 10 ** math.floor(math.log10(rough))
    for step in (m * power for m in (1, 2, 5, 10, 20) if m * power >= rough * (1 - 1e-9)):
        start = math.floor(values.min() / step) * step
        if np.isclose(values / step, np.round(values / step)).mean() > 0.3:
            start -= step / 2  # Plotly centers bins on values that pile up on the edges
        if (values.max() - start) / step <= max_bins:
            break
    index = np.floor((values - start) / step + 1e-9).astype(int)
    return {"start": round(start, 10), "step": round(step, 10), "counts": np.bincount(index).tolist()}


def build_charts():
    charts = {}
    for path in sorted(ASSETS.glob("*.html")):
        traces, layout = read_figure(path.stem)
        chart = {
            "title": layout["title"]["text"],
            "x": layout["xaxis"]["title"]["text"],
            "y": layout["yaxis"]["title"]["text"],
        }
        kind = traces[0]["type"]
        if kind == "histogram":
            chart |= {"kind": "histogram", **histogram(decode(traces[0]["x"]), traces[0]["nbinsx"])}
            if layout.get("shapes"):
                chart["observed"] = layout["shapes"][0]["x0"]
        elif kind == "heatmap":
            chart |= {"kind": "heatmap", "rates": decode(traces[0]["x"]), "z": decode(traces[0]["z"]),
                      "marker": [traces[1]["x"][0], traces[1]["y"][0]]}
        elif kind == "scattergl":
            chart["kind"] = "scatter"  # points come from hours.json
        else:
            chart |= {"kind": "line" if kind == "scatter" else "bar",
                      "stacked": layout.get("barmode") in ("relative", "stack"),
                      "labels": decode(traces[0]["x"]),
                      "series": [{"name": t.get("name") or "", "values": decode(t["y"])} for t in traces]}
        charts[path.stem] = chart
    return charts


def load_hours(csv_path):
    columns = ["uuid", "hour", "recorded_windows", TARGET, WATCH_MEAN, WATCH_STD, PHONE_STD]
    df = pd.read_csv(csv_path, usecols=columns)
    pacific = pd.to_datetime(df["hour"], utc=True).dt.tz_convert("America/Los_Angeles")
    df["hod"] = pacific.dt.hour
    df["weekday"] = pacific.dt.day_of_week < 5
    df["watch_missing"] = df[WATCH_MEAN].isna()

    labeled = df.dropna(subset=[TARGET])
    split = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train, test = next(split.split(labeled, groups=labeled["uuid"]))
    test_rows = labeled.index[test]

    trace = read_figure("actual-vs-predicted")[0][0]
    actual, predicted = (np.array(decode(trace[axis])) / 100 for axis in "xy")
    assert np.allclose(actual, df.loc[test_rows, TARGET]), "test rows do not match the saved chart"

    df["predicted"] = pd.Series(predicted, index=test_rows)
    df["split"] = 0
    df.loc[labeled.index[train], "split"] = 1
    df.loc[test_rows, "split"] = 2
    return df


def check(df):
    error = 100 * (df[TARGET] - df["predicted"])
    rmse = lambda e: round(float(np.sqrt((e ** 2).mean())), 2)
    test = df["split"] == 2
    missing = df["watch_missing"]
    facts = {
        "hours": (len(df), 7376),
        "participants": (df["uuid"].nunique(), 60),
        "unlabeled hours": (int(df[TARGET].isna().sum()), 799),
        "watch missing %": (round(100 * missing.mean(), 1), 31.1),
        "never sat %": (round(100 * df[TARGET].dropna().eq(0).mean()), 38),
        "always sat %": (round(100 * df[TARGET].dropna().eq(1).mean()), 22),
        "test hours": (int(test.sum()), 1399),
        "test participants": (df.loc[test, "uuid"].nunique(), 12),
        "watch-missing test hours": (int((test & missing).sum()), 372),
        "test RMSE": (rmse(error[test]), 30.88),
        "RMSE watch missing": (round(rmse(error[test & missing]), 1), 35.8),
        "RMSE watch present": (round(rmse(error[test & ~missing]), 1), 28.9),
    }
    for name, (got, expected) in facts.items():
        print(f"{'ok ' if got == expected else 'BAD'} {name}: {got}")
    assert all(got == expected for got, expected in facts.values())


def motion_curve(minutes):
    """Sitting rate per level of phone motion, as the points the page interpolates between."""
    bins = pd.cut(minutes[PHONE_STD], [0, *MOTION_EDGES, np.inf])
    points = minutes.groupby(bins, observed=True).agg(level=(PHONE_STD, "median"), sitting=(TARGET, "mean"))
    return points["level"], points["sitting"]


def build_motion(folder):
    carried = ["label:PHONE_IN_HAND", "label:PHONE_IN_POCKET"]
    files = sorted(Path(folder).glob("*.csv.gz"))
    assert len(files) == 60, f"expected 60 participants, found {len(files)}"
    minutes = pd.concat([pd.read_csv(f, usecols=[TARGET, PHONE_STD, *carried]).assign(uuid=f.name) for f in files])
    minutes = minutes[minutes[carried].eq(1).any(axis=1)].dropna(subset=[TARGET, PHONE_STD])

    scores = []
    splits = GroupShuffleSplit(n_splits=5, test_size=0.2, random_state=42)
    for train, test in splits.split(minutes, groups=minutes["uuid"]):
        level, sitting = motion_curve(minutes.iloc[train])
        held_out = minutes.iloc[test]
        guess = np.interp(np.log(held_out[PHONE_STD].clip(lower=1e-6)), np.log(level), sitting)
        scores.append(roc_auc_score(held_out[TARGET], guess))
    print(f"phone motion: {len(minutes)} minutes, {minutes['uuid'].nunique()} participants, "
          f"held-out AUC {np.mean(scores):.3f}")
    assert np.mean(scores) > 0.65

    level, sitting = motion_curve(minutes)
    return {"level": level.round(5).tolist(), "sitting": sitting.round(3).tolist()}


def write(name, data):
    path = OUT / name
    path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False))
    print(f"{path.relative_to(ROOT)}: {path.stat().st_size / 1024:.0f} KB")


def percent(series):
    return [None if pd.isna(v) else round(100 * v, 1) for v in series]


def main(csv_path, minute_folder):
    OUT.mkdir(parents=True, exist_ok=True)
    df = load_hours(csv_path)
    check(df)

    # Shuffled so rows from one participant cannot be regrouped by position
    hours = df.sample(frac=1, random_state=42)
    write("hours.json", {
        "hour": hours["hod"].tolist(),
        "weekday": hours["weekday"].astype(int).tolist(),
        "sitting": percent(hours[TARGET]),
        "watchMissing": hours["watch_missing"].astype(int).tolist(),
        "split": hours["split"].tolist(),
        "predicted": percent(hours["predicted"]),
    })

    playable = df[(df["split"] == 2) & df[WATCH_STD].notna() & df[PHONE_STD].notna()]
    rounds = playable.sample(60, random_state=42)
    write("game.json", [
        {"hour": int(r.hod), "weekday": bool(r.weekday),
         "wrist": round(100 * float((df[WATCH_STD] < wrist).sum() / df[WATCH_STD].count())),
         "phone": round(100 * float((df[PHONE_STD] < phone).sum() / df[PHONE_STD].count())),
         "sitting": round(100 * share, 1), "predicted": round(100 * r.predicted, 1)}
        for r, wrist, phone, share in zip(
            rounds.itertuples(), rounds[WATCH_STD], rounds[PHONE_STD], rounds[TARGET])
    ])
    write("charts.json", build_charts())
    write("motion.json", build_motion(minute_folder))


if __name__ == "__main__":
    main(*sys.argv[1:3])
