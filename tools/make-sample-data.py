#!/usr/bin/env python3
"""Copies the sample sheet tabs in sheet/*.csv into js/sample-data.js.

The website shows this sample content when config.js has no Google Sheet links yet
(and as a last resort if the sheet can't be reached). Run after editing a file in sheet/:
    python3 tools/make-sample-data.py
"""
import json, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
names = {"beers": "beers.csv", "hours": "hours.csv", "info": "info.csv", "places": "places.csv",
         "gear": "gear.csv", "about": "about.csv", "events": "events.csv",
         "foodtrucks": "food-trucks.csv", "photos": "photos.csv", "sections": "sections.csv"}
data = {k: (root / "sheet" / f).read_text(encoding="utf-8") for k, f in names.items()}
out = "/* Made by tools/make-sample-data.py from sheet/*.csv. Don't edit by hand. */\nwindow.KISH_SAMPLE = " + json.dumps(data, indent=1, ensure_ascii=False) + ";\n"
(root / "js" / "sample-data.js").write_text(out, encoding="utf-8")
print("Wrote js/sample-data.js from", len(data), "tabs")
