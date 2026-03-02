import requests
import random
import os
import time
import json
import glob
from concurrent.futures import ThreadPoolExecutor, as_completed

# ================= 🛡️ 本地补全模式配置 🛡️ =================
# 必须和你之前保存数据的文件夹名字一致！
BASE_DIR = "./bili_pokedex_api"
DATA_DIR = f"{BASE_DIR}/data"
IMG_DIR = f"{BASE_DIR}/images"

# ⚡️ CDN下载并发数 (只影响有链接的图片下载，不影响API安全)
MAX_WORKERS = 32       
# ====================================================

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0"
]

def setup_dirs():
    if not os.path.exists(IMG_DIR):
        os.makedirs(IMG_DIR)

def get_headers():
    return {
        "User-Agent": random.choice(USER_AGENTS),
        "Referer": "https://wiki.biligame.com/seer/%E7%B2%BE%E7%81%B5%E5%9B%BE%E9%89%B4",
        "Connection": "keep-alive",
    }

def image_exists(safe_name):
    # 检查 png 或 jpg 是否存在
    for ext in [".png", ".jpg", ".jpeg", ".gif"]:
        if os.path.exists(os.path.join(IMG_DIR, f"{safe_name}{ext}")):
            return True
    return False

# --- 核心网络请求函数 ---
def request_api_safe(session, params, retries=3):
    """负责和 API 沟通，带有指数退避逻辑"""
    for attempt in range(retries):
        try:
            resp = session.get("https://wiki.biligame.com/seer/api.php", params=params, timeout=15)
            if resp.status_code == 200:
                return resp.json()
            elif resp.status_code == 429:
                time.sleep(5 * (attempt + 1))
            elif resp.status_code == 403:
                print(f"\n🛑 403 Forbidden! 请切换 IP。")
                time.sleep(10)
                raise Exception("IP banned")
            else:
                time.sleep(2)
        except Exception:
            time.sleep(2)
    raise Exception("API failure")

# --- 🔍 深度搜索补漏逻辑 ---
def find_deep_image_url(session, title):
    # 1. 查该页面的所有图片
    params = {
        "action": "query", "format": "json", "titles": title,
        "prop": "images", "imlimit": "100"
    }
    try:
        data = request_api_safe(session, params)
        pages = data.get("query", {}).get("pages", {})
        image_titles = []
        for page in pages.values():
            if "images" in page:
                for img in page["images"]:
                    t = img.get("title", "")
                    if t.startswith("文件:") or t.startswith("File:"):
                        image_titles.append(t)
    except:
        return None

    if not image_titles: return None

    # 2. 筛选 (排除杂项)
    negative = ("头像", "icon", "图标", "按钮", "属性", "刻印", "技能", "道具", "性", "系")
    positive = ("战斗", "立绘", "形象", "精灵", "正面")

    candidates = []
    for t in image_titles:
        if not any(n in t for n in negative):
            candidates.append(t)
            
    # 3. 排序：优先选 PNG，优先选带“战斗/立绘”字的
    def score(t):
        s = 0
        if any(p in t for p in positive): s += 5
        if t.lower().endswith(".png"): s += 2
        return s
    
    candidates.sort(key=score, reverse=True)
    
    # 4. 只要第一名，去拿 URL
    if candidates:
        best_img_title = candidates[0]
        p_info = {
            "action": "query", "format": "json", "titles": best_img_title,
            "prop": "imageinfo", "iiprop": "url"
        }
        try:
            d_info = request_api_safe(session, p_info)
            pgs = d_info.get("query", {}).get("pages", {})
            for p in pgs.values():
                return p.get("imageinfo", [{}])[0].get("url")
        except:
            pass
    return None

# --- 下载工头 ---
def download_worker(task):
    title, url = task
    safe_name = title.replace("/", "_").replace("\\", "_")
    ext = ".jpg" if ".jpg" in url.lower() else ".png"
    save_path = os.path.join(IMG_DIR, f"{safe_name}{ext}")

    try:
        resp = requests.get(url, headers=get_headers(), timeout=15)
        if resp.status_code == 200:
            with open(save_path, "wb") as f:
                f.write(resp.content)
            return f"✅ {title}"
        else:
            return f"❌ {title} HTTP{resp.status_code}"
    except Exception:
        return f"❌ {title} 连接失败"

# --- 主逻辑：本地补全模式 ---
def run_local_completion_mode():
    setup_dirs()
    
    # 1. 扫描本地 JSON 文件
    print(f"📂 正在扫描 {DATA_DIR} ...")
    json_files = glob.glob(os.path.join(DATA_DIR, "*.json"))
    
    if not json_files:
        print(f"❌ 未找到 JSON 文件！请确认路径是否正确: {DATA_DIR}")
        return

    tasks_fast = []    # 有链接，直接下
    tasks_slow = []    # 无链接，需要深搜

    print(f"📊 扫描到 {len(json_files)} 个数据文件，正在分类...")

    for jf in json_files:
        try:
            with open(jf, 'r', encoding='utf-8') as f:
                data = json.load(f)
        except:
            continue

        title = data.get("title", "Unknown")
        safe_name = title.replace("/", "_").replace("\\", "_")

        # 检查图片是否已存在
        if image_exists(safe_name):
            continue # 已有图，跳过

        # 检查 JSON 里有没有自带链接
        if "original" in data and "source" in data["original"]:
            tasks_fast.append((title, data["original"]["source"]))
        else:
            tasks_slow.append(title)

    print(f"\n📋 任务统计：")
    print(f"   ✅ 已完成: {len(json_files) - len(tasks_fast) - len(tasks_slow)}")
    print(f"   🚀 极速下载 (有链接): {len(tasks_fast)}")
    print(f"   🔍 深搜补漏 (无链接): {len(tasks_slow)}")
    
    # 2. 执行极速下载 (并发)
    if tasks_fast:
        print(f"\n🚀 [第一阶段] 启动极速下载 ({len(tasks_fast)}个)...")
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = [executor.submit(download_worker, t) for t in tasks_fast]
            count = 0
            for future in as_completed(futures):
                res = future.result()
                if "✅" in res:
                    print(res, end=" ", flush=True)
                    count += 1
        print("\n✨ 第一阶段完成。")

    # 3. 执行深搜补漏 (串行/慢速)
    if tasks_slow:
        print(f"\n🔧 [第二阶段] 启动深搜补漏 ({len(tasks_slow)}个)...")
        print("⚠️  为了防止封号，这里会故意变慢，请耐心等待。")
        
        session = requests.Session()
        session.headers.update(get_headers())
        
        for i, title in enumerate(tasks_slow):
            print(f"[{i+1}/{len(tasks_slow)}] 🔍 搜: {title} ...", end="", flush=True)
            
            # 去 API 找 URL
            url = find_deep_image_url(session, title)
            
            if url:
                # 找到了，立刻下载
                res = download_worker((title, url))
                print(f" {res}")
            else:
                print(" ⚠️ 无图")
            
            # 🛡️ 关键：深搜必须休息 2-3 秒
            time.sleep(random.uniform(2.0, 3.0))

    print("\n🎉 所有任务处理完毕！请检查 images 文件夹。")

if __name__ == "__main__":
    run_local_completion_mode()
