import os
import time
import random
import requests

API_URL = "https://wiki.biligame.com/seer/api.php"
BASE_DIR = "./bili_pokedex_api"
OUT_DIR = os.path.join(BASE_DIR, "images_retry")

TARGETS = [
    "卡布达超级形态",
    "雷伊",
    "提坦",
    "无极圣武",
    "永恒圣拳",
    "肯扎特",
    "命运玛酷索",
    "玛酷索",
    "万世北溟·玄武",
    "卡布达",
    "鲨鱼辣椒",
    "鲨鱼辣椒超级形态",
    "圣霆雷伊",
    "圣战盖亚",
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Referer": "https://wiki.biligame.com/seer/",
    "Connection": "keep-alive",
}

NEGATIVE = ("头像", "icon", "图标", "按钮", "属性", "刻印", "技能", "道具", "性", "系")
POSITIVE = ("战斗", "立绘", "形象", "精灵", "正面", "背面", "前", "后")


def ensure_dir(path):
    if not os.path.isdir(path):
        os.makedirs(path)


def request_json(session, params):
    resp = session.get(API_URL, params=params, timeout=15)
    if resp.status_code != 200:
        return None
    try:
        return resp.json()
    except Exception:
        return None


def rank_images(image_titles):
    candidates = []
    for t in image_titles:
        if any(n in t for n in NEGATIVE):
            continue
        candidates.append(t)

    if not candidates:
        return []

    def score(t):
        s = 0
        if any(p in t for p in POSITIVE):
            s += 5
        if t.lower().endswith(".png"):
            s += 2
        return s

    return sorted(candidates, key=score, reverse=True)


def find_image_url(session, title):
    params = {
        "action": "query",
        "format": "json",
        "titles": title,
        "prop": "images",
        "imlimit": "500",
    }
    data = request_json(session, params)
    if not data:
        return None

    pages = data.get("query", {}).get("pages", {})
    image_titles = []
    for page in pages.values():
        for img in page.get("images", []):
            t = img.get("title", "")
            if t.startswith("文件:") or t.startswith("File:"):
                image_titles.append(t)

    ranked = rank_images(image_titles)
    for img_title in ranked[:5]:
        params = {
            "action": "query",
            "format": "json",
            "titles": img_title,
            "prop": "imageinfo",
            "iiprop": "url",
        }
        time.sleep(0.5)
        data = request_json(session, params)
        if not data:
            continue
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            info = page.get("imageinfo", [])
            if info:
                return info[0].get("url")
    return None


def download_image(session, title, url):
    safe_name = title.replace("/", "_").replace("\\", "_")
    ext = ".jpg" if ".jpg" in url.lower() else ".png"
    path = os.path.join(OUT_DIR, f"{safe_name}{ext}")
    if os.path.exists(path):
        return True
    resp = session.get(url, headers=HEADERS, timeout=15)
    if resp.status_code != 200:
        return False
    with open(path, "wb") as f:
        f.write(resp.content)
    return True


def main():
    ensure_dir(OUT_DIR)
    session = requests.Session()
    session.headers.update(HEADERS)

    for i, title in enumerate(TARGETS, 1):
        print(f"[{i}/{len(TARGETS)}] {title} ...", end="", flush=True)
        url = find_image_url(session, title)
        if url and download_image(session, title, url):
            print(" ✅")
        else:
            print(" ⚠️ 无图")
        time.sleep(2 + random.random() * 2)


if __name__ == "__main__":
    main()
