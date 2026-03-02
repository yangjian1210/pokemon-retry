import json
import os


def main():
    base_dir = os.path.join(os.path.dirname(__file__), "battle_demo", "assets")
    image_dir = os.path.join(base_dir, "images")
    output_path = os.path.join(base_dir, "image_index.json")

    if not os.path.isdir(image_dir):
        raise SystemExit(f"Images directory not found: {image_dir}")

    names = []
    for filename in os.listdir(image_dir):
        lower = filename.lower()
        if not (lower.endswith(".png") or lower.endswith(".jpg") or lower.endswith(".jpeg")):
            continue
        name = os.path.splitext(filename)[0]
        if name:
            names.append(name)

    names.sort()

    with open(output_path, "w", encoding="utf-8") as handle:
        json.dump(names, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    print(f"Saved {len(names)} entries to {output_path}")


if __name__ == "__main__":
    main()
