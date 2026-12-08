#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""檢查 ch/2026-12-07-shengzi.html 的選項是否用到課本禁用詞。

用法：
    python3 ch/skills/shengzi-lookup/check_exclusions.py

規則：
- 與 exclusions.md「清單」的詞完全相同 → 失敗
- 清單詞是選項的子字串，或選項是清單詞的子字串 → 失敗
- 列在「允許的衍生詞」表格裡的選項 → 跳過
"""

import pathlib
import re
import sys

BASE = pathlib.Path(__file__).resolve().parent
HTML_PATH = BASE.parents[1] / "2026-12-07-shengzi.html"
EX_PATH = BASE / "exclusions.md"


def parse_exclusions(path):
    banned, allowed = [], set()
    section = ""
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("## "):
            section = line
            continue
        m = re.match(r"\|\s*([^|]+?)\s*\|", line)
        if not m:
            continue
        word = m.group(1).strip()
        if not word or word in ("詞", "---") or set(word) <= set("-: "):
            continue
        if "允許" in section:
            allowed.add(word)
        elif "清單" in section:
            banned.append(word)
    return banned, allowed


def main():
    banned, allowed = parse_exclusions(EX_PATH)
    html = HTML_PATH.read_text(encoding="utf-8")
    words = [
        re.sub(r"<[^>]+>", "", w).strip()
        for w in re.findall(r'<span class="word">(.*?)</span>', html)
    ]

    hits = []
    for word in words:
        if word in allowed:
            continue
        for bad in banned:
            if word == bad:
                hits.append((word, bad, "完全相同"))
            elif len(bad) >= 2 and bad in word:
                hits.append((word, bad, "含禁用詞"))
            elif len(word) >= 2 and word in bad:
                hits.append((word, bad, "是禁用詞的一部分"))

    if hits:
        print(f"發現 {len(hits)} 個問題：")
        for word, bad, why in hits:
            print(f"  {word}  ←  {bad}（{why}）")
        return 1

    print(f"OK：{len(words)} 個選項，未命中 {len(banned)} 個禁用詞。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
