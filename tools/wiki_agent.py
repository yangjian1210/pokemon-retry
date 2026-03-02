import json
import os
import random
import re
import time
import glob
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests
from bs4 import BeautifulSoup

# ================= 🌐 网络代理配置 🌐 =================
# 如果浏览器可访问但终端不行，尝试开启代理。
USE_PROXY = True
PROXY_PORT = 7890
MY_LAN_IP = "127.0.0.1"
# =====================================================


def get_proxies():
    if not USE_PROXY:
        return None
    return {
        "http": f"http://{MY_LAN_IP}:{PROXY_PORT}",
        "https": f"http://{MY_LAN_IP}:{PROXY_PORT}",
    }


class WikiAgent:
    def __init__(self, base_dir="./bili_pokedex_api", max_workers=32):
        self.base_dir = base_dir
        self.data_dir = os.path.join(self.base_dir, "data")
        self.img_dir = os.path.join(self.base_dir, "images")
        self.max_workers = max_workers

        self.user_agents = [
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0",
        ]
        self.proxies = get_proxies()
        if self.proxies:
            print(f"🌐 已启用代理: {MY_LAN_IP}:{PROXY_PORT}")
        else:
            print("🚫 未启用代理")

    def execute(self, instruction):
        instruction = instruction.strip()
        if not instruction:
            return

        lowered = instruction.lower()
        if "图片" in instruction or "images" in lowered:
            self.download_images()
            return

        if "克制" in instruction or "属性" in instruction or "type" in lowered:
            self.update_type_chart()
            return

        if "技能" in instruction or "skills" in lowered:
            if "all" in lowered or "全部" in instruction:
                self.update_skills_all()
                return

            name = self._extract_name(instruction)
            if not name:
                print("⚠️ 未识别精灵名称，请输入：更新雷伊技能 或 技能 雷伊")
                return
            self.update_skills(name)
            return

        print("⚠️ 未识别指令。可用：图片补全 / 更新<精灵>技能 / skills all / 属性克制")

    def download_images(self):
        self._setup_dirs()
        print(f"📂 正在扫描 {self.data_dir} ...")
        json_files = glob.glob(os.path.join(self.data_dir, "*.json"))

        if not json_files:
            print(f"❌ 未找到 JSON 文件！请确认路径是否正确: {self.data_dir}")
            return

        tasks_fast = []
        tasks_slow = []

        print(f"📊 扫描到 {len(json_files)} 个数据文件，正在分类...")

        for jf in json_files:
            try:
                with open(jf, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except Exception:
                continue

            title = data.get("title", "Unknown")
            safe_name = self._safe_name(title)

            if self._image_exists(safe_name):
                continue

            if "original" in data and "source" in data["original"]:
                tasks_fast.append((title, data["original"]["source"]))
            else:
                tasks_slow.append(title)

        print("\n📋 任务统计：")
        print(f"   ✅ 已完成: {len(json_files) - len(tasks_fast) - len(tasks_slow)}")
        print(f"   🚀 极速下载 (有链接): {len(tasks_fast)}")
        print(f"   🔍 深搜补漏 (无链接): {len(tasks_slow)}")

        if tasks_fast:
            print(f"\n🚀 [第一阶段] 启动极速下载 ({len(tasks_fast)}个)...")
            with ThreadPoolExecutor(max_workers=self.max_workers) as executor:
                futures = [executor.submit(self._download_worker, t) for t in tasks_fast]
                count = 0
                for future in as_completed(futures):
                    res = future.result()
                    if "✅" in res:
                        print(res, end=" ", flush=True)
                        count += 1
            print("\n✨ 第一阶段完成。")

        if tasks_slow:
            print(f"\n🔧 [第二阶段] 启动深搜补漏 ({len(tasks_slow)}个)...")
            print("⚠️  为了防止封号，这里会故意变慢，请耐心等待。")

            session = requests.Session()
            session.headers.update(self._get_headers())

            for i, title in enumerate(tasks_slow):
                print(f"[{i+1}/{len(tasks_slow)}] 🔍 搜: {title} ...", end="", flush=True)

                url = self._find_deep_image_url(session, title)
                if url:
                    res = self._download_worker((title, url))
                    print(f" {res}")
                else:
                    print(" ⚠️ 无图")

                time.sleep(random.uniform(2.0, 3.0))

        print("\n🎉 所有任务处理完毕！请检查 images 文件夹。")

    def update_skills_all(self):
        json_files = glob.glob(os.path.join(self.data_dir, "*.json"))
        if not json_files:
            print(f"❌ 未找到 JSON 文件！请确认路径是否正确: {self.data_dir}")
            return

        for jf in json_files:
            name = os.path.splitext(os.path.basename(jf))[0]
            self.update_skills(name)

    def update_skills(self, name):
        url = f"https://wiki.biligame.com/seer/{name}"
        print(f"🔍 抓取技能：{name}")

        try:
            resp = self._request_with_fallback("GET", url, headers=self._get_headers(), timeout=15)
            if resp.status_code != 200:
                print(f"❌ 页面请求失败: {resp.status_code}")
                return
        except Exception as exc:
            print(f"❌ 请求失败: {exc}")
            return

        skills = self._parse_skills_from_html(resp.text)
        if not skills:
            print(f"⚠️ 未识别到技能表: {name}")
            return

        file_path = os.path.join(self.data_dir, f"{name}.json")
        if not os.path.exists(file_path):
            print(f"⚠️ 本地 JSON 不存在: {file_path}")
            return

        try:
            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as exc:
            print(f"❌ 读取失败: {exc}")
            return

        data["moves"] = skills
        try:
            with open(file_path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
                f.write("\n")
        except Exception as exc:
            print(f"❌ 保存失败: {exc}")
            return

        print(f"✅ 已更新 {name} 技能 ({len(skills)} 条)")

    def update_type_chart(self):
        candidates = [
            "https://wiki.biligame.com/seer/属性相克表",
            "https://wiki.biligame.com/seer/属性克制表",
            "https://wiki.biligame.com/seer/属性相克",
        ]
        html = None
        for url in candidates:
            try:
                resp = self._request_with_fallback("GET", url, headers=self._get_headers(), timeout=15)
                if resp.status_code == 200 and resp.text:
                    html = resp.text
                    print(f"✅ 已加载属性相克表: {url}")
                    break
            except Exception:
                continue

        if not html:
            print("❌ 无法获取属性相克表页面，请检查网址或网络。")
            return

        chart = self._parse_type_chart(html)
        if not chart:
            print("⚠️ 未解析到属性相克表数据。")
            return

        chart = self._expand_dual_types(chart)
        output_path = self._get_type_chart_path()

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(chart, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"✅ 已保存属性相克表: {output_path}")

    def _parse_skills_from_html(self, html):
        soup = BeautifulSoup(html, "html.parser")
        tables = soup.find_all("table")
        best_skills = []
        best_score = 0

        header_keywords = ("技能名称", "技能", "名称", "威力", "PP", "属性", "技能类型", "类别", "类型", "技能简介", "效果")
        banned_headers = ("技能简介", "技能效果", "获得方式", "学习力")

        for table in tables:
            rows = table.find_all("tr")
            if not rows:
                continue

            header_row = None
            header_cells = []
            for row in rows[:3]:
                cells = row.find_all(["th", "td"])
                if not cells:
                    continue
                text = "".join(self._clean_text(c.get_text(strip=True)) for c in cells)
                if any(key in text for key in header_keywords):
                    header_row = row
                    header_cells = cells
                    break

            if not header_row or not header_cells:
                continue

            headers = [self._clean_text(cell.get_text(strip=True)) for cell in header_cells]
            if not headers:
                continue

            header_text = "".join(headers)
            if any(bad in header_text for bad in banned_headers) and "技能名称" not in header_text:
                continue

            score = 0
            if "技能名称" in header_text:
                score += 5
            if any("技能" in h or "名称" in h for h in headers):
                score += 2
            if "威力" in header_text:
                score += 2
            if "PP" in header_text or "次数" in header_text:
                score += 2
            if "属性" in header_text:
                score += 1
            if "技能类型" in header_text or "类别" in header_text or "类型" in header_text:
                score += 1

            if score < 5:
                continue

            header_map = {}
            for idx, title in enumerate(headers):
                if "技能名称" in title or "技能" in title or "名称" in title:
                    header_map["name"] = idx
                elif "威力" in title:
                    header_map["power"] = idx
                elif "PP" in title or "次数" in title:
                    header_map["pp"] = idx
                elif "技能类型" in title or "类别" in title or "类型" in title:
                    header_map["category"] = idx
                elif "属性" in title:
                    header_map["element"] = idx
                elif "先制" in title:
                    header_map["priority"] = idx
                elif "命中" in title:
                    header_map["accuracy"] = idx
                elif "暴击" in title:
                    header_map["crit"] = idx
                elif "技能简介" in title or "效果" in title or "说明" in title or "描述" in title:
                    header_map["desc"] = idx

            if "name" not in header_map:
                continue

            skills = []
            header_index = rows.index(header_row)
            for row in rows[header_index + 1:]:
                cols = [self._clean_text(c.get_text(" ", strip=True)) for c in row.find_all(["td", "th"])]
                if len(cols) < 2:
                    continue

                name_idx = header_map.get("name", 0)
                if name_idx >= len(cols):
                    continue

                name = self._normalize_skill_name(cols[name_idx])
                if not name or name in ("技能", "名称") or len(name) > 20:
                    continue

                power_idx = header_map.get("power")
                pp_idx = header_map.get("pp")
                desc_idx = header_map.get("desc")
                category_idx = header_map.get("category")
                element_idx = header_map.get("element")
                priority_idx = header_map.get("priority")
                accuracy_idx = header_map.get("accuracy")
                crit_idx = header_map.get("crit")

                power = self._extract_number(cols[power_idx]) if power_idx is not None and power_idx < len(cols) else None
                pp = self._extract_number(cols[pp_idx]) if pp_idx is not None and pp_idx < len(cols) else None
                desc = cols[desc_idx] if desc_idx is not None and desc_idx < len(cols) else None
                category = cols[category_idx] if category_idx is not None and category_idx < len(cols) else None
                element = cols[element_idx] if element_idx is not None and element_idx < len(cols) else None
                priority = self._extract_number(cols[priority_idx]) if priority_idx is not None and priority_idx < len(cols) else None
                accuracy = self._extract_percent(cols[accuracy_idx]) if accuracy_idx is not None and accuracy_idx < len(cols) else None
                crit = cols[crit_idx] if crit_idx is not None and crit_idx < len(cols) else None

                entry = {"name": name, "power": power, "pp": pp}
                if desc:
                    entry["desc"] = desc
                if category:
                    entry["category"] = category
                if element:
                    entry["element"] = element
                if priority is not None:
                    entry["priority"] = priority
                if accuracy is not None:
                    entry["accuracy"] = accuracy
                if crit:
                    entry["crit"] = crit

                skills.append(entry)

            if skills and (score > best_score or len(skills) > len(best_skills)):
                best_score = score
                best_skills = skills

        return best_skills

    def _clean_text(self, text):
        return text.replace("\xa0", "").strip()

    def _normalize_skill_name(self, name):
        if not name:
            return name
        parts = name.split()
        if len(parts) >= 2 and parts[0] == parts[1]:
            return parts[0]
        if len(parts) >= 2:
            return parts[0]
        return name

    def _extract_percent(self, text):
        if not text:
            return None
        match = re.search(r"\d+(\.\d+)?", text)
        if match:
            return float(match.group(0))
        return None

    def _parse_type_chart(self, html):
        soup = BeautifulSoup(html, "html.parser")
        tables = soup.find_all("table")

        for table in tables:
            rows = table.find_all("tr")
            if len(rows) < 2:
                continue

            header_cells = rows[0].find_all(["th", "td"])
            headers = [cell.get_text(strip=True) for cell in header_cells]
            if len(headers) < 2:
                continue

            defenders = [h for h in headers[1:] if h]
            chart = {}

            for row in rows[1:]:
                cells = row.find_all(["th", "td"])
                if len(cells) < 2:
                    continue
                attacker = cells[0].get_text(strip=True)
                if not attacker:
                    continue

                chart[attacker] = {}
                for idx, cell in enumerate(cells[1:]):
                    if idx >= len(defenders):
                        break
                    defender = defenders[idx]
                    value = self._extract_multiplier(cell.get_text(strip=True))
                    chart[attacker][defender] = value

            if chart:
                return chart

        return None

    def _extract_number(self, text):
        match = re.search(r"\d+", text)
        if match:
            return int(match.group(0))
        return None

    def _extract_multiplier(self, text):
        cleaned = text.replace("×", "").replace("x", "").strip()
        if cleaned in ("-", "", "—"):
            return 1.0
        if cleaned in ("无效", "免疫"):
            return 0.0
        match = re.search(r"\d+(\.\d+)?", cleaned)
        if match:
            return float(match.group(0))
        return 1.0

    def _expand_dual_types(self, chart):
        types = list(chart.keys())
        if not types:
            return chart

        for attacker in types:
            for i in range(len(types)):
                for j in range(i + 1, len(types)):
                    a = types[i]
                    b = types[j]
                    combined = f"{a}·{b}"
                    if combined not in chart[attacker]:
                        chart[attacker][combined] = chart[attacker].get(a, 1.0) * chart[attacker].get(b, 1.0)
        return chart

    def _get_type_chart_path(self):
        candidate = os.path.join("battle_demo", "assets", "data")
        if os.path.isdir(candidate):
            return os.path.join(candidate, "type_chart.json")
        fallback = os.path.join("assets", "data")
        return os.path.join(fallback, "type_chart.json")

    def _safe_request(self, session, params, retries=3):
        for attempt in range(retries):
            try:
                resp = self._request_with_fallback(
                    "GET",
                    "https://wiki.biligame.com/seer/api.php",
                    session=session,
                    params=params,
                    timeout=15,
                )
                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code == 429:
                    time.sleep(5 * (attempt + 1))
                elif resp.status_code == 403:
                    print("\n🛑 403 Forbidden! 请切换 IP。")
                    time.sleep(10)
                    raise Exception("IP banned")
                else:
                    time.sleep(2)
            except Exception:
                time.sleep(2)
        raise Exception("API failure")

    def _find_deep_image_url(self, session, title):
        params = {
            "action": "query",
            "format": "json",
            "titles": title,
            "prop": "images",
            "imlimit": "100",
        }
        try:
            data = self._safe_request(session, params)
            pages = data.get("query", {}).get("pages", {})
            image_titles = []
            for page in pages.values():
                if "images" in page:
                    for img in page["images"]:
                        t = img.get("title", "")
                        if t.startswith("文件:") or t.startswith("File:"):
                            image_titles.append(t)
        except Exception:
            return None

        if not image_titles:
            return None

        negative = ("头像", "icon", "图标", "按钮", "属性", "刻印", "技能", "道具", "性", "系")
        positive = ("战斗", "立绘", "形象", "精灵", "正面")

        candidates = [t for t in image_titles if not any(n in t for n in negative)]

        def score(t):
            score_value = 0
            if any(p in t for p in positive):
                score_value += 5
            if t.lower().endswith(".png"):
                score_value += 2
            return score_value

        candidates.sort(key=score, reverse=True)

        if candidates:
            best_img_title = candidates[0]
            p_info = {
                "action": "query",
                "format": "json",
                "titles": best_img_title,
                "prop": "imageinfo",
                "iiprop": "url",
            }
            try:
                d_info = self._safe_request(session, p_info)
                pgs = d_info.get("query", {}).get("pages", {})
                for page in pgs.values():
                    return page.get("imageinfo", [{}])[0].get("url")
            except Exception:
                pass
        return None

    def _download_worker(self, task):
        title, url = task
        safe_name = self._safe_name(title)
        ext = ".jpg" if ".jpg" in url.lower() else ".png"
        save_path = os.path.join(self.img_dir, f"{safe_name}{ext}")

        try:
            resp = requests.get(url, headers=self._get_headers(), timeout=15)
            if resp.status_code == 200:
                with open(save_path, "wb") as f:
                    f.write(resp.content)
                return f"✅ {title}"
            return f"❌ {title} HTTP{resp.status_code}"
        except Exception:
            return f"❌ {title} 连接失败"

    def _get_headers(self):
        return {
            "User-Agent": random.choice(self.user_agents),
            "Referer": "https://wiki.biligame.com/seer/%E7%B2%BE%E7%81%B5%E5%9B%BE%E9%89%B4",
            "Connection": "keep-alive",
        }

    def _request_with_fallback(self, method, url, session=None, **kwargs):
        client = session if session else requests
        if "proxies" not in kwargs:
            kwargs["proxies"] = self.proxies
        try:
            return client.request(method, url, **kwargs)
        except requests.exceptions.RequestException as exc:
            if "NameResolutionError" not in str(exc):
                raise
            parsed = urlparse(url)
            ip = self._resolve_host_doh(parsed.hostname)
            if not ip:
                raise
            alt_url = url.replace(parsed.hostname, ip)
            headers = dict(kwargs.get("headers") or {})
            headers["Host"] = parsed.hostname
            kwargs["headers"] = headers
            kwargs.setdefault("verify", False)
            print(f"⚠️ DNS 解析失败，已用 DoH 回退到 {ip} (TLS 验证已关闭)。")
            return client.request(method, alt_url, **kwargs)

    def _resolve_host_doh(self, host):
        if not host:
            return None
        try:
            resp = requests.get(
                "https://1.1.1.1/dns-query",
                params={"name": host, "type": "A"},
                headers={"accept": "application/dns-json"},
                proxies=self.proxies,
                timeout=10,
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
            for answer in data.get("Answer", []):
                if answer.get("type") == 1:
                    return answer.get("data")
        except Exception:
            return None
        return None

    def _setup_dirs(self):
        if not os.path.exists(self.img_dir):
            os.makedirs(self.img_dir)

    def _safe_name(self, title):
        return title.replace("/", "_").replace("\\", "_")

    def _image_exists(self, safe_name):
        for ext in (".png", ".jpg", ".jpeg", ".gif"):
            if os.path.exists(os.path.join(self.img_dir, f"{safe_name}{ext}")):
                return True
        return False

    def _extract_name(self, instruction):
        for keyword in ("更新", "抓取", "技能", "skills", "skill", "图片", "images"):
            instruction = instruction.replace(keyword, "")
        instruction = instruction.replace("：", " ").replace(":", " ")
        return instruction.strip()


def main():
    agent = WikiAgent()
    print("🧠 WikiAgent 已启动，输入指令（exit 退出）")
    while True:
        try:
            user_input = input(">> ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\n退出。")
            break
        if user_input.lower() == "exit":
            print("退出。")
            break
        agent.execute(user_input)


if __name__ == "__main__":
    main()
