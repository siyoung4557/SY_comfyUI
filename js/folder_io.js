// SY Load Image Folder — 화면 쪽
//  - 실행(Queue)할 때마다 index를 1씩 올림 (after_run = "next image"일 때)
//    → ComfyUI의 "N번 실행"이나 아래 "Run remaining" 버튼으로 폴더를 순서대로 처리
//  - 노드 아래에 진행 상황 표시: "Next 3 / 25 · photo.png" / "All done (25/25)"
//  - 버튼: ▶ Run remaining (남은 장수만큼 한 번에 대기열에 넣기), ⟲ Reset (index 0으로)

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

function statusText(node) {
    const f = node.__syFolder;
    const idx = Number(widgetOf(node, "index")?.value) || 0;
    if (!f) return { text: "Checking folder…", color: "#9ca3af" };
    if (f.empty) return { text: "Enter a folder path.", color: "#9ca3af" };
    if (!f.exists) return { text: "Folder not found.", color: "#f87171" };
    if (!f.count) return { text: "No images in this folder.", color: "#fbbf24" };
    if (idx >= f.count) return { text: `All done (${f.count}/${f.count}). Reset to start again.`, color: "#4ade80" };
    const name = f.files?.[idx] ?? "";
    return { text: `Next ${idx + 1} / ${f.count} · ${name}`, color: "#93c5fd" };
}

app.registerExtension({
    name: "SY.FolderIO",

    async beforeRegisterNodeDef(nodeType, nodeData) {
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
                await refreshFolder(node);
                const n = remaining(node);
                if (n > 0) app.queuePrompt(0, n);
            }, { serialize: false });
            node.addWidget("button", "⟲ Reset to first image", null, () => {
                const w = widgetOf(node, "index");
                if (w) w.value = 0;
                refreshFolder(node);
            }, { serialize: false });

            node.setSize([Math.max(node.size[0], 340), node.computeSize()[1]]);
            refreshFolder(node);
            return r;
        };

        // 워크플로를 불러온 뒤 목록 다시 확인
        const origConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origConfigure?.apply(this, arguments);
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
            size[1] += 18;
            return size;
        };

        const origFg = nodeType.prototype.onDrawForeground;
        nodeType.prototype.onDrawForeground = function (ctx) {
            const r = origFg?.apply(this, arguments);
            if (this.flags?.collapsed) return r;
            const { text, color } = statusText(this);
            ctx.save();
            ctx.font = "12px sans-serif";
            ctx.textAlign = "left";
            ctx.fillStyle = color;
            let t = text;
            const maxW = this.size[0] - 20;
            while (t.length > 4 && ctx.measureText(t).width > maxW) t = t.slice(0, -2);
            if (t !== text) t = t.slice(0, -1) + "…";
            ctx.fillText(t, 10, this.size[1] - 7);
            ctx.restore();
            return r;
        };
    },
});
