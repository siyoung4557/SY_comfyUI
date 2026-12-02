// SY Random Prompt의 "규칙"만 모아둔 파일 (화면 그리기와 분리)
// 상태(state) 모양: { items: [{ title, prompt, weight }] }
// 뽑힐 확률 = 그 세트의 weight ÷ 전체 weight 합  (weight 0 = 절대 안 뽑힘)

export const DEFAULT_WEIGHT = 1;

export function cleanWeight(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return DEFAULT_WEIGHT;
    return Math.max(0, Math.round(n * 1000) / 1000);   // 음수 없음, 소수점 셋째 자리까지
}

export function emptyState() {
    return { items: [] };
}

export function normalize(raw) {
    let d = raw;
    if (typeof d === "string") {
        try { d = JSON.parse(d); } catch { d = {}; }
    }
    if (!d || typeof d !== "object") d = {};
    const items = Array.isArray(d.items)
        ? d.items.filter((x) => x && typeof x === "object").map((x) => ({
            title: String(x.title ?? ""),
            prompt: String(x.prompt ?? ""),
            weight: x.weight === undefined ? DEFAULT_WEIGHT : cleanWeight(x.weight),
        }))
        : [];
    return { items };
}

// title이 비어 있으면 "Prompt N" (N = 목록에서의 순서, 1부터)
export function autoTitle(title, position) {
    const t = (title ?? "").trim();
    return t.length > 0 ? t : `Prompt ${position + 1}`;
}

export function addItem(s, title, prompt, weight = DEFAULT_WEIGHT) {
    s.items.push({ title: autoTitle(title, s.items.length), prompt: prompt ?? "", weight: cleanWeight(weight) });
    return s;
}

export function editItem(s, i, title, prompt, weight) {
    if (i < 0 || i >= s.items.length) return s;
    s.items[i] = {
        title: autoTitle(title, i),
        prompt: prompt ?? "",
        weight: weight === undefined ? s.items[i].weight : cleanWeight(weight),
    };
    return s;
}

export function setWeight(s, i, weight) {
    if (i < 0 || i >= s.items.length) return s;
    s.items[i].weight = cleanWeight(weight);
    return s;
}

export function deleteItem(s, i) {
    if (i < 0 || i >= s.items.length) return s;
    s.items.splice(i, 1);
    return s;
}

export function moveItem(s, i, dir) {
    const j = i + dir;
    if (i < 0 || j < 0 || i >= s.items.length || j >= s.items.length) return s;
    [s.items[i], s.items[j]] = [s.items[j], s.items[i]];
    return s;
}

// 모든 가중치를 기본값(1)으로
export function resetWeights(s) {
    for (const it of s.items) it.weight = DEFAULT_WEIGHT;
    return s;
}

// 가져오기: 목록을 통째로 교체 (가중치는 모두 기본값 1)
export function replaceAll(items) {
    const n = normalize({ items });
    n.items = n.items.map((it, i) => ({ title: autoTitle(it.title, i), prompt: it.prompt, weight: DEFAULT_WEIGHT }));
    return n;
}

// 각 세트의 실제 확률(0~1). 합이 0이면 모두 같은 확률 (allZero = true)
export function chances(items) {
    const total = items.reduce((a, it) => a + cleanWeight(it.weight), 0);
    if (items.length === 0) return { list: [], allZero: false };
    if (total <= 0) return { list: items.map(() => 1 / items.length), allZero: true };
    return { list: items.map((it) => cleanWeight(it.weight) / total), allZero: false };
}

// 화면 표시용 % 글자
export function formatChance(p) {
    if (p <= 0) return "0%";
    const pct = p * 100;
    if (pct < 0.1) return "<0.1%";
    if (pct < 10) return `${(Math.round(pct * 10) / 10).toFixed(1).replace(/\.0$/, "")}%`;
    return `${Math.round(pct)}%`;
}

// 높이 나누기: 내용이 짧은 세트는 필요한 만큼만, 남은 공간은 내용이 긴 세트들이 똑같이 나눠 가짐
export function allocateHeights(natural, total, minH = 72) {
    const n = natural.length;
    const res = new Array(n);
    const order = [...natural.keys()].sort((a, b) => natural[a] - natural[b]);
    let remaining = total, left = n;
    for (const i of order) {
        const share = remaining / left;
        if (natural[i] > share) break;
        res[i] = natural[i];
        remaining -= natural[i];
        left -= 1;
    }
    if (left > 0) {
        const share = Math.max(minH, Math.floor(remaining / left));
        for (const i of order) if (res[i] === undefined) res[i] = Math.min(natural[i], share);
    }
    return res;
}
