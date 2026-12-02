// 브라우저(화면) 쪽 역할:
//  1) 노드 제목줄 오른쪽 위에 [Save] 버튼을 그림
//  2) 버튼을 누르면 '다른 이름으로 저장' 창을 띄워서 원하는 폴더에 PNG 저장
//     (마지막으로 저장한 폴더를 기억해서 다음엔 그 폴더에서 창이 열림)
//  3) 혹시 제목줄 버튼이 안 눌리는 버전을 대비해, 노드 우클릭 메뉴에도 같은 기능 추가
//  4) Save 왼쪽 [View] 또는 노드 안 이미지 더블클릭: 이미지를 모니터 전체화면으로 크게 보기 (⛶로 브라우저 창 크기 전환)
//     휠 = 확대/축소(마우스 위치 기준, Ctrl 필요 없음), 이미지를 끌어서 이동,
//     이미지 밖 클릭·Esc·✕ = 닫기, 더블클릭 = 화면 맞춤 ↔ 100%, ← → = 다른 이미지(여러 장일 때)

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const NODE_NAME = "SYPreviewImage";

// 버튼 모양 설정 (원하면 숫자만 바꿔서 조정하세요)
const BTN_W = 52;          // 버튼 너비
const BTN_MARGIN = 8;      // 오른쪽 여백
const BTN_LABEL = "Save";

function titleHeight() {
    return (window.LiteGraph && window.LiteGraph.NODE_TITLE_HEIGHT) || 30;
}

// 버튼 위치 계산 (노드 기준 좌표, 제목줄은 y가 음수 영역)
function getButtonRect(node) {
    const th = titleHeight();
    const h = th - 10;
    const x = node.size[0] - BTN_W - BTN_MARGIN;
    const y = -th + 5;
    return [x, y, BTN_W, h];
}

// View 버튼: Save 버튼 바로 왼쪽
const VIEW_W = 48;
const VIEW_GAP = 6;
function getViewButtonRect(node) {
    const [sx, y, , h] = getButtonRect(node);
    return [sx - VIEW_GAP - VIEW_W, y, VIEW_W, h];
}

// 지금 노드에 표시 중인 이미지 정보 가져오기
// ComfyUI는 탭 전환·새로고침·다른 탭에서 생성 등의 경우 "실행 완료" 알림 없이
// 예전 결과를 다시 띄우기 때문에, 여러 곳을 순서대로 확인합니다.
//  1) ComfyUI가 보관 중인 이 노드의 최신 출력
//  2) 실행 완료 때 기억해 둔 목록
//  3) 노드에 붙어 있는 출력 목록
//  4) 화면에 실제로 그려진 이미지 주소
// 결과: { filename, subfolder, type } 또는 { url } 또는 null
function pickIndex(node, length) {
    let idx = typeof node.imageIndex === "number" ? node.imageIndex : 0;
    if (idx < 0 || idx >= length) idx = 0;
    return idx;
}

function getCurrentImageInfo(node) {
    const lists = [];
    try {
        const out = app.nodeOutputs?.[String(node.id)];
        if (out?.images?.length) lists.push(out.images);
    } catch { /* 이전 버전 ComfyUI */ }
    if (node.__saveImages?.length) lists.push(node.__saveImages);
    if (Array.isArray(node.images) && node.images.length) lists.push(node.images);

    for (const list of lists) {
        const it = list[pickIndex(node, list.length)];
        if (it && it.filename) return it;
    }

    const imgs = node.imgs;
    if (Array.isArray(imgs) && imgs.length) {
        const src = imgs[pickIndex(node, imgs.length)]?.src;
        if (src && !src.startsWith("data:,")) return { url: src };
    }
    return null;
}

// 이미지 전체 목록과 지금 선택된 번호 (보기 창용)
function getImageList(node) {
    const lists = [];
    try {
        const out = app.nodeOutputs?.[String(node.id)];
        if (out?.images?.length) lists.push(out.images);
    } catch { /* 이전 버전 ComfyUI */ }
    if (node.__saveImages?.length) lists.push(node.__saveImages);
    if (Array.isArray(node.images) && node.images.length) lists.push(node.images);
    for (const list of lists) {
        const items = list.filter((it) => it && it.filename);
        if (items.length) return { items, idx: pickIndex(node, items.length) };
    }
    const imgs = (Array.isArray(node.imgs) ? node.imgs : [])
        .map((im) => im?.src).filter((src) => src && !src.startsWith("data:,"));
    if (imgs.length) return { items: imgs.map((url) => ({ url })), idx: pickIndex(node, imgs.length) };
    return { items: [], idx: 0 };
}

function imageUrl(info) {
    if (info.url) return info.url;
    const params = new URLSearchParams({
        filename: info.filename, subfolder: info.subfolder || "", type: info.type || "temp",
    });
    return api.apiURL(`/view?${params.toString()}`);
}

// ───────────────────────── 이미지 보기 창 ─────────────────────────
const VIEWER_CSS = `
.sy-iv { position:fixed; inset:0; z-index:10010; background:rgba(0,0,0,.9); overflow:hidden; user-select:none; touch-action:none; }
.sy-iv img { position:absolute; left:0; top:0; transform-origin:0 0; max-width:none; max-height:none; cursor:grab;
  image-rendering:auto; box-shadow:0 0 0 1px rgba(255,255,255,.15); -webkit-user-drag:none; }
.sy-iv img.drag { cursor:grabbing; }
.sy-iv-bar { position:absolute; top:12px; right:12px; display:flex; gap:8px; align-items:center; z-index:2; }
.sy-iv-chip { padding:5px 10px; border-radius:6px; background:rgba(0,0,0,.65); color:#e5e7eb;
  border:1px solid rgba(255,255,255,.2); font:12px sans-serif; font-variant-numeric:tabular-nums; }
.sy-iv-x { width:32px; height:32px; border-radius:6px; cursor:pointer; color:#fff; font-size:16px;
  background:rgba(0,0,0,.65); border:1px solid rgba(255,255,255,.25); }
.sy-iv-x:hover { border-color:#60a5fa; }
.sy-iv-msg { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); color:#cbd5e1; font:14px sans-serif; }
.sy-iv-help { position:absolute; left:50%; bottom:14px; transform:translateX(-50%); padding:5px 12px; border-radius:6px;
  background:rgba(0,0,0,.55); color:#9ca3af; font:12px sans-serif; white-space:nowrap; pointer-events:none; }
`;

function openViewer(node) {
    if (document.querySelector(".sy-iv")) return;   // 이미 열려 있음 (더블클릭 이벤트가 두 번 오는 경우)
    const { items, idx: startIdx } = getImageList(node);
    if (!items.length) {
        alert("보여줄 이미지가 없습니다. 먼저 워크플로를 실행(Queue)해 주세요.");
        return;
    }
    if (!document.getElementById("sy-iv-css")) {
        const st = document.createElement("style");
        st.id = "sy-iv-css"; st.textContent = VIEWER_CSS;
        document.head.appendChild(st);
    }
    const mk = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    };

    const ov = mk("div", "sy-iv");
    const img = mk("img");
    img.draggable = false;
    const bar = mk("div", "sy-iv-bar");
    const pageChip = mk("div", "sy-iv-chip");
    const zoomChip = mk("div", "sy-iv-chip", "");
    const xBtn = mk("button", "sy-iv-x", "✕");
    xBtn.title = "Close (Esc)";
    const fsBtn = mk("button", "sy-iv-x", "⛶");
    fsBtn.title = "Monitor full screen ↔ browser window";
    bar.append(pageChip, zoomChip, fsBtn, xBtn);
    const msg = mk("div", "sy-iv-msg", "Loading…");
    ov.append(img, msg, bar);
    document.body.appendChild(ov);

    let idx = startIdx;
    let natW = 0, natH = 0;          // 원본 크기
    let scale = 1, tx = 0, ty = 0;   // 확대 배율, 이미지 왼쪽 위 위치
    const MIN_SCALE = 0.05, MAX_SCALE = 8;

    const vw = () => ov.clientWidth, vh = () => ov.clientHeight;
    const fitScale = () => Math.min(1, (vw() - 40) / natW, (vh() - 40) / natH);

    // 이미지가 화면보다 작으면 화면 안에, 크면 화면 가장자리가 비지 않게
    function clamp() {
        const w = natW * scale, h = natH * scale;
        tx = w <= vw() ? Math.min(Math.max(tx, 0), vw() - w) : Math.min(0, Math.max(tx, vw() - w));
        ty = h <= vh() ? Math.min(Math.max(ty, 0), vh() - h) : Math.min(0, Math.max(ty, vh() - h));
    }
    function apply() {
        clamp();
        img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
        zoomChip.textContent = `${Math.round(scale * 100)}%`;
    }
    let userZoomed = false;   // 직접 확대·이동했으면 화면 크기가 바뀌어도 맞춤을 다시 하지 않음
    function setScale(newScale, cx, cy) {   // (cx, cy) 지점을 기준으로 확대
        newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, newScale));
        tx = cx - (cx - tx) * (newScale / scale);
        ty = cy - (cy - ty) * (newScale / scale);
        scale = newScale;
        apply();
    }
    function fit() {
        userZoomed = false;
        scale = fitScale();
        tx = (vw() - natW * scale) / 2;
        ty = (vh() - natH * scale) / 2;
        apply();
    }

    function show(i) {
        idx = (i + items.length) % items.length;
        pageChip.textContent = `${idx + 1} / ${items.length}`;
        pageChip.style.display = items.length > 1 ? "" : "none";
        msg.textContent = "Loading…"; msg.style.display = "";
        img.style.visibility = "hidden";
        img.onload = () => {
            natW = img.naturalWidth; natH = img.naturalHeight;
            img.style.width = natW + "px"; img.style.height = natH + "px";
            msg.style.display = "none";
            img.style.visibility = "visible";
            fit();
        };
        img.onerror = () => { msg.textContent = "Could not load the image."; };
        img.src = imageUrl(items[idx]);
    }

    // ── 닫기 ──
    // ── 모니터 전체화면 (기본) ──
    // 전체화면에서 Esc를 누르면 브라우저가 먼저 전체화면을 풀기 때문에,
    // 전체화면이 풀리면 보기 창도 같이 닫음 (Esc 한 번으로 닫히게). ⛶로 창 크기로 바꿀 때는 닫지 않음.
    let closed = false, toWindow = false;
    const isFull = () => document.fullscreenElement === ov;
    const enterFull = () => {
        try {
            const p = ov.requestFullscreen?.({ navigationUI: "hide" });
            p?.catch?.(() => { /* 허락되지 않으면 브라우저 창 크기로 그대로 */ });
        } catch { /* 지원하지 않는 브라우저 */ }
    };
    const onFsChange = () => {
        fsBtn.textContent = isFull() ? "🗗" : "⛶";
        if (!isFull() && !toWindow && wasFull) { close(); return; }
        wasFull = isFull();
        toWindow = false;
        setTimeout(() => (userZoomed ? apply() : (natW && fit())), 50);
    };
    let wasFull = false;
    document.addEventListener("fullscreenchange", onFsChange);
    fsBtn.addEventListener("click", () => {
        if (isFull()) { toWindow = true; document.exitFullscreen?.(); }
        else enterFull();
    });

    const close = () => {
        if (closed) return;
        closed = true;
        document.removeEventListener("fullscreenchange", onFsChange);
        if (isFull()) document.exitFullscreen?.().catch?.(() => {});
        ov.remove();
        document.removeEventListener("keydown", onKey, true);
        window.removeEventListener("resize", onResize);
    };
    xBtn.addEventListener("click", close);

    // ── 키보드: Esc 닫기, ← → 넘기기 (ComfyUI 단축키로 넘어가지 않게) ──
    const onKey = (e) => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); close(); }
        else if (e.key === "ArrowLeft" && items.length > 1) { e.preventDefault(); show(idx - 1); }
        else if (e.key === "ArrowRight" && items.length > 1) { e.preventDefault(); show(idx + 1); }
    };
    document.addEventListener("keydown", onKey, true);
    const onResize = () => (userZoomed ? apply() : (natW && fit()));
    window.addEventListener("resize", onResize);

    // ── 휠: 항상 확대/축소 (Ctrl 없이도), 마우스 위치 기준 ──
    ov.addEventListener("wheel", (e) => {
        e.preventDefault();             // 브라우저 자체 확대·스크롤 막기
        e.stopPropagation();
        if (!natW) return;
        const r = ov.getBoundingClientRect();
        userZoomed = true;
        setScale(scale * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    // ── 이미지를 끌어서 이동 ──
    img.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        img.setPointerCapture?.(e.pointerId);
        img.classList.add("drag");
        const sx = e.clientX, sy = e.clientY, tx0 = tx, ty0 = ty;
        const move = (ev) => { userZoomed = true; tx = tx0 + ev.clientX - sx; ty = ty0 + ev.clientY - sy; apply(); };
        const up = () => {
            img.classList.remove("drag");
            img.removeEventListener("pointermove", move);
            img.removeEventListener("pointerup", up);
            img.removeEventListener("pointercancel", up);
        };
        img.addEventListener("pointermove", move);
        img.addEventListener("pointerup", up);
        img.addEventListener("pointercancel", up);
    });

    // ── 더블클릭: 화면 맞춤 ↔ 100% ──
    img.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        const r = ov.getBoundingClientRect();
        const f = fitScale();
        if (Math.abs(scale - 1) < 0.01 && Math.abs(f - 1) > 0.01) fit();
        else { userZoomed = true; setScale(1, e.clientX - r.left, e.clientY - r.top); }
    });

    // ── 이미지 밖(배경) 클릭 = 닫기 ──
    let downOnBg = false;
    ov.addEventListener("pointerdown", (e) => { downOnBg = e.target === ov; });
    ov.addEventListener("click", (e) => {
        if (downOnBg && e.target === ov) close();
        downOnBg = false;
    });

    enterFull();   // 기본: 모니터 전체화면
    show(startIdx);
}

function makeSuggestedName() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `ComfyUI_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
}

// ── 마지막 저장 위치 기억하기 ─────────────────────────────
// 브라우저 안의 작은 저장소(IndexedDB)에 "마지막으로 저장한 파일"을 기억해 두고,
// 다음 저장 창을 그 파일이 있던 폴더에서 열게 합니다.
// (ComfyUI를 껐다 켜도, 브라우저를 새로고침해도 유지됩니다)
const PICKER_ID = "sy-preview-image";   // 브라우저가 폴더를 기억할 때 쓰는 이름표
const DB_NAME = "sy-preview-image";
const STORE = "handles";
const KEY = "lastSavedFile";

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function loadLastHandle() {
    try {
        const db = await openDB();
        return await new Promise((resolve) => {
            const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
    } catch {
        return null;
    }
}

async function saveLastHandle(handle) {
    try {
        const db = await openDB();
        db.transaction(STORE, "readwrite").objectStore(STORE).put(handle, KEY);
    } catch (err) {
        console.warn("[SYPreviewImage] 마지막 위치 기억 실패", err);
    }
}

async function openSavePicker(suggestedName) {
    const base = {
        id: PICKER_ID,
        suggestedName,
        types: [{ description: "PNG Image", accept: { "image/png": [".png"] } }],
    };
    const last = await loadLastHandle();
    if (last) {
        try {
            // 마지막으로 저장한 파일이 있던 폴더에서 시작
            return await window.showSaveFilePicker({ ...base, startIn: last });
        } catch (err) {
            if (err && err.name === "AbortError") throw err; // 사용자가 취소
            // 그 폴더가 지워졌거나 이동된 경우 → 아래에서 기본 방식으로 다시 열기
        }
    }
    return await window.showSaveFilePicker(base);
}
// ─────────────────────────────────────────────────────────

async function fetchImageBlob(info) {
    if (info.url) {   // 화면에 그려진 이미지 주소에서 바로 가져오기
        const res = await fetch(info.url);
        if (!res.ok) throw new Error(`이미지를 불러오지 못했습니다 (HTTP ${res.status})`);
        return await res.blob();
    }
    const params = new URLSearchParams({
        filename: info.filename,
        subfolder: info.subfolder || "",
        type: info.type || "temp",
    });
    const res = await fetch(api.apiURL(`/view?${params.toString()}`));
    if (!res.ok) throw new Error(`이미지를 불러오지 못했습니다 (HTTP ${res.status})`);
    return await res.blob();
}

async function saveImageAs(node) {
    const info = getCurrentImageInfo(node);
    if (!info) {
        alert("저장할 이미지가 없습니다. 먼저 워크플로를 실행(Queue)해 주세요.");
        return;
    }

    const suggestedName = makeSuggestedName();

    // 방법 1: '다른 이름으로 저장' 창 (Chrome / Edge, localhost 접속일 때)
    if (window.showSaveFilePicker) {
        let handle;
        try {
            // 저장 창을 먼저 띄웁니다 (클릭 직후에 띄워야 브라우저가 허용함)
            handle = await openSavePicker(suggestedName);
        } catch (err) {
            if (err && err.name === "AbortError") return; // 사용자가 '취소' 누름
            console.error("[SYPreviewImage]", err);
            alert("저장 창을 열 수 없습니다: " + err.message);
            return;
        }
        try {
            const blob = await fetchImageBlob(info);
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            await saveLastHandle(handle); // 이번 저장 위치를 기억
        } catch (err) {
            console.error("[SYPreviewImage]", err);
            alert("저장 중 오류가 났습니다: " + err.message);
        }
        return;
    }

    // 방법 2: 저장 창을 지원하지 않는 브라우저 → 일반 다운로드
    try {
        const blob = await fetchImageBlob(info);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = suggestedName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
        console.error("[SYPreviewImage]", err);
        alert("다운로드 중 오류가 났습니다: " + err.message);
    }
}

// 노드 안 미리보기 이미지 더블클릭 → 보기 창
// 새 ComfyUI에서는 미리보기 이미지가 "위젯"이라 노드의 onDblClick까지 오지 않아서,
// 페이지 전체에서 더블클릭을 받아 마우스 아래 노드를 직접 찾습니다.
function isPreviewNode(n) {
    return !!n && (n.type === NODE_NAME || n.comfyClass === NODE_NAME);
}
function onPageDblClick(e) {
    const c = app.canvas;
    if (!c || document.querySelector(".sy-iv")) return;
    let node = null;
    // (가) 새 노드 디자인(Vue 노드): 노드가 HTML 요소 → 이미지 요소를 더블클릭했을 때만
    const vueEl = e.target?.closest?.("[data-node-id]");
    if (vueEl) {
        if (e.target.tagName !== "IMG") return;
        const id = vueEl.getAttribute("data-node-id");
        const g = c.graph ?? app.graph;
        node = g?.getNodeById?.(Number(id)) ?? g?.getNodeById?.(id);
    } else if (e.target === c.canvas) {
        // (나) 기본 캔버스: 마우스 위치의 노드, 제목줄이 아닌 본문일 때만
        const [x, y] = c.convertEventToCanvasOffset?.(e) ?? [];
        if (x === undefined) return;
        const g = c.graph ?? app.graph;
        node = g?.getNodeOnPos?.(x, y, c.visible_nodes);
        if (!node || y - node.pos[1] <= 0 || node.flags?.collapsed) return;
    }
    if (!isPreviewNode(node) || !getCurrentImageInfo(node)) return;
    e.preventDefault();
    e.stopPropagation();
    openViewer(node);
}

app.registerExtension({
    name: "SY.PreviewImage",

    setup() {
        document.addEventListener("dblclick", onPageDblClick, true);
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_NAME) return;

        // (1) 실행이 끝나면 이미지 목록을 기억해 둠
        const origOnExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            origOnExecuted?.apply(this, arguments);
            if (message && message.images) {
                this.__saveImages = message.images;
                this.setDirtyCanvas?.(true, true);
            }
        };

        // (2) 제목줄 오른쪽 위에 버튼 그리기
        const origDraw = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function (ctx) {
            origDraw?.apply(this, arguments);
            if (this.flags && this.flags.collapsed) return;

            const [x, y, w, h] = getButtonRect(this);
            const enabled = !!getCurrentImageInfo(this);

            // View 버튼 (Save 왼쪽)
            const [vx, vy, vw, vh] = getViewButtonRect(this);
            ctx.save();
            ctx.fillStyle = enabled ? "#2b5ea8" : "#444";
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(vx, vy, vw, vh, 4);
            else ctx.rect(vx, vy, vw, vh);
            ctx.fill();
            ctx.fillStyle = enabled ? "#ffffff" : "#888";
            ctx.font = "12px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("View", vx + vw / 2, vy + vh / 2 + 1);
            ctx.restore();

            ctx.save();
            ctx.fillStyle = enabled ? "#2f7d4f" : "#444";
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(x, y, w, h, 4);
            else ctx.rect(x, y, w, h);
            ctx.fill();

            ctx.fillStyle = enabled ? "#ffffff" : "#888";
            ctx.font = "12px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(BTN_LABEL, x + w / 2, y + h / 2 + 1);
            ctx.restore();
        };

        // (3) 버튼 클릭 처리
        const origMouseDown = nodeType.prototype.onMouseDown;
        nodeType.prototype.onMouseDown = function (e, pos) {
            if (!(this.flags && this.flags.collapsed) && pos) {
                const [x, y, w, h] = getButtonRect(this);
                const [px, py] = pos;
                if (px >= x && px <= x + w && py >= y && py <= y + h) {
                    saveImageAs(this);
                    return true; // 노드가 끌려가지 않도록 클릭을 여기서 끝냄
                }
                const [vx, vy, vw, vh] = getViewButtonRect(this);
                if (px >= vx && px <= vx + vw && py >= vy && py <= vy + vh) {
                    openViewer(this);
                    return true;
                }
            }
            return origMouseDown?.apply(this, arguments);
        };

        // (3-2) 노드 안의 미리보기 이미지를 더블클릭하면 보기 창 열기
        const origDbl = nodeType.prototype.onDblClick;
        nodeType.prototype.onDblClick = function (e, pos) {
            // 제목줄(y < 0)이 아닌 본문, 이미지가 있을 때만
            if (pos && pos[1] > 0 && !(this.flags && this.flags.collapsed) && getCurrentImageInfo(this)) {
                openViewer(this);
                return true;
            }
            return origDbl?.apply(this, arguments);
        };

        // (4) 예비 수단: 노드 우클릭 메뉴에 'Save image as...' 추가
        const origMenu = nodeType.prototype.getExtraMenuOptions;
        nodeType.prototype.getExtraMenuOptions = function (canvas, options) {
            const r = origMenu?.apply(this, arguments);
            options.unshift({
                content: "🔍 View image",
                disabled: !getCurrentImageInfo(this),
                callback: () => openViewer(this),
            }, {
                content: "💾 Save image as...",
                disabled: !getCurrentImageInfo(this),
                callback: () => saveImageAs(this),
            });
            return r;
        };
    },
});
