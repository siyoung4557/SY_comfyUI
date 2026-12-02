# SY Random Prompt — 여러 개의 (title, prompt) 세트 중 하나를 가중치에 따라 무작위로 뽑습니다.
#
#   뽑힐 확률 = 그 세트의 weight ÷ 전체 weight 합
#   - weight 0 = 절대 안 뽑힘
#   - 전부 0이면 모두 같은 확률
#   - 실행할 때마다 새로 뽑음
#
# 화면(목록, 가중치 칸, %, ⋮ 메뉴, Add/Edit 창)은 js/random_prompt.js가 그리고,
# 세트 목록은 "prompt_data"라는 하나의 JSON 문자열로 전달됩니다.
#   { "items": [ {"title": "...", "prompt": "...", "weight": 1}, ... ] }

import json
import random

from .prompt_list_node import first, build_import, combine

DEFAULT_DATA = json.dumps({"items": []})


def _weight(v):
    try:
        w = float(v)
    except Exception:
        return 1.0
    if w != w or w in (float("inf"), float("-inf")):   # NaN / 무한대
        return 1.0
    return max(0.0, w)


def parse_items(prompt_data):
    try:
        data = json.loads(prompt_data) if isinstance(prompt_data, str) else dict(prompt_data or {})
    except Exception:
        data = {}
    items = []
    for it in data.get("items") or []:
        if isinstance(it, dict):
            items.append({
                "title": str(it.get("title", "")),
                "prompt": str(it.get("prompt", "")),
                "weight": _weight(it.get("weight", 1)),
            })
    return items


def weighted_pick(items, rng=random):
    """가중치에 따라 하나를 뽑아 번호를 돌려줍니다. 세트가 없으면 -1."""
    if not items:
        return -1
    weights = [it["weight"] for it in items]
    total = sum(weights)
    if total <= 0:                       # 전부 0 → 모두 같은 확률
        return rng.randrange(len(items))
    r = rng.random() * total
    acc = 0.0
    for i, w in enumerate(weights):
        acc += w
        if w > 0 and r < acc:
            return i
    # 부동소수점 오차 대비: 가중치가 0보다 큰 마지막 세트
    return max(i for i, w in enumerate(weights) if w > 0)


class SYRandomPrompt:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "prompt_data": ("SY_RANDOM_PROMPT", {"default": DEFAULT_DATA}),
            },
            "optional": {
                # 다른 노드의 title / prompt 목록을 받아 목록을 통째로 바꿔 넣는 입력 (가져오기용)
                "title_list": ("*", {"forceInput": True}),
                "prompt_list": ("*", {"forceInput": True}),
            },
        }

    INPUT_IS_LIST = True
    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("prompt", "t & p")
    FUNCTION = "run"
    CATEGORY = "SY"

    @classmethod
    def IS_CHANGED(cls, prompt_data, title_list=None, prompt_list=None):
        # 실행할 때마다 새로 뽑도록 항상 "바뀌었다"고 알려줌
        return float("nan")

    def run(self, prompt_data, title_list=None, prompt_list=None):
        prompt_data = first(prompt_data)

        # 가져오기: 연결된 입력에 prompt가 들어오면 목록을 통째로 교체 (가중치는 모두 1)
        imported = build_import(title_list, prompt_list)
        if imported:
            items = [dict(it, weight=1.0) for it in imported]
            i = weighted_pick(items)
            it = items[i]
            return {"ui": {"sy_import": items, "sy_index": [i]}, "result": (it["prompt"], combine(it["title"], it["prompt"]))}

        items = parse_items(prompt_data)
        i = weighted_pick(items)
        if i < 0:
            return {"ui": {"sy_index": [-1]}, "result": ("", "")}
        it = items[i]
        return {"ui": {"sy_index": [i]}, "result": (it["prompt"], combine(it["title"], it["prompt"]))}
