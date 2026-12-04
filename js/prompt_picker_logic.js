// SY Prompt Picker의 "규칙"만 모아둔 파일 (화면 그리기와 분리)
//  - 포트 이름: prompt_1, prompt_2, ...
//  - 가중치 목록 weights[k] = prompt_(k+1)의 가중치  (연결된 포트 개수만큼만 저장)

import { cleanWeight, DEFAULT_WEIGHT } from "./random_prompt_logic.js";

export { cleanWeight, DEFAULT_WEIGHT };
export const PREFIX = "prompt_";

export function isPort(name) {
    return typeof name === "string" && /^prompt_\d+$/.test(name);
}

export function portName(k) {          // k: 0부터
    return `${PREFIX}${k + 1}`;
}

export function parseData(raw) {
    let d = raw;
    if (typeof d === "string") {
        try { d = JSON.parse(d); } catch { d = {}; }
    }
    const ws = d && Array.isArray(d.weights) ? d.weights : [];
    return { weights: ws.map((w) => (w === undefined || w === null ? DEFAULT_WEIGHT : cleanWeight(w))) };
}

// 포트 정리 계획 (B안: 빈 칸은 없애고 아래 포트를 위로 당김, 맨 끝에 빈 포트 1개)
//  linked: 지금 포트들의 연결 여부 [true, false, true, ...]
//  weights: 지금 가중치 목록 (포트 순서와 같음)
//  picked: 지금 뽑힘 표시된 포트 번호(1부터, 없으면 -1)
// 결과: keep = 남길 포트의 옛 위치들, weights = 새 가중치, picked = 새 번호, remap = 옛 번호 → 새 번호
export function compact(linked, weights, picked = -1) {
    const keep = [], nw = [], remap = {};
    linked.forEach((on, i) => {
        if (!on) return;
        keep.push(i);
        nw.push(weights[i] === undefined ? DEFAULT_WEIGHT : cleanWeight(weights[i]));
        remap[i + 1] = keep.length;
    });
    return { keep, weights: nw, picked: remap[picked] ?? -1, remap };
}

// 이미 정리된 상태인지 (연결된 포트가 앞에 쭉, 맨 끝에 빈 포트 정확히 1개, 이름이 차례대로)
export function isTidy(names, linked) {
    const n = names.length;
    if (n === 0 || linked[n - 1]) return false;
    for (let i = 0; i < n - 1; i++) if (!linked[i]) return false;
    return names.every((nm, i) => nm === portName(i));
}

// 각 포트의 실제 확률(0~1). 합이 0이면 모두 같은 확률 (allZero = true)
export function chances(weights) {
    const n = weights.length;
    if (n === 0) return { list: [], allZero: false };
    const total = weights.reduce((a, w) => a + cleanWeight(w), 0);
    if (total <= 0) return { list: weights.map(() => 1 / n), allZero: true };
    return { list: weights.map((w) => cleanWeight(w) / total), allZero: false };
}
