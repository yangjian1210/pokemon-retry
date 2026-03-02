import json
import os


def main():
    base_dir = os.path.join(os.path.dirname(__file__), "..", "battle_demo", "assets")
    data_dir = os.path.join(base_dir, "data")
    output_path = os.path.join(base_dir, "pokedex.json")

    if not os.path.isdir(data_dir):
        raise SystemExit(f"Data directory not found: {data_dir}")

    names = []
    for filename in os.listdir(data_dir):
        if not filename.endswith(".json"):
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
