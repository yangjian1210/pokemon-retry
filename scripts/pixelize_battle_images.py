import os
from PIL import Image

# Input/output paths
INPUT_DIR = "bili_pokedex_api/images"
OUTPUT_DIR = "bili_pokedex_api/images_pixel"

# Output settings
CANVAS_SIZE = 256  # square output size
PIXELATE_SCALE = 0.35  # smaller => chunkier pixels


def ensure_dir(path):
    if not os.path.exists(path):
        os.makedirs(path)


def pixelate_image(img, target_size, pixelate_scale):
    # Fit within target canvas while keeping aspect ratio.
    img = img.convert("RGBA")
    w, h = img.size
    scale = min(target_size / w, target_size / h)
    new_w, new_h = max(1, int(w * scale)), max(1, int(h * scale))
    img = img.resize((new_w, new_h), Image.LANCZOS)

    # Pixelate by downscaling and upscaling with nearest-neighbor.
    pw = max(1, int(new_w * pixelate_scale))
    ph = max(1, int(new_h * pixelate_scale))
    img = img.resize((pw, ph), Image.NEAREST)
    img = img.resize((new_w, new_h), Image.NEAREST)

    # Center on transparent canvas.
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    x = (target_size - new_w) // 2
    y = (target_size - new_h) // 2
    canvas.paste(img, (x, y), img)
    return canvas


def main():
    ensure_dir(OUTPUT_DIR)
    count = 0
    for name in os.listdir(INPUT_DIR):
        if not name.lower().endswith(".png"):
            continue
        src = os.path.join(INPUT_DIR, name)
        dst = os.path.join(OUTPUT_DIR, name)
        with Image.open(src) as img:
            out = pixelate_image(img, CANVAS_SIZE, PIXELATE_SCALE)
            out.save(dst, format="PNG", optimize=True)
        count += 1
    print(f"pixelized: {count} images -> {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
