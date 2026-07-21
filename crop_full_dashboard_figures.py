import json
from pathlib import Path

from PIL import Image

FIG_DIR = Path("/Users/dharmarajrathod/Documents/Pijam Intractive tool/full_dashboard_report_figures")
RAW_DIR = FIG_DIR / "raw_frames"


def main():
    manifest = json.loads((FIG_DIR / "frame-manifest.json").read_text())
    cropped = []
    for item in manifest:
        if not item.get("ok"):
            cropped.append(item)
            continue
        raw = RAW_DIR / item["rawName"]
        out = FIG_DIR / item["filename"]
        img = Image.open(raw)
        box = item["box"]
        x = int(box["x"])
        y = int(box["y"])
        w = int(box["width"])
        h = int(box["height"])
        cropped_img = img.crop((x, y, min(img.width, x + w), min(img.height, y + h)))
        cropped_img.save(out)
        item["path"] = str(out)
        cropped.append(item)
    (FIG_DIR / "capture-manifest.json").write_text(json.dumps(cropped, indent=2))
    print(f"Cropped {sum(1 for item in cropped if item.get('path'))} figures")


if __name__ == "__main__":
    main()
