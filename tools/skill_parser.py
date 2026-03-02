import json
import os
import re
import sys


class SkillParser:
    def __init__(self):
        self.rules = [
            {
                "type": "STAT_MOD",
                "pattern": re.compile(r"(对方|自身)?(攻击|防御|特攻|特防|速度|命中|闪避)等级([+-]\\d)"),
                "handler": self._handle_stat_mod,
            },
            {
                "type": "STATUS",
                "pattern": re.compile(r"(\\d+)?%?令(对方|自身)?(麻痹|烧伤|冻伤|中毒|睡眠|害怕)"),
                "handler": self._handle_status,
            },
            {
                "type": "HEAL",
                "pattern": re.compile(r"恢复(自身)?(1/\\d|[\\d\\.]+)的体力"),
                "handler": self._handle_heal,
            },
            {
                "type": "CRIT_RATE",
                "pattern": re.compile(r"致命一击"),
                "handler": self._handle_crit,
            },
        ]

        self.stat_map = {
            "攻击": "atk",
            "防御": "def",
            "特攻": "spa",
            "特防": "spd",
            "速度": "spe",
            "命中": "accuracy",
            "闪避": "evasion",
        }

        self.status_map = {
            "麻痹": "paralysis",
            "烧伤": "burn",
            "冻伤": "freeze",
            "中毒": "poison",
            "睡眠": "sleep",
            "害怕": "fear",
        }

    def parse_description(self, text):
        if not text:
            return []
        effects = []
        for rule in self.rules:
            for match in rule["pattern"].finditer(text):
                effect = rule["handler"](match)
                if effect:
                    effects.append(effect)
        return effects

    def process_file(self, filepath):
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            return False

        moves = data.get("moves")
        if not isinstance(moves, list):
            return False

        updated = False
        for move in moves:
            desc = move.get("desc") if isinstance(move, dict) else None
            effects = self.parse_description(desc)
            if effects:
                move["effects"] = effects
                updated = True
        if not updated:
            return False

        try:
            with open(filepath, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
                f.write("\n")
        except Exception:
            return False

        return True

    def _handle_stat_mod(self, match):
        target = match.group(1)
        stat_cn = match.group(2)
        value = match.group(3)
        return {
            "type": "STAT_MOD",
            "target": "self" if target == "自身" else "enemy",
            "stat": self.stat_map.get(stat_cn, stat_cn),
            "val": int(value),
        }

    def _handle_status(self, match):
        chance = match.group(1)
        target = match.group(2)
        status_cn = match.group(3)
        return {
            "type": "STATUS",
            "target": "self" if target == "自身" else "enemy",
            "status": self.status_map.get(status_cn, status_cn),
            "chance": int(chance) if chance else 100,
        }

    def _handle_heal(self, match):
        target = match.group(1)
        value = match.group(2)
        if "/" in value:
            denom = value.split("/")[1]
            val = 1 / float(denom)
            mode = "percent"
        else:
            val = float(value)
            mode = "fixed"
        return {
            "type": "HEAL",
            "target": "self" if target == "自身" or target is None else "enemy",
            "val": val,
            "mode": mode,
        }

    def _handle_crit(self, match):
        return {
            "type": "CRIT_RATE",
            "val": 1.0,
        }


def main():
    base_dir = os.path.join(os.path.dirname(__file__), "..", "battle_demo", "assets", "data")
    if not os.path.isdir(base_dir):
        print(f"❌ 未找到目录: {base_dir}")
        sys.exit(1)

    files = [f for f in os.listdir(base_dir) if f.endswith(".json")]
    total = len(files)
    parser = SkillParser()
    updated_count = 0

    for idx, filename in enumerate(files, start=1):
        path = os.path.join(base_dir, filename)
        if parser.process_file(path):
            updated_count += 1
        if idx % 100 == 0 or idx == total:
            print(f"进度: {idx}/{total}")

    print(f"✅ 完成：更新 {updated_count} 个文件")


if __name__ == "__main__":
    main()
