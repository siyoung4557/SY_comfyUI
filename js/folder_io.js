// SY Load Image Folder — 화면 쪽
//  - 실행(Queue)할 때마다 index를 1씩 올림 (after_run = "next image"일 때)
//    → ComfyUI의 "N번 실행"이나 아래 "Run remaining" 버튼으로 폴더를 순서대로 처리
//  - 노드 아래에 진행 상황 + 게이지(끝난 장수 / 전체), 제목줄에도 "· 3/25" 표시
//    (대기열에 넣은 수가 아니라 실제로 처리된 장수 기준)
//  - 버튼: ▶ Run remaining (남은 장수만큼 한 번에 대기열에 넣기), ⟲ Reset (index 0으로)
//  - folder 칸 아래 [📁 Choose folder…]: 폴더 선택 창 (Load / Save 노드 모두)
//  - 마지막 이미지까지 끝나면 알림 (화면 알림 + 소리 + 탭 제목 ✅ + 다른 창을 보고 있으면 바탕화면 알림)

import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const LOADER = "SYLoadImageFolder";

const widgetOf = (node, name) => node.widgets?.find((w) => w.name === name);

function redraw(node) {
    node.setDirtyCanvas?.(true, true);
    app.graph?.setDirtyCanvas?.(true, true);
}

// 폴더 안 이미지 목록을 서버에서 받아옴
async function refreshFolder(node) {
    const folder = String(widgetOf(node, "folder")?.value ?? "").trim();
    const token = (node.__syFetchToken = (node.__syFetchToken || 0) + 1);
    if (!folder) {
        node.__syFolder = { exists: false, count: 0, files: [], empty: true };
        updateButtons(node);
        return;
    }
    try {
        const res = await api.fetchApi(`/sy/folder_count?folder=${encodeURIComponent(folder)}`);
        const data = await res.json();
        if (token !== node.__syFetchToken) return; // 더 최근 요청이 있음
        node.__syFolder = data;
    } catch (e) {
        console.warn("[SY Load Image Folder] folder check failed", e);
        node.__syFolder = null;
    }
    updateButtons(node);
}

function remaining(node) {
    const f = node.__syFolder;
    const idx = Number(widgetOf(node, "index")?.value) || 0;
    if (!f || !f.count) return 0;
    return Math.max(0, f.count - idx);
}

function updateButtons(node) {
    const run = node.__syRunBtn;
    if (run) {
        const n = remaining(node);
        run.label = n > 0 ? `▶ Run remaining (${n})` : "▶ Run remaining";
        run.name = run.label;
        run.disabled = n === 0;
    }
    redraw(node);
}

// 진행 상황: "대기열에 넣은 수"가 아니라 "실제로 처리된 장수" 기준
//   node.__syRun = { state: "queued" | "processing" | "done" | "stopped", idx, count, name, queued }
function statusText(node) {
    const f = node.__syFolder;
    const idx = Number(widgetOf(node, "index")?.value) || 0;
    const r = node.__syRun;
    if (r) {
        if (r.state === "queued") return { text: `Queued ${r.queued} image${r.queued === 1 ? "" : "s"}… waiting to start`, color: "#93c5fd" };
        if (r.state === "processing") return { text: `Processing ${r.idx + 1} / ${r.count} · ${r.name}`, color: "#93c5fd" };
        if (r.state === "done" && r.idx >= r.count - 1) return { text: `✅ All done (${r.count}/${r.count})`, color: "#4ade80" };
        if (r.state === "done") return { text: `Done ${r.idx + 1} / ${r.count} · ${r.name}`, color: "#93c5fd" };
        if (r.state === "stopped") return { text: `⚠️ Stopped on ${r.name} (${r.idx}/${r.count} done)`, color: "#fbbf24" };
    }
    if (!f) return { text: "Checking folder…", color: "#9ca3af" };
    if (f.empty) return { text: "Enter a folder path.", color: "#9ca3af" };
    if (!f.exists) return { text: "Folder not found.", color: "#f87171" };
    if (!f.count) return { text: "No images in this folder.", color: "#fbbf24" };
    if (idx >= f.count) return { text: `Reached the end (${f.count}/${f.count}). Reset to start again.`, color: "#4ade80" };
    const name = f.files?.[idx] ?? "";
    return { text: `Next ${idx + 1} / ${f.count} · ${name}`, color: "#9ca3af" };
}

// 게이지: 진하게 = 끝난 장수, 연하게 = 지금 처리 중인 장
//   숫자는 처리 중이면 "지금 몇 번째 / 전체", 그 밖에는 "끝난 장수 / 전체"
function gaugeInfo(node) {
    const r = node.__syRun;
    const f = node.__syFolder;
    const count = r?.count || f?.count || 0;
    const idx = Number(widgetOf(node, "index")?.value) || 0;
    const base = { count, current: false, color: "#3b82f6" };
    if (!r) { const d = Math.min(idx, count); return { ...base, done: d, label: d }; }
    if (r.state === "queued") { const d = Math.min(r.start ?? 0, count); return { ...base, done: d, label: d }; }
    if (r.state === "processing") return { ...base, done: r.idx, label: r.idx + 1, current: true };
    if (r.state === "done") {
        const d = r.idx + 1;
        return { ...base, done: d, label: d, color: d >= count ? "#22c55e" : "#3b82f6" };
    }
    return { ...base, done: r.idx, label: r.idx, color: "#f59e0b" };   // stopped
}

// 제목줄에도 진행률 표시: "SY Load Image Folder · 3/6"
const TITLE_SUFFIX = /\s·\s(?:✅ |⚠️ )?\d+\/\d+$/;
function updateTitle(node) {
    const base = String(node.title ?? "").replace(TITLE_SUFFIX, "");
    const r = node.__syRun;
    let suffix = "";
    if (r && r.idx >= 0) {
        if (r.state === "processing") suffix = ` · ${r.idx + 1}/${r.count}`;
        else if (r.state === "done") suffix = r.idx >= r.count - 1 ? ` · ✅ ${r.count}/${r.count}` : ` · ${r.idx + 1}/${r.count}`;
        else if (r.state === "stopped") suffix = ` · ⚠️ ${r.idx}/${r.count}`;
    }
    node.title = base + suffix;
}

function setRun(node, run) {
    node.__syRun = run;
    updateTitle(node);
    redraw(node);
}

// ───────────────────────── 폴더 선택 창 ─────────────────────────
// 브라우저는 보안상 실제 폴더 경로를 알려주지 않아서, ComfyUI 서버가 읽은 폴더 목록을 보여줍니다.
// 폴더를 클릭하면 안으로 들어가고, [Select this folder]로 지금 보고 있는 폴더를 고릅니다.
const FB_CSS = `
.sy-fb-overlay { position:fixed; inset:0; z-index:10005; background:rgba(0,0,0,.5); display:flex; align-items:center; justify-content:center; font-family:sans-serif; }
.sy-fb { width:min(620px,94vw); height:min(560px,90vh); display:flex; flex-direction:column; gap:8px; padding:14px; box-sizing:border-box;
  border-radius:10px; background:var(--comfy-menu-bg,#2b2b2b); color:var(--fg-color,#ddd); border:1px solid var(--border-color,#555);
  box-shadow:0 10px 40px rgba(0,0,0,.5); font-size:13px; }
.sy-fb-head { display:flex; align-items:center; } .sy-fb-head h3 { flex:1; margin:0; font-size:15px; }
.sy-fb-x { border:none; background:transparent; color:inherit; font-size:18px; cursor:pointer; }
.sy-fb-row { display:flex; gap:6px; align-items:center; }
.sy-fb-path { flex:1; min-width:0; padding:7px 8px; border-radius:6px; box-sizing:border-box; font-size:13px;
  color:var(--input-text,#ddd); background:var(--comfy-input-bg,#1e1e1e); border:1px solid var(--border-color,#555); }
.sy-fb-btn { padding:6px 12px; border-radius:6px; cursor:pointer; color:inherit; white-space:nowrap;
  border:1px solid var(--border-color,#555); background:transparent; font-size:13px; }
.sy-fb-btn:hover:not(:disabled) { border-color:#60a5fa; } .sy-fb-btn:disabled { opacity:.4; cursor:default; }
.sy-fb-btn.primary { background:#3b82f6; border-color:#3b82f6; color:#fff; }
.sy-fb-roots { display:flex; flex-wrap:wrap; gap:6px; }
.sy-fb-root { padding:3px 10px; border-radius:12px; cursor:pointer; font-size:12px; color:inherit;
  border:1px solid var(--border-color,#555); background:rgba(0,0,0,.25); }
.sy-fb-root:hover { border-color:#60a5fa; }
.sy-fb-list { flex:1; min-height:0; overflow-y:auto; border-radius:6px; border:1px solid var(--border-color,#555); background:var(--comfy-input-bg,#1e1e1e); }
.sy-fb-item { display:flex; align-items:center; gap:8px; padding:7px 10px; cursor:pointer; border-bottom:1px solid rgba(255,255,255,.05); }
.sy-fb-item:hover { background:rgba(96,165,250,.15); }
.sy-fb-empty { padding:16px; text-align:center; opacity:.6; }
.sy-fb-info { font-size:12px; color:#93c5fd; min-height:16px; } .sy-fb-info.err { color:#f87171; }
.sy-fb-foot { display:flex; gap:8px; align-items:center; } .sy-fb-foot .sp { flex:1; }
`;
function fbEl(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}
const LAST_KEY = "sy-folder-browser-last";

function openFolderBrowser({ title, start, allowNewFolder, showImages, onSelect }) {
    if (!document.getElementById("sy-fb-css")) {
        const st = fbEl("style"); st.id = "sy-fb-css"; st.textContent = FB_CSS; document.head.appendChild(st);
    }
    const overlay = fbEl("div", "sy-fb-overlay");
    const box = fbEl("div", "sy-fb");
    const head = fbEl("div", "sy-fb-head"); head.appendChild(fbEl("h3", "", title));
    const x = fbEl("button", "sy-fb-x", "✕"); head.appendChild(x);
    const row = fbEl("div", "sy-fb-row");
    const up = fbEl("button", "sy-fb-btn", "↑ Up");
    const pathIn = fbEl("input", "sy-fb-path"); pathIn.type = "text"; pathIn.placeholder = "Type a path and press Enter";
    const go = fbEl("button", "sy-fb-btn", "Go");
    row.append(up, pathIn, go);
    const roots = fbEl("div", "sy-fb-roots");
    const list = fbEl("div", "sy-fb-list");
    const info = fbEl("div", "sy-fb-info");
    const foot = fbEl("div", "sy-fb-foot");
    const mk = fbEl("button", "sy-fb-btn", "+ New folder");
    const cancel = fbEl("button", "sy-fb-btn", "Cancel");
    const pick = fbEl("button", "sy-fb-btn primary", "Select this folder");
    if (allowNewFolder) foot.appendChild(mk);
    foot.append(fbEl("span", "sp"), cancel, pick);
    box.append(head, row, roots, list, info, foot);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    let cur = { path: "", parent: "" };
    const close = () => overlay.remove();
    x.onclick = cancel.onclick = close;
    overlay.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") close(); });
    overlay.addEventListener("keyup", (e) => e.stopPropagation());

    async function load(path) {
        let data;
        try {
            const res = await api.fetchApi(`/sy/list_dirs?path=${encodeURIComponent(path ?? "")}`);
            data = await res.json();
        } catch (e) {
            info.textContent = "Could not read folders from the ComfyUI server."; info.className = "sy-fb-info err";
            return;
        }
        roots.replaceChildren(...(data.roots || []).map((r) => {
            const b = fbEl("button", "sy-fb-root", r.name); b.title = r.path; b.onclick = () => load(r.path); return b;
        }));
        if (data.error) {
            info.textContent = data.error; info.className = "sy-fb-info err";
            if (!cur.path) list.replaceChildren(fbEl("div", "sy-fb-empty", "Pick a drive or folder above."));
            return;
        }
        cur = data;
        pathIn.value = data.path;
        up.disabled = !data.path;
        pick.disabled = !data.path;
        mk.disabled = !data.path;
        info.className = "sy-fb-info";
        info.textContent = !data.path ? "Pick a drive or folder above."
            : showImages ? `${data.images} image${data.images === 1 ? "" : "s"} in this folder` : "";
        if (!data.path) { list.replaceChildren(fbEl("div", "sy-fb-empty", "Pick a drive or folder above.")); return; }
        if (!data.dirs.length) { list.replaceChildren(fbEl("div", "sy-fb-empty", "No subfolders.")); return; }
        list.replaceChildren(...data.dirs.map((d) => {
            const it = fbEl("div", "sy-fb-item");
            it.append(fbEl("span", "", "📁"), fbEl("span", "", d));
            it.onclick = () => load(joinPath(data.path, d));
            return it;
        }));
        list.scrollTop = 0;
    }
    const joinPath = (a, b) => (/[\\/]$/.test(a) ? a + b : a + (a.includes("\\") ? "\\" : "/") + b);

    up.onclick = () => load(cur.parent || "");
    go.onclick = () => load(pathIn.value);
    pathIn.addEventListener("keydown", (e) => { if (e.key === "Enter") load(pathIn.value); });
    pick.onclick = () => {
        if (!cur.path) return;
        try { localStorage.setItem(LAST_KEY, cur.path); } catch { /* 무시 */ }
        onSelect(cur.path);
        close();
    };
    mk.onclick = async () => {
        const name = window.prompt("New folder name");
        if (!name) return;
        const res = await api.fetchApi("/sy/make_dir", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: cur.path, name }),
        });
        const data = await res.json();
        if (data.error) { info.textContent = data.error; info.className = "sy-fb-info err"; return; }
        load(data.path);
    };

    let first = String(start ?? "").trim();
    if (!first) { try { first = localStorage.getItem(LAST_KEY) || ""; } catch { first = ""; } }
    load(first);
}

// 노드의 folder 칸 바로 아래에 [📁 Choose folder…] 버튼 넣기
function addChooseButton(node, opts) {
    const folderW = widgetOf(node, "folder");
    if (!folderW) return;
    const btn = node.addWidget("button", "📁 Choose folder…", null, () => openFolderBrowser({
        ...opts,
        start: folderW.value,
        onSelect: (path) => {
            folderW.value = path;
            folderW.callback?.(path);   // 목록 다시 확인 등
            redraw(node);
        },
    }), { serialize: false });
    btn.serialize = false;              // 워크플로 저장·실행 요청에서 제외
    // folder 칸 바로 아래로 옮기기
    node.widgets.splice(node.widgets.indexOf(btn), 1);
    node.widgets.splice(node.widgets.indexOf(folderW) + 1, 0, btn);
}

// ───────────────────────── 끝났을 때 알림 ─────────────────────────
// 마지막 이미지를 처리한 실행이 성공적으로 끝나면: 화면 알림 + 소리 + (다른 창을 보고 있으면) 바탕화면 알림
// 처리 중 오류로 멈추면: 오류 알림 (몇 번째 이미지에서 멈췄는지)
const runs = new Map(); // prompt_id → { idx, count, name }

function chime(ok) {
    try {
        const ac = new (window.AudioContext || window.webkitAudioContext)();
        const notes = ok ? [880, 1175] : [440, 330];
        notes.forEach((f, i) => {
            const o = ac.createOscillator(), g = ac.createGain();
            o.frequency.value = f;
            o.connect(g); g.connect(ac.destination);
            const t = ac.currentTime + i * 0.18;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
            o.start(t); o.stop(t + 0.32);
        });
        setTimeout(() => ac.close(), 1000);
    } catch { /* 소리를 낼 수 없는 환경 */ }
}

let titleTimer = 0;
function flashTitle(mark) {
    const base = document.title.replace(/^(✅|⚠️) /, "");
    document.title = `${mark} ${base}`;
    clearTimeout(titleTimer);
    const restore = () => { document.title = base; window.removeEventListener("focus", restore); };
    window.addEventListener("focus", restore);
    if (document.hasFocus()) titleTimer = setTimeout(restore, 8000);
}

function notify(ok, summary, detail) {
    try {
        app.extensionManager?.toast?.add({ severity: ok ? "success" : "error", summary, detail });
    } catch { console.log(`[SY] ${summary} ${detail}`); }
    chime(ok);
    flashTitle(ok ? "✅" : "⚠️");
    try {
        if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
            new Notification(summary, { body: detail });
        }
    } catch { /* 바탕화면 알림을 쓸 수 없는 환경 */ }
}

function findLoader(execId) {
    const g = app.graph;
    if (!g) return null;
    const id = String(execId ?? "");
    const direct = g.getNodeById?.(Number(id)) ?? g.getNodeById?.(id);
    if (direct && (direct.type === LOADER || direct.comfyClass === LOADER)) return direct;
    const all = (g._nodes ?? g.nodes ?? []).filter((n) => n.type === LOADER || n.comfyClass === LOADER);
    return all.length === 1 ? all[0] : null;
}

// 바탕화면 알림 허락 요청 (버튼을 누를 때 한 번만 물어봄)
function askNotificationPermission() {
    try {
        if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
    } catch { /* 무시 */ }
}

app.registerExtension({
    name: "SY.FolderIO",

    setup() {
        api.addEventListener("executed", (e) => {
            const d = e.detail;
            const p = d?.output?.sy_progress;
            if (!p || !d.prompt_id) return;
            const [idx, count, name] = p;
            const node = findLoader(d.display_node ?? d.node);
            const r = { idx: Number(idx), count: Number(count), name, node };
            runs.set(d.prompt_id, r);
            if (node) setRun(node, { state: "processing", ...r });
        });
        api.addEventListener("execution_success", (e) => {
            const id = e.detail?.prompt_id;
            const r = runs.get(id);
            if (!r) return;
            runs.delete(id);
            if (r.node) setRun(r.node, { state: "done", ...r });
            if (r.idx === r.count - 1) {
                notify(true, "Folder batch finished", `All ${r.count} images are done.`);
            }
        });
        api.addEventListener("execution_error", (e) => {
            const id = e.detail?.prompt_id;
            const r = runs.get(id);
            if (!r) return;
            runs.delete(id);
            if (r.node) setRun(r.node, { state: "stopped", ...r });
            notify(false, "Folder batch stopped",
                `Error at ${r.idx + 1} / ${r.count} (${r.name}): ${e.detail?.exception_message ?? ""}`.trim());
        });
        api.addEventListener("execution_interrupted", (e) => {
            const id = e.detail?.prompt_id;
            const r = runs.get(id);
            runs.delete(id);
            if (r?.node) setRun(r.node, { state: "stopped", ...r });
        });
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name === "SYSaveImage") {
            const orig = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function () {
                const r = orig?.apply(this, arguments);
                addChooseButton(this, { title: "Choose save folder", showImages: false, allowNewFolder: true });
                return r;
            };
            return;
        }
        if (nodeData.name !== LOADER) return;

        const origCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origCreated?.apply(this, arguments);
            const node = this;

            // 실행할 때마다 다음 이미지로
            const idxW = widgetOf(node, "index");
            if (idxW) {
                const origAfter = idxW.afterQueued;
                idxW.afterQueued = function () {
                    origAfter?.apply(this, arguments);
                    if (widgetOf(node, "after_run")?.value === "next image") {
                        idxW.value = (Number(idxW.value) || 0) + 1;
                        updateButtons(node);
                    }
                };
                const origCb = idxW.callback;
                idxW.callback = function () {
                    const res = origCb?.apply(this, arguments);
                    updateButtons(node);
                    return res;
                };
            }

            // 폴더를 바꾸면 목록 다시 확인 (입력을 멈추고 0.4초 뒤)
            const folderW = widgetOf(node, "folder");
            if (folderW) {
                const origCb = folderW.callback;
                let timer = 0;
                folderW.callback = function () {
                    const res = origCb?.apply(this, arguments);
                    clearTimeout(timer);
                    timer = setTimeout(() => refreshFolder(node), 400);
                    return res;
                };
            }

            // 버튼들 (워크플로·실행 요청에는 저장되지 않음)
            node.__syRunBtn = node.addWidget("button", "▶ Run remaining", null, async () => {
                askNotificationPermission();
                await refreshFolder(node);
                const n = remaining(node);
                if (n > 0) {
                    const start = Number(widgetOf(node, "index")?.value) || 0;
                    setRun(node, { state: "queued", queued: n, start, idx: -1, count: node.__syFolder?.count ?? n });
                    app.queuePrompt(0, n);
                }
            }, { serialize: false });
            node.__syRunBtn.serialize = false;
            const resetBtn = node.addWidget("button", "⟲ Reset to first image", null, () => {
                const w = widgetOf(node, "index");
                if (w) w.value = 0;
                setRun(node, null);
                refreshFolder(node);
            }, { serialize: false });
            resetBtn.serialize = false;
            addChooseButton(node, { title: "Choose image folder", showImages: true, allowNewFolder: false });

            node.setSize([Math.max(node.size[0], 340), node.computeSize()[1]]);
            refreshFolder(node);
            return r;
        };

        // 워크플로를 불러온 뒤 목록 다시 확인
        const origConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origConfigure?.apply(this, arguments);
            this.title = String(this.title ?? "").replace(TITLE_SUFFIX, "");   // 예전 진행률 표시 지우기
            const min = this.computeSize();
            if (this.size[1] < min[1] || this.size[0] < 300) this.setSize([Math.max(this.size[0], 340), Math.max(this.size[1], min[1])]);
            refreshFolder(this);
            return r;
        };

        // 실행 결과로 목록 수 갱신
        const origExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            origExecuted?.apply(this, arguments);
            if (message?.sy_progress) refreshFolder(this);
        };

        // 진행 상황 한 줄을 그릴 자리
        const origSize = nodeType.prototype.computeSize;
        nodeType.prototype.computeSize = function (out) {
            const size = origSize ? origSize.call(this, out) : [340, 120];
            size[1] += 46;   // 진행 문구 + 게이지
            return size;
        };

        const origFg = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function (ctx) {
            const r = origFg?.apply(this, arguments);
            if (this.flags?.collapsed) return r;
            const { text, color } = statusText(this);
            const g = gaugeInfo(this);
            const W = this.size[0], H = this.size[1];
            ctx.save();
            // 1) 진행 문구 (파일 이름 등)
            ctx.font = "12px sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "alphabetic";
            ctx.fillStyle = color;
            let t = text;
            const maxW = W - 20;
            while (t.length > 4 && ctx.measureText(t).width > maxW) t = t.slice(0, -2);
            if (t !== text) t = t.slice(0, -1) + "…";
            ctx.fillText(t, 10, H - 30);
            // 2) 게이지 + 숫자
            const x = 10, y = H - 22, w = W - 20, h = 16;
            const round = (rx, ry, rw, rh) => {
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(rx, ry, rw, rh, 5); else ctx.rect(rx, ry, rw, rh);
            };
            ctx.fillStyle = "rgba(0,0,0,0.55)";
            round(x, y, w, h); ctx.fill();
            if (g.count > 0 && g.current) {          // 지금 처리 중인 장 (연하게)
                ctx.fillStyle = "rgba(59,130,246,0.38)";
                round(x, y, Math.max(6, w * Math.min(1, (g.done + 1) / g.count)), h); ctx.fill();
            }
            if (g.count > 0 && g.done > 0) {          // 끝난 장수 (진하게)
                ctx.fillStyle = g.color;
                round(x, y, Math.max(6, w * Math.min(1, g.done / g.count)), h); ctx.fill();
            }
            ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1;
            round(x + 0.5, y + 0.5, w - 1, h - 1); ctx.stroke();
            ctx.font = "bold 11px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#fff";
            ctx.fillText(g.count > 0 ? `${g.label} / ${g.count}` : "– / –", x + w / 2, y + h / 2 + 1);
            ctx.restore();
            return r;
        };
    },
});
