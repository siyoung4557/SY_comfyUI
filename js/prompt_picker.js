// SY Prompt Picker — 화면(브라우저) 쪽
//  - 왼쪽 입력 포트 prompt_1, prompt_2, ... 가 연결할 때마다 하나씩 늘어남 (항상 맨 끝에 빈 포트 1개)
//  - 중간 포트의 연결을 끊으면 그 포트는 없어지고 아래 포트들이 위로 당겨짐 (가중치도 같이 이동)
//  - 노드 안 목록: 포트 번호 / 연결된 노드 이름 / 마지막 실행 때 받은 글 / 가중치 버튼 / 확률 %
//  - 가중치 창과 "↺ All weights = 1" 확인 창은 SY Random Prompt와 같은 것을 사용
// 규칙은 prompt_picker_logic.js에 있습니다.

import { app } from "../../scripts/app.js";
import * as L from "./prompt_picker_logic.js";
import { formatChance } from "./random_prompt_logic.js";
import { injectCSS as injectRpCSS, el, keepWheelInside, openWeightDialog, openConfirmReset } from "./random_prompt.js";

const NODE_NAME = "SYPromptPicker";
const WIDGET_TYPE = "SY_PROMPT_PICKER";
const ROW_H = 44, ROW_GAP = 4, FOOT_H = 34, EMPTY_H = 64;

const CSS = `
.sy-pp-root { display:flex; flex-direction:column; gap:6px; width:100%; height:100%; box-sizing:border-box;
  padding:4px 2px; font-family:sans-serif; font-size:12px; color:var(--input-text, #ddd); }
.sy-pp-list { flex:1 1 auto; min-height:0; overflow-y:auto; display:flex; flex-direction:column; gap:${ROW_GAP}px; }
.sy-pp-row { flex:0 0 ${ROW_H}px; height:${ROW_H}px; box-sizing:border-box; display:flex; align-items:center; gap:6px;
  padding:0 6px; border-radius:6px; background:var(--comfy-input-bg, #222); border:1px solid var(--border-color, #444); }
.sy-pp-row.picked { border-color:#3b82f6; box-shadow:0 0 0 1px #3b82f6 inset; }
.sy-pp-row.zero, .sy-pp-row.skipped { opacity:.55; }
.sy-pp-num { flex:0 0 22px; height:22px; border-radius:5px; display:flex; align-items:center; justify-content:center;
  font-size:11px; font-weight:bold; color:#d1d5db; background:rgba(0,0,0,.55); border:1px solid rgba(255,255,255,.15);
  font-variant-numeric:tabular-nums; }
.sy-pp-row.picked .sy-pp-num { color:#fff; background:#3b82f6; border-color:#93c5fd; }
.sy-pp-info { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; }
.sy-pp-src { font-weight:bold; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.sy-pp-src .out { font-weight:normal; opacity:.6; }
.sy-pp-text { font-size:11px; opacity:.75; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.sy-pp-text.none { opacity:.4; font-style:italic; }
.sy-pp-text.empty { color:#fbbf24; opacity:1; font-style:italic; }
.sy-pp-empty { flex:1; white-space:pre-line; display:flex; align-items:center; justify-content:center; text-align:center;
  color:#d1d5db; background:rgba(0,0,0,.45); border:1px dashed rgba(255,255,255,.3); border-radius:6px; padding:10px; }
.sy-pp-foot { flex:0 0 auto; display:flex; gap:6px; }
.sy-pp-foot .sy-pl-bulk { flex:1; }
`;

function injectCSS() {
    injectRpCSS();   // 가중치 창, 확인 창, 버튼 모양 (SY Random Prompt와 공유)
    if (document.getElementById("sy-prompt-picker-css")) return;
    const style = document.createElement("style");
    style.id = "sy-prompt-picker-css";
    style.textContent = CSS;
    document.head.appendChild(style);
}

// ───────────────────────── 포트 다루기 ─────────────────────────
function promptPorts(node) {
    return (node.inputs || []).map((inp, slot) => ({ inp, slot })).filter((p) => L.isPort(p.inp.name));
}

function getLink(node, id) {
    const g = node.graph;
    if (!g || id == null) return null;
    return g.getLink?.(id) ?? g.links?.get?.(id) ?? g.links?.[id] ?? null;
}

// 포트에 연결된 노드 이름 + 출력 이름
function sourceOf(node, inp) {
    const link = getLink(node, inp.link);
    if (!link) return { title: "(connected)", out: "" };
    const src = node.graph?.getNodeById?.(link.origin_id);
    if (!src) return { title: "(connected)", out: "" };
    const o = src.outputs?.[link.origin_slot];
    return { title: src.title || src.type || "Node", out: o ? (o.label || o.localized_name || o.name || "") : "" };
}

function stateOf(node) {
    if (!node.__syPP) node.__syPP = { weights: [], picked: -1, texts: {}, skipped: new Set() };
    return node.__syPP;
}

function widgetOf(node) {
    return node.widgets?.find((w) => w.type === WIDGET_TYPE);
}

// 포트 정리: 연결 안 된 포트는 지우고 나머지를 prompt_1부터 다시 번호 매김, 맨 끝에 빈 포트 1개
function tidyPorts(node) {
    const st = stateOf(node);
    const ports = promptPorts(node);
    const names = ports.map((p) => p.inp.name);
    const linked = ports.map((p) => p.inp.link != null);

    if (!L.isTidy(names, linked)) {
        const plan = L.compact(linked, st.weights, st.picked);
        for (let k = ports.length - 1; k >= 0; k--) {
            if (!linked[k]) node.removeInput(ports[k].slot);
        }
        promptPorts(node).forEach((p, k) => {
            const nm = L.portName(k);
            p.inp.name = nm;
            p.inp.label = nm;
            if ("localized_name" in p.inp) p.inp.localized_name = nm;
        });
        node.addInput(L.portName(plan.keep.length), "STRING");

        // 가중치, 뽑힘 표시, 마지막 글도 새 번호로 옮김
        st.weights = plan.weights;
        st.picked = plan.picked;
        const texts = {}, skipped = new Set();
        for (const [oldN, newN] of Object.entries(plan.remap)) {
            if (st.texts[oldN] !== undefined) texts[newN] = st.texts[oldN];
            if (st.skipped.has(Number(oldN))) skipped.add(newN);
        }
        st.texts = texts;
        st.skipped = skipped;
    } else {
        // 가중치 개수를 연결된 포트 수에 맞춤
        const n = ports.length - 1;
        st.weights = st.weights.slice(0, n);
        while (st.weights.length < n) st.weights.push(L.DEFAULT_WEIGHT);
    }

    widgetOf(node)?.__syRefresh?.();
    fitHeight(node);
    node.setDirtyCanvas?.(true, true);
}

// 노드 높이를 내용(포트 수 + 목록)에 맞춤
function fitHeight(node) {
    try {
        const want = node.computeSize?.();
        if (!want) return;
        node.setSize([Math.max(node.size[0], want[0]), want[1]]);
    } catch (e) {
        console.warn("[SYPromptPicker] resize", e);
    }
}

// 연결이 바뀌면 바로 정리하지 않고 잠깐 뒤에 한 번만 (선을 끌고 있는 중이면 끝날 때까지 기다림)
function scheduleTidy(node) {
    clearTimeout(node.__syTidyTimer);
    node.__syTidyTimer = setTimeout(() => {
        const c = app.canvas;
        const busy = c?.linkConnector?.isConnecting || (Array.isArray(c?.connecting_links) && c.connecting_links.length > 0);
        if (busy) { scheduleTidy(node); return; }
        if (!node.graph) return;   // 이미 지워진 노드
        tidyPorts(node);
    }, 0);
}

// ───────────────────────── 노드 안 목록 ─────────────────────────
function createPickerWidget(node, inputName) {
    injectCSS();
    const st = stateOf(node);

    const root = el("div", "sy-pp-root");
    const list = el("div", "sy-pp-list");
    const warn = el("div", "sy-rp-warn", "All weights are 0 — every prompt has an equal chance.");
    const foot = el("div", "sy-pp-foot");
    const resetBtn = el("button", "sy-pl-bulk", "↺ All weights = 1");
    resetBtn.title = "Reset every weight to 1 (equal chance)";
    foot.append(resetBtn);
    root.append(list, warn, foot);
    keepWheelInside(root);
    root.addEventListener("keydown", (e) => e.stopPropagation());

    const changed = () => {
        render();
        fitHeight(node);   // "가중치 전부 0" 경고가 생기거나 없어지면 높이도 맞춤
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
    };

    let lastSig = "";
    function signature() {
        return promptPorts(node).filter((p) => p.inp.link != null)
            .map((p) => { const s = sourceOf(node, p.inp); return s.title + "|" + s.out; }).join("\n");
    }

    function render() {
        list.replaceChildren();
        const ports = promptPorts(node).filter((p) => p.inp.link != null);
        lastSig = signature();
        const { list: ch, allZero } = L.chances(st.weights.slice(0, ports.length));

        if (ports.length === 0) {
            list.appendChild(el("div", "sy-pp-empty",
                "왼쪽 prompt_1 포트에 프롬프트를 연결하세요.\n연결할 때마다 새 포트가 하나씩 생깁니다."));
        }
        ports.forEach((p, k) => {
            const n = k + 1;
            const w = st.weights[k] ?? L.DEFAULT_WEIGHT;
            const zero = !allZero && L.cleanWeight(w) === 0;
            const row = el("div", "sy-pp-row"
                + (st.picked === n ? " picked" : "")
                + (zero ? " zero" : "")
                + (st.skipped.has(n) ? " skipped" : ""));

            const num = el("div", "sy-pp-num", String(n));
            num.title = L.portName(k);

            const info = el("div", "sy-pp-info");
            const src = sourceOf(node, p.inp);
            const srcEl = el("div", "sy-pp-src", src.title);
            if (src.out) srcEl.append(el("span", "out", ` · ${src.out}`));
            srcEl.title = `${L.portName(k)} ← ${src.title}${src.out ? " · " + src.out : ""}`;
            let textEl;
            if (st.skipped.has(n)) {
                textEl = el("div", "sy-pp-text empty", "(empty — skipped)");
            } else if (st.texts[n] !== undefined) {
                textEl = el("div", "sy-pp-text", st.texts[n].replace(/\s+/g, " "));
                textEl.title = st.texts[n];
            } else {
                textEl = el("div", "sy-pp-text none", "text shows after a run");
            }
            info.append(srcEl, textEl);

            const wBtn = el("button", "sy-rp-weight", String(w));
            wBtn.title = "Click to change weight (chance = weight ÷ total, 0 = never picked)";
            wBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openWeightDialog({
                    title: L.portName(k),
                    weight: w,
                    preview: (nw) => {
                        const tmp = st.weights.slice(0, ports.length).map((x, j) => (j === k ? nw : x));
                        return L.chances(tmp).list[k] ?? 0;
                    },
                    current: () => L.chances(st.weights.slice(0, ports.length)).list[k] ?? 0,
                    onOk: (nw) => { st.weights[k] = L.cleanWeight(nw); changed(); },
                });
            });
            const pct = el("span", "sy-rp-pct" + (zero ? " zero" : ""), formatChance(ch[k] ?? 0));

            row.append(num, info, wBtn, pct);
            list.appendChild(row);
        });

        warn.style.display = allZero ? "" : "none";
        resetBtn.disabled = ports.length === 0
            || st.weights.slice(0, ports.length).every((x) => x === L.DEFAULT_WEIGHT);
    }

    resetBtn.addEventListener("click", () => openConfirmReset(() => {
        st.weights = st.weights.map(() => L.DEFAULT_WEIGHT);
        changed();
    }));

    // 목록에 필요한 높이 (연결된 포트 수에 따라)
    const contentHeight = () => {
        const n = promptPorts(node).filter((p) => p.inp.link != null).length;
        const listH = n === 0 ? EMPTY_H : n * ROW_H + (n - 1) * ROW_GAP;
        const allZero = n > 0 && L.chances(st.weights.slice(0, n)).allZero;
        return listH + (allZero ? 30 : 0) + FOOT_H + 14;
    };

    const widget = node.addDOMWidget(inputName, WIDGET_TYPE, root, {
        getValue: () => JSON.stringify({ weights: st.weights }),
        setValue: (v) => { st.weights = L.parseData(v).weights; render(); },
        getMinHeight: contentHeight,
        hideOnZoom: false,
    });

    widget.__syRefresh = () => render();
    // 연결된 노드의 이름이 바뀌었으면 다시 그림 (그리기마다 확인, 바뀐 게 없으면 아무것도 안 함)
    widget.__syCheckLabels = () => { if (signature() !== lastSig) render(); };

    // 실행 결과: 뽑힌 포트 표시 + 각 포트가 받은 글 미리보기
    widget.__syShowResult = (msg) => {
        const picked = Number(msg?.sy_picked?.[0]);
        st.picked = Number.isFinite(picked) ? picked : -1;
        st.skipped = new Set((msg?.sy_skipped || []).map(Number));
        st.texts = {};
        for (const t of msg?.sy_texts || []) if (t && t.n != null) st.texts[t.n] = String(t.text ?? "");
        changed();
        list.querySelectorAll(".sy-pp-row")[st.picked - 1]?.scrollIntoView?.({ block: "nearest" });
    };

    // 노드 가로 크기를 직접 따라가게 함
    let lastW = -1;
    widget.__sySyncWidth = () => {
        const margin = typeof widget.margin === "number" ? widget.margin : 10;
        const w = Math.max(120, Math.round(node.size[0] - margin * 2));
        if (w === lastW) return;
        lastW = w;
        root.style.width = w + "px";
    };

    render();
    widget.__sySyncWidth();
    return widget;
}

// ───────────────────────── 등록 ─────────────────────────
app.registerExtension({
    name: "SY.PromptPicker",

    getCustomWidgets() {
        return {
            [WIDGET_TYPE](node, inputName) {
                return { widget: createPickerWidget(node, inputName) };
            },
        };
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_NAME) return;

        // 새로 만들 때: 빈 포트 prompt_1 하나
        // (워크플로를 불러올 때는 이 뒤에 저장된 포트들로 바뀜)
        const origCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origCreated?.apply(this, arguments);
            if (promptPorts(this).length === 0) this.addInput(L.portName(0), "STRING");
            this.setSize([Math.max(this.size[0], 360), this.size[1]]);
            fitHeight(this);
            widgetOf(this)?.__sySyncWidth?.();
            return r;
        };

        // 연결이 붙거나 끊어질 때 → 포트 정리
        const origConn = nodeType.prototype.onConnectionsChange;
        nodeType.prototype.onConnectionsChange = function (type, index, connected, link, ioSlot) {
            const r = origConn?.apply(this, arguments);
            const isInput = type === (window.LiteGraph?.INPUT ?? 1);
            const slot = ioSlot || this.inputs?.[index];
            if (isInput && slot && L.isPort(slot.name)) scheduleTidy(this);
            return r;
        };

        // 워크플로를 불러온 뒤: 저장된 상태가 이상하면 정리 + 목록 다시 그리기
        const origConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origConfigure?.apply(this, arguments);
            widgetOf(this)?.__syRefresh?.();
            scheduleTidy(this);
            return r;
        };

        const origExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            origExecuted?.apply(this, arguments);
            widgetOf(this)?.__syShowResult?.(message);
        };

        const origResize = nodeType.prototype.onResize;
        nodeType.prototype.onResize = function () {
            const r = origResize?.apply(this, arguments);
            widgetOf(this)?.__sySyncWidth?.();
            return r;
        };

        const origFg = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function () {
            const r = origFg?.apply(this, arguments);
            const w = widgetOf(this);
            w?.__sySyncWidth?.();
            w?.__syCheckLabels?.();
            return r;
        };
    },
});
