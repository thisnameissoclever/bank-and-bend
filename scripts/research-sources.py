"""Print the corpus's distinct source URLs for a topic; run with --help."""
import argparse
import json
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("topic", choices=["stocking", "prospects", "availability", "all"])
p.add_argument("--state", choices=["WA", "OR"])
p.add_argument("--spot", help="exact access ID")
args = p.parse_args()
urls = {}
spots = json.loads((Path(__file__).resolve().parents[1] / "data/spots.json").read_text(encoding="utf-8"))
for spot in spots:
    if args.state and spot["state"] != args.state or args.spot and spot["id"] != args.spot:
        continue
    stocking = spot.get("stocking") or {}
    availability = spot.get("availability") or {}
    access_audit = spot.get("accessAudit") or {}
    scheduled_closures = spot.get("scheduledClosures") or []
    recurring_closures = spot.get("recurringClosures") or []
    closure_schedules = availability.get("closureSchedules") or []
    if args.topic == "stocking":
        records = [stocking, *stocking.get("events", [])]
    elif args.topic == "availability":
        records = [access_audit, *scheduled_closures, *recurring_closures, *closure_schedules]
    else:
        records = [spot.get(k) or {} for k in ("seasonality", "seasonalOverride")] + [stocking]
    water_quality = spot.get("waterQuality") or {}
    if args.topic == "prospects" and water_quality.get("mealAdvice") == "catch-and-release":
        records.append(water_quality)
    ids = {key for record in records for key in record.get("sourceIds", [])}
    for source in spot["sources"]:
        if args.topic == "all" or source["id"] in ids:
            urls.setdefault(source["url"], source["title"])
    if args.topic in ("availability", "all"):
        for raw_url in availability.get("sourceUrls", []):
            if raw_url:
                urls.setdefault(raw_url, "Availability source")
        for schedule in closure_schedules:
            for raw_url in schedule.get("sourceUrls", []):
                if raw_url:
                    urls.setdefault(raw_url, "Recurring closure source")
for url, title in sorted(urls.items()):
    print(f"{title}\t{url}")
