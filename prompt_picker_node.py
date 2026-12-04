# SY Prompt Picker — 선으로 연결받은 여러 프롬프트 중 하나를 가중치에 따라 무작위로 뽑습니다.
#
#   - 왼쪽 입력 포트: prompt_1, prompt_2, ... (연결할 때마다 빈 포트가 하나씩 늘어남 → js/prompt_picker.js)
#   - 뽑힐 확률 = 그 포트의 weight ÷ 연결된 포트들의 weight 합
#     · weight 0 = 절대 안 뽑힘, 전부 0이면 모두 같은 확률
#     · 연결은 됐지만 내용이 비어 있는(공백뿐인) 프롬프트는 후보에서 뺌
#   - 실행할 때마다 새로 뽑음
#   - 출력: prompt (뽑힌 글), number (뽑힌 포트 번호, prompt_2면 2)
#
# 포트별 가중치는 "picker_data"라는 하나의 JSON 문자열로 전달됩니다.
#   { "weights": [3, 5, 2] }   ← prompt_1, prompt_2, prompt_3의 가중치

import json
import re

from .random_prompt_node import weighted_pick, _weight

PORT_RE = re.compile(r"^prompt_(\d+)$")
DEFAULT_DATA = json.dumps({"weights": []})
PREVIEW_CHARS = 300   # 화면에 보여줄 글자 수 (노드 목록 미리보기용)


class PromptPorts(dict):
    """prompt_1, prompt_2, ... 처럼 개수가 정해지지 않은 입력을 받아들이는 '선택 입력' 목록.

    ComfyUI는 입력 이름이 INPUT_TYPES에 있는지 `in`으로 확인하는데,
    이 목록은 비어 있지만 prompt_숫자 이름이면 "있다"고 대답합니다.
    (그래서 노드 정의에는 포트가 0개로 보이고, 화면에서 포트를 늘려도 서버가 받아줍니다.)
    """

    def __contains__(self, key):
        return isinstance(key, str) and PORT_RE.match(key) is not None

    def __getitem__(self, key):
        if key in self:
            return ("STRING", {"forceInput": True})
        raise KeyError(key)

    def get(self, key, default=None):
        return self[key] if key in self else default


def parse_weights(picker_data):
    try:
        data = json.loads(picker_data) if isinstance(picker_data, str) else dict(picker_data or {})
    except Exception:
        data = {}
    ws = data.get("weights") if isinstance(data, dict) else None
    return [_weight(w) for w in ws] if isinstance(ws, list) else []


def to_text(v):
    if v is None:
        return ""
    if isinstance(v, (list, tuple)):          # 혹시 목록이 들어오면 첫 번째 값
        return to_text(v[0]) if v else ""
    return v if isinstance(v, str) else str(v)


def collect(picker_data, inputs):
    """연결된 포트들을 번호 순으로 정리. (후보 목록, 비어서 뺀 번호 목록, 미리보기)"""
    weights = parse_weights(picker_data)
    ports = []
    for name, value in inputs.items():
        m = PORT_RE.match(str(name))
        if m:
            ports.append((int(m.group(1)), to_text(value)))
    ports.sort()

    candidates, skipped, texts = [], [], []
    for n, text in ports:
        texts.append({"n": n, "text": text[:PREVIEW_CHARS]})
        if not text.strip():
            skipped.append(n)
            continue
        w = weights[n - 1] if 0 <= n - 1 < len(weights) else 1.0
        candidates.append({"number": n, "prompt": text, "weight": w})
    return candidates, skipped, texts


class SYPromptPicker:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "picker_data": ("SY_PROMPT_PICKER", {"default": DEFAULT_DATA}),
            },
            "optional": PromptPorts(),
        }

    RETURN_TYPES = ("STRING", "INT")
    RETURN_NAMES = ("prompt", "number")
    FUNCTION = "run"
    CATEGORY = "SY"

    @classmethod
    def IS_CHANGED(cls, **kwargs):
        # 실행할 때마다 새로 뽑도록 항상 "바뀌었다"고 알려줌
        return float("nan")

    def run(self, picker_data=DEFAULT_DATA, **kwargs):
        candidates, skipped, texts = collect(picker_data, kwargs)
        if not candidates:
            raise ValueError(
                "SY Prompt Picker: no prompt to pick. Connect at least one prompt "
                "(empty prompts are skipped)."
            )
        it = candidates[weighted_pick(candidates)]
        ui = {"sy_picked": [it["number"]], "sy_skipped": skipped, "sy_texts": texts}
        return {"ui": ui, "result": (it["prompt"], it["number"])}
