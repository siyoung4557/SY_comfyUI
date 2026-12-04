// SY Random Prompt — 화면(브라우저) 쪽
//  - 세트 목록 (번호 / title 한 줄 / 가중치 칸 / 확률 % / ⋮ 메뉴 / prompt 스크롤)
//  - 뽑힐 확률 = 그 세트의 가중치 ÷ 전체 가중치 합 (0 = 절대 안 뽑힘)
//  - ⋮ 메뉴: Copy Prompt / Edit / ▲ / ▼ / Delete, 떠 있는 Add/Edit 창, 제목줄 🔍 검색
// SY Prompt List와 같은 구조이고, 규칙은 random_prompt_logic.js에 있습니다.

import { app } from "../../scripts/app.js";
import * as L from "./random_prompt_logic.js";

const NODE_NAME = "SYRandomPrompt";
const WIDGET_TYPE = "SY_RANDOM_PROMPT";

// ───────────────────────── 스타일 ─────────────────────────
const CSS = `
.sy-pl-root { display:flex; flex-direction:column; gap:6px; width:100%; max-width:none; height:100%;
  flex:1 1 auto; align-self:stretch;
  box-sizing:border-box; padding:4px 2px; font-family:sans-serif; font-size:12px;
  color:var(--input-text, #ddd); }
.sy-pl-list { flex:1 1 auto; min-height:0; width:100%; overflow-y:auto; display:flex; flex-direction:column; gap:6px; }
.sy-pl-empty { flex:1; white-space:pre-line; display:flex; align-items:center; justify-content:center; color:#d1d5db;
  background:rgba(0,0,0,.45); border:1px dashed rgba(255,255,255,.3); border-radius:6px; padding:12px; text-align:center; }
.sy-pl-item { flex:0 0 auto; width:100%; box-sizing:border-box; display:flex; gap:6px; align-items:stretch; }
.sy-pl-side { flex:0 0 auto; align-self:flex-start; display:flex; flex-direction:column; align-items:center; gap:3px;
  padding:6px 0 7px; width:24px; border-radius:6px; background:rgba(0,0,0,.6); border:1px solid rgba(255,255,255,.12); }
.sy-pl-radio { margin:0; cursor:pointer; accent-color:#3b82f6; }
.sy-pl-num { font-size:10px; color:#d1d5db; font-variant-numeric:tabular-nums; }
.sy-pl-item.selected .sy-pl-num { color:#60a5fa; font-weight:bold; }
/* 랜덤 후보 체크 (randomize일 때만 결과에 영향, fixed에서도 똑같이 보이고 선택 가능) */
.sy-pl-pick { width:15px; height:15px; margin-top:3px; padding:0; box-sizing:border-box; cursor:pointer;
  border-radius:4px; border:1.5px solid rgba(255,255,255,.7); background:#151515;
  color:#fff; font-size:11px; line-height:12px; font-weight:bold; text-align:center; }
.sy-pl-pick:hover { border-color:#60a5fa; }
.sy-pl-pick.on { background:#3b82f6; border-color:#93c5fd; }
.sy-pl-card { flex:1; min-width:0; display:flex; flex-direction:column;
  background:var(--comfy-input-bg, #222); border:1px solid var(--border-color, #444); border-radius:6px; }
.sy-pl-item.selected .sy-pl-card { border-color:#3b82f6; box-shadow:0 0 0 1px #3b82f6 inset; }
.sy-pl-head { display:flex; align-items:center; gap:4px; padding:4px 4px 4px 8px;
  border-bottom:1px solid var(--border-color, #444); }
.sy-pl-title { flex:1; min-width:0; font-weight:bold; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.sy-pl-kebab { flex:0 0 auto; width:22px; height:22px; border:none; background:transparent; color:inherit;
  cursor:pointer; border-radius:4px; font-size:16px; line-height:1; }
.sy-pl-kebab:hover { background:rgba(255,255,255,.1); }
.sy-pl-body { flex:1; min-height:0; overflow-y:auto; padding:6px 8px; white-space:pre-wrap; word-break:break-word; opacity:.9; }
.sy-pl-addrow { flex:0 0 auto; display:flex; gap:6px; width:100%; }
.sy-pl-bulk { flex:0 0 auto; padding:6px 10px; cursor:pointer; border-radius:6px; color:#e5e7eb; font-size:12px;
  background:rgba(0,0,0,.65); border:1px solid rgba(255,255,255,.3); white-space:nowrap; }
.sy-pl-bulk:hover { border-color:#60a5fa; }
.sy-pl-bulk:disabled { color:rgba(229,231,235,.4); border-color:rgba(255,255,255,.12); cursor:default; }
.sy-pl-add { flex:1 1 auto; min-width:0; box-sizing:border-box; padding:6px; cursor:pointer; border-radius:6px; color:#e5e7eb;
  background:rgba(0,0,0,.65); border:1px dashed rgba(255,255,255,.35); }
.sy-pl-add:hover { border-color:#60a5fa; }

.sy-pl-menu { position:fixed; z-index:10001; min-width:120px; padding:4px; border-radius:6px;
  background:var(--comfy-menu-bg, #2b2b2b); border:1px solid var(--border-color, #555);
  box-shadow:0 6px 20px rgba(0,0,0,.4); font-family:sans-serif; font-size:13px; color:var(--fg-color, #ddd); }
.sy-pl-menu button { display:block; width:100%; text-align:left; padding:6px 10px; border:none; border-radius:4px;
  background:transparent; color:inherit; cursor:pointer; }
.sy-pl-menu button:hover { background:rgba(255,255,255,.1); }
.sy-pl-menu button.danger { color:#f87171; }
.sy-pl-menu button:disabled { opacity:.3; cursor:default; background:transparent; }

.sy-pl-overlay { position:fixed; inset:0; z-index:10004; background:rgba(0,0,0,.5);
  display:flex; align-items:center; justify-content:center; font-family:sans-serif; }
.sy-pl-dialog { width:min(560px, 92vw); max-height:88vh; display:flex; flex-direction:column; gap:10px;
  padding:16px; border-radius:10px; background:var(--comfy-menu-bg, #2b2b2b); color:var(--fg-color, #ddd);
  border:1px solid var(--border-color, #555); box-shadow:0 10px 40px rgba(0,0,0,.5); font-size:13px; }
.sy-pl-dialog.small { width:min(340px, 92vw); }
.sy-pl-dhead { display:flex; align-items:center; }
/* 떠 있는 창 (Add/Edit): 배경을 막지 않음, 제목줄을 끌어 이동, 항상 위 */
.sy-pl-floatwrap { position:fixed; left:0; top:0; z-index:10003; }
.sy-pl-dialog.floating { position:relative; margin:0; font-family:sans-serif; }
.sy-pl-dialog.floating .sy-pl-dhead { cursor:move; user-select:none; margin:-6px -6px 0; padding:6px 6px 0; }
.sy-pl-dialog.floating .sy-pl-dhead button { cursor:pointer; }
.sy-pl-dhead h3 { flex:1; margin:0; font-size:15px; }
.sy-pl-x { border:none; background:transparent; color:inherit; font-size:18px; cursor:pointer; }
.sy-pl-dialog label { opacity:.75; font-size:12px; }
.sy-pl-dialog input, .sy-pl-dialog textarea { width:100%; box-sizing:border-box; padding:8px; border-radius:6px;
  color:var(--input-text, #ddd); background:var(--comfy-input-bg, #1e1e1e); border:1px solid var(--border-color, #555);
  font-family:inherit; font-size:13px; }
.sy-pl-dialog textarea { min-height:220px; resize:vertical; }
/* 편집 창: 오른쪽 아래 모서리를 끌어 크기 조절, Prompt 칸이 남는 공간을 채움 */
.sy-pl-dialog.resizable { resize:both; overflow:hidden; min-width:320px; min-height:300px;
  max-width:96vw; max-height:96vh; }
.sy-pl-dialog.resizable textarea { flex:1 1 220px; min-height:120px; resize:none; }
.sy-pl-hit { color:#60a5fa; font-weight:bold; }
/* 수정 창 Prompt 안 검색 표시: 입력칸 뒤에 같은 글자를 겹쳐 그리고, 일치 부분만 파란색 */
.sy-pl-hlwrap { position:relative; display:flex; flex:1 1 220px; min-height:120px; }
.sy-pl-hlwrap textarea { position:relative; z-index:1; flex:1 1 auto; min-height:0; height:auto; margin:0;
  line-height:1.45; resize:none; }
.sy-pl-hl { display:none; position:absolute; inset:0; z-index:0; margin:0; box-sizing:border-box; pointer-events:none;
  padding:8px; border:1px solid transparent; border-radius:6px; overflow-y:scroll; overflow-x:hidden;
  white-space:pre-wrap; overflow-wrap:break-word; word-wrap:break-word; line-height:1.45;
  font-family:inherit; font-size:13px; color:var(--input-text, #ddd); background:var(--comfy-input-bg, #1e1e1e); }
.sy-pl-hl .sy-pl-hit { font-weight:inherit; color:#60a5fa; background:rgba(96,165,250,.22); border-radius:2px; }
.sy-pl-hlwrap.on .sy-pl-hl { display:block; }
.sy-pl-hlwrap.on textarea { color:transparent; caret-color:var(--input-text, #ddd); background:transparent; overflow-y:scroll; }
.sy-pl-dsearch { border:none; background:transparent; color:inherit; cursor:pointer; width:28px; height:26px;
  border-radius:6px; display:flex; align-items:center; justify-content:center; margin-right:4px; }
.sy-pl-dsearch:hover { background:rgba(255,255,255,.1); }
.sy-pl-dsearch.on { background:#3b82f6; color:#fff; }
.sy-pl-toast { position:fixed; left:50%; bottom:40px; transform:translateX(-50%); z-index:10003; padding:8px 16px;
  border-radius:8px; background:#111; color:#fff; border:1px solid #3b82f6; font:13px sans-serif;
  box-shadow:0 6px 20px rgba(0,0,0,.4); pointer-events:none; }
.sy-pl-search-row { display:flex; gap:8px; }
.sy-pl-foot { display:flex; justify-content:flex-end; gap:8px; }
.sy-pl-btn { padding:7px 16px; border-radius:6px; cursor:pointer; color:inherit;
  border:1px solid var(--border-color, #555); background:transparent; }
.sy-pl-btn.primary { background:#3b82f6; border-color:#3b82f6; color:#fff; }
.sy-pl-btn.danger { background:#dc2626; border-color:#dc2626; color:#fff; }
.sy-pl-btn:disabled { opacity:.4; cursor:default; }
`;

const CSS_RP = `
/* 가중치 칸 + 확률 % (SY Random Prompt) */
.sy-rp-weight { min-width:40px; height:20px; box-sizing:border-box; padding:0 7px; text-align:center; font-size:11px;
  font-weight:bold; cursor:pointer; color:#e5e7eb; background:#151515; border:1px solid rgba(255,255,255,.35); border-radius:4px;
  font-variant-numeric:tabular-nums; }
.sy-rp-weight:hover { border-color:#60a5fa; color:#fff; }
/* 가중치 입력 창 */
.sy-rp-wdlg .sy-rp-step { display:flex; align-items:center; gap:8px; }
.sy-rp-wdlg .sy-rp-step input { flex:1; min-width:0; text-align:center; font-size:20px; font-weight:bold; padding:8px; }
.sy-rp-wdlg .sy-rp-step input { -moz-appearance:textfield; appearance:textfield; }
.sy-rp-wdlg .sy-rp-step input::-webkit-inner-spin-button, .sy-rp-wdlg .sy-rp-step input::-webkit-outer-spin-button { -webkit-appearance:none; margin:0; }
.sy-rp-wdlg .sy-rp-pm { width:44px; height:42px; font-size:20px; cursor:pointer; border-radius:6px; color:inherit;
  border:1px solid var(--border-color,#555); background:rgba(0,0,0,.3); }
.sy-rp-wdlg .sy-rp-pm:hover { border-color:#60a5fa; }
.sy-rp-wdlg .sy-rp-quick { display:grid; grid-template-columns:repeat(5, 1fr); gap:6px; }
.sy-rp-wdlg .sy-rp-quick button { padding:6px 0; cursor:pointer; border-radius:6px; color:inherit; font-size:13px;
  border:1px solid var(--border-color,#555); background:transparent; }
.sy-rp-wdlg .sy-rp-quick button:hover, .sy-rp-wdlg .sy-rp-quick button.on { border-color:#3b82f6; background:rgba(59,130,246,.2); }
.sy-rp-wdlg .sy-rp-prev { text-align:center; font-size:13px; color:#cbd5e1; }
.sy-rp-wdlg .sy-rp-prev b { color:#93c5fd; }
.sy-rp-pct { flex:0 0 auto; min-width:38px; text-align:right; font-size:11px; font-weight:bold; color:#93c5fd;
  font-variant-numeric:tabular-nums; }
.sy-rp-pct.zero { color:#6b7280; font-weight:normal; }
.sy-pl-item.zero .sy-pl-card { opacity:.55; }
.sy-pl-item.picked .sy-pl-card { border-color:#3b82f6; box-shadow:0 0 0 1px #3b82f6 inset; }
.sy-pl-item.picked .sy-pl-num { color:#60a5fa; font-weight:bold; }
.sy-rp-warn { flex:0 0 auto; padding:5px 8px; border-radius:6px; font-size:11px; color:#fde68a;
  background:rgba(120,80,0,.55); border:1px solid rgba(251,191,36,.5); }
.sy-rp-wlabel { display:flex; align-items:center; gap:8px; }
.sy-rp-wlabel input { width:90px !important; }
`;

export function injectCSS() {
    if (document.getElementById("sy-random-prompt-css")) return;
    const style = document.createElement("style");
    style.id = "sy-random-prompt-css";
    style.textContent = CSS + CSS_RP;
    document.head.appendChild(style);
}

export function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

// 스크롤 가능한 영역 안에서는 마우스 휠이 캔버스 확대/축소로 넘어가지 않게 함
export function keepWheelInside(root) {
    root.addEventListener("wheel", (e) => {
        let t = e.target;
        while (t && t !== root.parentElement) {
            if (t.scrollHeight > t.clientHeight + 1) {
                const canDown = e.deltaY > 0 && t.scrollTop + t.clientHeight < t.scrollHeight - 1;
                const canUp = e.deltaY < 0 && t.scrollTop > 0;
                if (canDown || canUp) { e.stopPropagation(); return; }
            }
            t = t.parentElement;
        }
    }, { passive: true });
}

// ───────────────────────── 팝업들 ─────────────────────────
// 메뉴 밖 클릭을 감지하는 함수 (메뉴를 새로 열거나 닫을 때 같이 정리)
let menuOutside = null;

function closeMenus() {
    document.querySelectorAll(".sy-pl-menu").forEach((m) => m.remove());
    if (menuOutside) { document.removeEventListener("pointerdown", menuOutside, true); menuOutside = null; }
}

// entries: { label, action, danger, disabled, keepOpen }
//  keepOpen = 눌러도 메뉴를 닫지 않음 (▲ ▼처럼 여러 번 누르는 항목)
function showMenu(anchor, entries) {
    closeMenus();
    const menu = el("div", "sy-pl-menu");
    for (const en of entries) {
        const b = el("button", en.danger ? "danger" : "", en.label);
        b.disabled = !!en.disabled;
        b.addEventListener("click", (e) => {
            e.stopPropagation();
            if (b.disabled) return;
            if (!en.keepOpen) closeMenus();
            en.action();
        });
        menu.appendChild(b);
    }
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let left = r.right - mw, top = r.bottom + 4;
    if (top + mh > window.innerHeight - 8) top = r.top - mh - 4;
    menu.style.left = Math.max(8, left) + "px";
    menu.style.top = Math.max(8, top) + "px";
    // 메뉴는 항상 버튼을 누른 "뒤"에 열리므로 바로 감지를 시작해도 안전
    menuOutside = (e) => { if (!menu.contains(e.target)) closeMenus(); };
    document.addEventListener("pointerdown", menuOutside, true);
    return menu;
}

// 공통 창 틀. 바깥 클릭으로는 닫히지 않음 (X / Cancel / Esc로만 닫힘)
function openDialog({ title, small, resizable }) {
    const overlay = el("div", "sy-pl-overlay");
    const box = el("div", "sy-pl-dialog" + (small ? " small" : "") + (resizable ? " resizable" : ""));
    const head = el("div", "sy-pl-dhead");
    head.appendChild(el("h3", "", title));
    const x = el("button", "sy-pl-x", "✕");
    head.appendChild(x);
    box.appendChild(head);
    overlay.appendChild(box);

    // Esc: 창이 키보드 초점을 받기 전에 눌러도 닫히도록 문서 전체에서 받음 (맨 위 창만)
    const onEsc = (e) => {
        if (e.key !== "Escape") return;
        const all = document.querySelectorAll(".sy-pl-overlay");
        if (all[all.length - 1] !== overlay) return;
        e.stopPropagation();
        e.preventDefault();
        close();
    };
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onEsc, true); };
    x.addEventListener("click", close);
    // 입력 중 키가 ComfyUI 단축키(Delete=노드 삭제 등)로 넘어가지 않게 막음
    overlay.addEventListener("keydown", (e) => e.stopPropagation());
    overlay.addEventListener("keyup", (e) => e.stopPropagation());
    document.addEventListener("keydown", onEsc, true);
    document.body.appendChild(overlay);
    return { box, close };
}

export function showToast(text) {
    const t = el("div", "sy-pl-toast", text);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1500);
}

// 클립보드 복사 (localhost가 아니면 막힐 수 있어서 예비 방식도 사용)
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch { ok = false; }
        ta.remove();
        return ok;
    }
}

const SEARCH_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.5" y1="15.5" x2="21" y2="21"/></svg>';

// 떠 있는 창: 배경(캔버스)을 막지 않고, 제목줄을 끌어 옮길 수 있음
// 캔버스를 마우스 휠로 확대하면 창도 같이 커짐 (기본 크기보다 작아지지는 않고, 화면보다 커지지도 않음)
const MAX_ZOOM = 3;

function canvasScale() {
    const sc = app.canvas?.ds?.scale;
    return typeof sc === "number" && sc > 0 ? sc : 1;
}

function openFloating({ title }) {
    // wrap: 화면 위치 담당 (확대 안 함) / box: 실제 창 (확대 적용)
    const wrap = el("div", "sy-pl-floatwrap");
    const box = el("div", "sy-pl-dialog resizable floating");
    const head = el("div", "sy-pl-dhead");
    head.appendChild(el("h3", "", title));
    const x = el("button", "sy-pl-x", "✕");
    head.appendChild(x);
    box.appendChild(head);
    wrap.appendChild(box);
    document.body.appendChild(wrap);

    const place = (left, top) => {
        const r = box.getBoundingClientRect();
        const nx = Math.min(Math.max(left, 40 - r.width), window.innerWidth - 40);
        const ny = Math.min(Math.max(top, 0), window.innerHeight - 30);
        wrap.style.left = nx + "px";
        wrap.style.top = ny + "px";
    };
    const center = () => {
        const r = box.getBoundingClientRect();
        place(Math.max(8, Math.round((window.innerWidth - r.width) / 2)),
              Math.max(8, Math.round((window.innerHeight - r.height) / 2)));
    };

    // ── 캔버스 확대 따라가기 ──
    let zoom = 1, raf = 0;
    const applyZoom = () => {
        const before = box.getBoundingClientRect();                  // 지금 보이는 크기
        const cx = before.left + before.width / 2, cy = before.top + before.height / 2;
        const natW = before.width / zoom, natH = before.height / zoom; // 확대 전 크기
        const fit = Math.min(window.innerWidth / (natW + 16), window.innerHeight / (natH + 16));
        const z = Math.max(1, Math.min(canvasScale(), MAX_ZOOM, fit));
        if (Math.abs(z - zoom) < 0.01) return;
        zoom = z;
        box.style.zoom = String(z);
        const after = box.getBoundingClientRect();
        place(cx - after.width / 2, cy - after.height / 2);           // 창 가운데 기준으로 커짐
    };
    let lastScale = null;
    const loop = () => {
        const sc = canvasScale();
        if (sc !== lastScale) { lastScale = sc; applyZoom(); }
        raf = requestAnimationFrame(loop);
    };

    // 제목줄 끌어서 이동 (버튼 위에서는 이동하지 않음)
    head.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest("button")) return;
        e.preventDefault();
        const startX = e.clientX, startY = e.clientY;
        const l0 = parseFloat(wrap.style.left) || 0, t0 = parseFloat(wrap.style.top) || 0;
        const move = (ev) => place(l0 + ev.clientX - startX, t0 + ev.clientY - startY);
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
    });

    const close = () => { cancelAnimationFrame(raf); wrap.remove(); };
    x.addEventListener("click", close);
    // 창 안에서 누른 키는 ComfyUI 단축키로 넘어가지 않게 (창 밖은 평소대로)
    box.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") close();
    });
    box.addEventListener("keyup", (e) => e.stopPropagation());

    center();
    // 확대 따라가기는 내용이 다 들어간 뒤 시작
    const start = () => { center(); lastScale = null; loop(); };
    return { box, close, start };
}

// Add / Edit 창은 한 번에 하나만
let openEditorWin = null;

// Add / Edit 창: 처음 값에서 하나라도 바뀌면 Save 활성화
function openEditor({ heading, title, prompt, weight, onSave }) {
    if (openEditorWin && document.body.contains(openEditorWin.box)) {
        if (openEditorWin.isDirty()) {
            // 고치던 내용이 있으면 그 창을 지키고 알려줌
            openEditorWin.box.animate?.([{ transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }], { duration: 200 });
            showToast("Save or cancel the open window first.");
            return;
        }
        openEditorWin.close();   // 바뀐 게 없으면 새 창으로 바꿈
    }
    const { box, close: closeBox, start } = openFloating({ title: heading });
    const close = () => { closeBox(); if (openEditorWin?.box === box) openEditorWin = null; };
    box.querySelector(".sy-pl-x").addEventListener("click", close);
    const origTitle = title ?? "", origPrompt = prompt ?? "";

    box.appendChild(el("label", "", "Title"));
    const ti = el("input");
    ti.type = "text";
    ti.value = origTitle;
    ti.placeholder = "비워두면 자동으로 'Prompt N'";
    box.appendChild(ti);

    // 가중치 (뽑힐 확률 = 가중치 ÷ 전체 합, 0 = 안 뽑힘)
    const origWeight = String(L.cleanWeight(weight ?? L.DEFAULT_WEIGHT));
    const wrow = el("div", "sy-rp-wlabel");
    wrow.appendChild(el("label", "", "Weight"));
    const wi = el("input");
    wi.type = "number"; wi.min = "0"; wi.step = "0.1"; wi.value = origWeight;
    wrow.appendChild(wi);
    wrow.appendChild(el("label", "", "0 = never picked"));
    box.appendChild(wrow);

    box.appendChild(el("label", "", "Prompt"));
    const wrap = el("div", "sy-pl-hlwrap");
    const hl = el("div", "sy-pl-hl");          // 뒤에 깔리는 표시용 글자
    const pa = el("textarea");
    pa.value = origPrompt;
    pa.spellcheck = false;
    wrap.append(hl, pa);
    box.appendChild(wrap);

    // Prompt 안 검색 (창을 닫으면 사라짐)
    let term = "";
    const head = box.querySelector(".sy-pl-dhead");
    const sbtn = el("button", "sy-pl-dsearch");
    sbtn.innerHTML = SEARCH_SVG;
    sbtn.title = "Search in prompt";
    head.insertBefore(sbtn, head.querySelector(".sy-pl-x"));
    const paintHL = () => {
        wrap.classList.toggle("on", term.length > 0);
        sbtn.classList.toggle("on", term.length > 0);
        if (!term) { hl.replaceChildren(); return; }
        fillHighlighted(hl, pa.value + "\n", term);   // 마지막 줄바꿈 높이까지 맞춤
        hl.scrollTop = pa.scrollTop;
    };
    pa.addEventListener("input", paintHL);
    pa.addEventListener("scroll", () => { hl.scrollTop = pa.scrollTop; });
    new ResizeObserver(() => { if (term) paintHL(); }).observe(pa);
    sbtn.addEventListener("click", () => openSearch(term, (t) => { term = t; paintHL(); pa.focus(); }));

    const foot = el("div", "sy-pl-foot");
    const cancel = el("button", "sy-pl-btn", "Cancel");
    const save = el("button", "sy-pl-btn primary", "Save");
    foot.append(cancel, save);
    box.appendChild(foot);

    const curWeight = () => String(L.cleanWeight(wi.value === "" ? L.DEFAULT_WEIGHT : wi.value));
    const refresh = () => {
        save.disabled = ti.value === origTitle && pa.value === origPrompt && curWeight() === origWeight;
    };
    ti.addEventListener("input", refresh);
    pa.addEventListener("input", refresh);
    wi.addEventListener("input", refresh);
    refresh();

    cancel.addEventListener("click", close);
    save.addEventListener("click", () => {
        if (save.disabled) return;
        onSave(ti.value, pa.value, Number(curWeight()));
        close();
    });
    openEditorWin = { box, close, isDirty: () => !save.disabled };
    start();   // 가운데 배치 + 캔버스 확대 따라가기 시작
    setTimeout(() => (origTitle ? pa : ti).focus(), 0);
}

// 가중치 입력 창: 숫자 입력 / − + 버튼 / 빠른 선택 / 바뀔 확률 미리 보기
export function openWeightDialog({ title, weight, preview, current, onOk }) {
    const { box, close } = openDialog({ title: `Weight · ${title}`, small: true });
    box.classList.add("sy-rp-wdlg");

    const step = el("div", "sy-rp-step");
    const minus = el("button", "sy-rp-pm", "−");
    const input = el("input");
    input.type = "number"; input.min = "0"; input.step = "0.1";
    input.value = String(L.cleanWeight(weight));
    const plus = el("button", "sy-rp-pm", "+");
    step.append(minus, input, plus);

    const quick = el("div", "sy-rp-quick");
    const QUICK = [0, 1, 3, 5, 10, 30, 50, 70, 90, 100];
    const qBtns = QUICK.map((q) => {
        const b = el("button", "", String(q));
        b.addEventListener("click", () => { input.value = String(q); update(); input.focus(); });
        quick.appendChild(b);
        return b;
    });

    const prev = el("div", "sy-rp-prev");
    const hint = el("div", "", "0 = never picked · Enter = OK");
    hint.style.cssText = "text-align:center;font-size:11px;opacity:.6;";
    const foot = el("div", "sy-pl-foot");
    const cancel = el("button", "sy-pl-btn", "Cancel");
    const ok = el("button", "sy-pl-btn primary", "OK");
    foot.append(cancel, ok);
    box.append(step, quick, prev, hint, foot);

    const value = () => L.cleanWeight(input.value === "" ? 0 : input.value);
    function update() {
        const w = value();
        const before = L.formatChance(current());
        const after = L.formatChance(preview(w));
        prev.innerHTML = "";
        prev.append("Chance: ", Object.assign(document.createElement("span"), { textContent: before }),
            " → ", Object.assign(document.createElement("b"), { textContent: after }));
        qBtns.forEach((b, k) => b.classList.toggle("on", QUICK[k] === w));
    }
    const bump = (d) => { input.value = String(Math.max(0, Math.round((value() + d) * 1000) / 1000)); update(); input.focus(); };
    minus.addEventListener("click", () => bump(-1));
    plus.addEventListener("click", () => bump(+1));
    input.addEventListener("input", update);
    const done = () => { onOk(value()); close(); };
    ok.addEventListener("click", done);
    cancel.addEventListener("click", close);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") done(); });
    update();
    setTimeout(() => { input.focus(); input.select(); }, 0);
}

// 가중치 전체 리셋 확인 창
export function openConfirmReset(onReset) {
    const { box, close } = openDialog({ title: "Reset weights", small: true });
    box.appendChild(el("div", "", "Reset all weights to 1?"));
    const sub = el("div", "", "Every prompt will have an equal chance.");
    sub.style.cssText = "font-size:12px;opacity:.65;";
    box.appendChild(sub);
    const foot = el("div", "sy-pl-foot");
    const cancel = el("button", "sy-pl-btn", "Cancel");
    const ok = el("button", "sy-pl-btn primary", "Reset");
    foot.append(cancel, ok);
    box.appendChild(foot);
    cancel.addEventListener("click", close);
    ok.addEventListener("click", () => { onReset(); close(); });
    setTimeout(() => cancel.focus(), 0);
}

function openConfirmDelete(onDelete) {
    const { box, close } = openDialog({ title: "Delete", small: true });
    box.appendChild(el("div", "", "Delete this prompt?"));
    const foot = el("div", "sy-pl-foot");
    const cancel = el("button", "sy-pl-btn", "Cancel");
    const del = el("button", "sy-pl-btn danger", "Delete");
    foot.append(cancel, del);
    box.appendChild(foot);
    cancel.addEventListener("click", close);
    del.addEventListener("click", () => { onDelete(); close(); });
    setTimeout(() => cancel.focus(), 0);
}

// 검색 창: Search(또는 Enter) → 검색어 적용, Clear → 검색 해제
function openSearch(current, onApply) {
    const { box, close } = openDialog({ title: "Search", small: true });
    const input = el("input");
    input.type = "text";
    input.value = current || "";
    input.placeholder = "검색어 (대소문자 구분 안 함)";
    box.appendChild(input);
    const foot = el("div", "sy-pl-foot");
    const clear = el("button", "sy-pl-btn", "Clear");
    const go = el("button", "sy-pl-btn primary", "Search");
    foot.append(clear, go);
    box.appendChild(foot);
    const apply = (term) => { onApply(term.trim()); close(); };
    go.addEventListener("click", () => apply(input.value));
    clear.addEventListener("click", () => apply(""));
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") apply(input.value); });
    setTimeout(() => { input.focus(); input.select(); }, 0);
}

// 글자 안에서 검색어와 같은 부분을 파란색으로 (대소문자 구분 안 함)
function fillHighlighted(target, text, term) {
    target.replaceChildren();
    if (!term) { target.textContent = text; return; }
    const lower = text.toLowerCase(), t = term.toLowerCase();
    let pos = 0;
    while (true) {
        const hit = lower.indexOf(t, pos);
        if (hit < 0) break;
        if (hit > pos) target.appendChild(document.createTextNode(text.slice(pos, hit)));
        target.appendChild(el("span", "sy-pl-hit", text.slice(hit, hit + t.length)));
        pos = hit + t.length;
    }
    if (pos < text.length) target.appendChild(document.createTextNode(text.slice(pos)));
}


// ───────────────────────── 노드 안 화면 ─────────────────────────
function createRandomPromptWidget(node, inputName) {
    injectCSS();
    let state = L.emptyState();
    let searchTerm = "";   // 임시 (워크플로에 저장되지 않음)
    let picked = -1;       // 마지막 실행에서 뽑힌 세트 (화면 표시용)

    const root = el("div", "sy-pl-root");
    const list = el("div", "sy-pl-list");
    const warn = el("div", "sy-rp-warn", "All weights are 0 — every prompt has an equal chance.");
    const addBtn = el("button", "sy-pl-add", "+ Add Prompt");
    const resetBtn = el("button", "sy-pl-bulk", "↺ All weights = 1");
    resetBtn.title = "Reset every weight to 1 (equal chance)";
    const addRow = el("div", "sy-pl-addrow");
    addRow.append(addBtn, resetBtn);
    root.append(list, warn, addRow);
    keepWheelInside(root);
    root.addEventListener("keydown", (e) => e.stopPropagation());

    const changed = () => {
        render();
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
    };
    const act = (fn) => { fn(); changed(); };

    // %만 다시 계산 (가중치 칸에 입력하는 동안 칸이 다시 그려지지 않게)
    let pctEls = [];
    function updatePercents() {
        const { list: ch, allZero } = L.chances(state.items);
        pctEls.forEach((p, i) => {
            const z = !allZero && L.cleanWeight(state.items[i].weight) === 0;
            p.textContent = L.formatChance(ch[i] ?? 0);
            p.classList.toggle("zero", z);
            p.closest(".sy-pl-item")?.classList.toggle("zero", z);
        });
        warn.style.display = allZero ? "" : "none";
    }

    // ⋮ 메뉴. ▲ ▼는 눌러도 메뉴가 닫히지 않고, 옮겨진 세트를 따라감 (끝에 닿으면 흐리게)
    function openItemMenu(i, kebab) {
        const it = state.items[i];
        if (!it) return;
        const n = state.items.length;
        const move = (dir) => {
            const j = i + dir;
            act(() => {
                L.moveItem(state, i, dir);
                if (picked === i) picked = j; else if (picked === j) picked = i;
            });
            const k = list.querySelectorAll(".sy-pl-kebab")[j];
            k?.closest(".sy-pl-item")?.scrollIntoView?.({ block: "nearest" });
            if (k) openItemMenu(j, k);
        };
        showMenu(kebab, [
            { label: "Copy Prompt", action: async () => {
                const ok = await copyText(it.prompt);
                showToast(ok ? "Copied" : "Copy failed");
            } },
            { label: "Edit", action: () => openEditor({
                heading: "Edit Prompt", title: it.title, prompt: it.prompt, weight: it.weight,
                onSave: (t, p, w) => act(() => L.editItem(state, i, t, p, w)),
            }) },
            { label: "▲", keepOpen: true, disabled: i === 0, action: () => move(-1) },
            { label: "▼", keepOpen: true, disabled: i === n - 1, action: () => move(+1) },
            { label: "Delete", danger: true, action: () => openConfirmDelete(() => act(() => {
                L.deleteItem(state, i);
                if (picked === i) picked = -1; else if (picked > i) picked -= 1;
            })) },
        ]);
    }

    function render() {
        list.replaceChildren();
        pctEls = [];
        const n = state.items.length;
        if (n === 0) {
            list.appendChild(el("div", "sy-pl-empty", "아직 프롬프트가 없습니다.\n아래 + Add Prompt를 눌러 추가하세요."));
        }
        state.items.forEach((it, i) => {
            const row = el("div", "sy-pl-item" + (i === picked ? " picked" : ""));
            const side = el("div", "sy-pl-side");
            side.append(el("div", "sy-pl-num", String(i).padStart(2, "0")));

            const card = el("div", "sy-pl-card");
            const head = el("div", "sy-pl-head");
            const title = el("div", "sy-pl-title");
            fillHighlighted(title, it.title, searchTerm);
            title.title = it.title;

            // 가중치 버튼 (누르면 가중치 입력 창) + %
            const wIn = el("button", "sy-rp-weight", String(it.weight));
            wIn.title = "Click to change weight (chance = weight ÷ total, 0 = never picked)";
            wIn.addEventListener("click", (e) => {
                e.stopPropagation();
                openWeightDialog({
                    title: it.title,
                    weight: it.weight,
                    preview: (w) => {     // 이 값으로 바꾸면 확률이 몇 %가 되는지
                        const tmp = state.items.map((x, k) => ({ weight: k === i ? w : x.weight }));
                        const { list: ch } = L.chances(tmp);
                        return ch[i] ?? 0;
                    },
                    current: () => L.chances(state.items).list[i] ?? 0,
                    onOk: (w) => act(() => L.setWeight(state, i, w)),
                });
            });
            const pct = el("span", "sy-rp-pct");
            pctEls.push(pct);

            const kebab = el("button", "sy-pl-kebab", "⋮");
            kebab.title = "Menu";
            kebab.addEventListener("click", (e) => { e.stopPropagation(); openItemMenu(i, kebab); });
            head.append(title, wIn, pct, kebab);

            const body = el("div", "sy-pl-body");
            fillHighlighted(body, it.prompt, searchTerm);
            card.append(head, body);
            row.append(side, card);
            list.appendChild(row);
        });
        resetBtn.disabled = n === 0 || state.items.every((x) => x.weight === L.DEFAULT_WEIGHT);
        updatePercents();
        layout();
    }

    // 내용 양에 맞춰 세트 높이 나누기
    function layout() {
        const rows = [...list.querySelectorAll(".sy-pl-item")];
        if (rows.length === 0 || list.clientHeight === 0) return;
        rows.forEach((r) => { r.style.flex = "0 0 auto"; r.style.height = "auto"; });
        const natural = rows.map((r) => Math.ceil(r.offsetHeight));
        const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
        const total = list.clientHeight - gap * (rows.length - 1);
        const heights = L.allocateHeights(natural, total, 72);
        rows.forEach((r, i) => { r.style.flex = `0 0 ${heights[i]}px`; r.style.height = heights[i] + "px"; });
    }
    let rafId = 0, lastSize = "";
    new ResizeObserver(() => {
        const size = list.clientWidth + "x" + list.clientHeight;
        if (size === lastSize) return;
        lastSize = size;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(layout);
    }).observe(list);

    resetBtn.addEventListener("click", () => openConfirmReset(() => act(() => L.resetWeights(state))));

    addBtn.addEventListener("click", () => openEditor({
        heading: "Add Prompt", title: "", prompt: "", weight: L.DEFAULT_WEIGHT,
        onSave: (t, p, w) => act(() => L.addItem(state, t, p, w)),
    }));

    const widget = node.addDOMWidget(inputName, WIDGET_TYPE, root, {
        getValue: () => JSON.stringify({ items: state.items }),
        setValue: (v) => { state = L.normalize(v); picked = -1; render(); },
        getMinHeight: () => 220,
        hideOnZoom: false,
    });

    widget.__syRefresh = () => render();

    // 검색 (제목줄 🔍)
    widget.__syIsSearching = () => searchTerm.length > 0;
    widget.__syOpenSearch = () => openSearch(searchTerm, (term) => {
        searchTerm = term;
        render();
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
    });

    // 가져오기: 다른 노드에서 받은 목록으로 통째로 교체 (가중치 1)
    widget.__syImport = (items) => {
        if (!Array.isArray(items) || items.length === 0) return;
        state = L.replaceAll(items);
        changed();
    };

    // 이번 실행에서 뽑힌 세트 표시 (파란 테두리) + 보이도록 스크롤
    widget.__syShowPicked = (i) => {
        picked = typeof i === "number" && i >= 0 && i < state.items.length ? i : -1;
        changed();
        const row = list.querySelectorAll(".sy-pl-item")[picked];
        row?.scrollIntoView?.({ block: "nearest" });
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

// ───────────────────────── 제목줄 돋보기 버튼 ─────────────────────────
const BTN_SIZE = 22, BTN_MARGIN = 8;
function titleHeight() {
    return (window.LiteGraph && window.LiteGraph.NODE_TITLE_HEIGHT) || 30;
}
function searchBtnRect(node) {
    const th = titleHeight();
    return [node.size[0] - BTN_SIZE - BTN_MARGIN, -th + (th - BTN_SIZE) / 2, BTN_SIZE, BTN_SIZE];
}
function drawSearchBtn(ctx, node, active) {
    const [x, y, w, h] = searchBtnRect(node);
    ctx.save();
    ctx.fillStyle = active ? "#3b82f6" : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 4); else ctx.rect(x, y, w, h);
    ctx.fill();
    // 돋보기: 동그라미 + 손잡이
    ctx.strokeStyle = active ? "#fff" : "#ccc";
    ctx.lineWidth = 1.8;
    const cx = x + w * 0.44, cy = y + h * 0.44, r = w * 0.22;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.72, cy + r * 0.72);
    ctx.lineTo(x + w * 0.78, y + h * 0.78);
    ctx.stroke();
    ctx.restore();
}

// ───────────────────────── 등록 ─────────────────────────
app.registerExtension({
    name: "SY.RandomPrompt",

    getCustomWidgets() {
        return {
            [WIDGET_TYPE](node, inputName) {
                return { widget: createRandomPromptWidget(node, inputName) };
            },
        };
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_NAME) return;

        const origCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origCreated?.apply(this, arguments);
            // 처음 만들 때 넉넉한 크기 (워크플로를 불러올 때는 저장된 크기가 우선)
            this.setSize([Math.max(this.size[0], 420), Math.max(this.size[1], 520)]);

            const main = this.widgets?.find((x) => x.type === WIDGET_TYPE);
            main?.__syRefresh?.();
            main?.__sySyncWidth?.();
            return r;
        };

        const origExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            origExecuted?.apply(this, arguments);
            const w = this.widgets?.find((x) => x.type === WIDGET_TYPE);
            if (message?.sy_import) w?.__syImport?.(message.sy_import);
            w?.__syShowPicked?.(message?.sy_index?.[0]);
        };

        // 노드 크기가 바뀌면 안쪽 화면 너비도 맞춤
        const mainOf = (n) => n.widgets?.find((x) => x.type === WIDGET_TYPE);
        const origResize = nodeType.prototype.onResize;
        nodeType.prototype.onResize = function () {
            const r = origResize?.apply(this, arguments);
            mainOf(this)?.__sySyncWidth?.();
            return r;
        };
        const origFg = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function (ctx) {
            const r = origFg?.apply(this, arguments);
            const m = mainOf(this);
            m?.__sySyncWidth?.(); // 바뀐 게 없으면 아무것도 안 함
            if (ctx && !(this.flags && this.flags.collapsed)) {
                drawSearchBtn(ctx, this, !!m?.__syIsSearching?.());
            }
            return r;
        };

        // 돋보기 클릭
        const origDown = nodeType.prototype.onMouseDown;
        nodeType.prototype.onMouseDown = function (e, pos) {
            if (!(this.flags && this.flags.collapsed) && pos) {
                const [x, y, w, h] = searchBtnRect(this);
                if (pos[0] >= x && pos[0] <= x + w && pos[1] >= y && pos[1] <= y + h) {
                    mainOf(this)?.__syOpenSearch?.();
                    return true;
                }
            }
            return origDown?.apply(this, arguments);
        };

        // 예비 수단: 우클릭 메뉴
        const origMenu = nodeType.prototype.getExtraMenuOptions;
        nodeType.prototype.getExtraMenuOptions = function (canvas, options) {
            const r = origMenu?.apply(this, arguments);
            options.unshift({ content: "🔍 Search...", callback: () => mainOf(this)?.__syOpenSearch?.() });
            return r;
        };

        // 워크플로를 불러온 뒤 화면을 위젯 값에 맞춤
        // 예전 버전으로 저장된 노드의 출력 단자 정리
        // (출력 구성이 바뀐 뒤 옛 워크플로를 열면 단자가 중복되거나 남는 경우가 있음)
        // 지금 정의에 없는 이름 / 같은 이름이 두 번째로 나온 단자 중, 연결선이 없는 것만 지움
        const expectedOutputs = nodeData.output_name || nodeData.output || [];
        const cleanOutputs = (node) => {
            if (!node.outputs || !expectedOutputs.length) return;
            for (let i = node.outputs.length - 1; i >= 0; i--) {
                const o = node.outputs[i];
                const firstIdx = node.outputs.findIndex((x) => x.name === o.name);
                const unknown = !expectedOutputs.includes(o.name);
                const duplicate = firstIdx !== i;
                const linked = Array.isArray(o.links) && o.links.length > 0;
                if ((unknown || duplicate) && !linked) node.removeOutput(i);
            }
        };

        const origConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origConfigure?.apply(this, arguments);
            try { cleanOutputs(this); } catch (e) { console.warn("[SYRandomPrompt] output cleanup", e); }
            const m = this.widgets?.find((x) => x.type === WIDGET_TYPE);
            m?.__syRefresh?.();
            m?.__sySyncWidth?.();
            return r;
        };

        const origRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            closeMenus();
            return origRemoved?.apply(this, arguments);
        };
    },
});
