# SY Load Image Folder / SY Save Image
#
# SY Load Image Folder
#   - 지정한 폴더의 이미지를 이름순으로 정렬해서, 실행할 때마다 한 장씩 내보냅니다.
#   - index(0부터)가 지금 처리할 순번. 화면(js/folder_io.js)이 실행 때마다 index를 1씩 올립니다.
#   - 마지막 장을 넘으면 반복하지 않고 "모두 끝남" 오류로 멈춥니다.
#   - 출력: IMAGE, MASK(알파 채널), filename(확장자 없는 원래 이름), index, count
#
# SY Save Image
#   - 지정한 폴더에 저장 (비우면 ComfyUI output 폴더). 폴더가 없으면 만듭니다.
#   - 파일 이름: filename 입력(원래 이름) + suffix. 입력이 없으면 날짜_시간.
#   - 형식: png / jpg / webp. 알파가 있으면 png·webp는 투명도 유지.
#   - 같은 이름이 있을 때: add number(_1, _2…) / overwrite / skip

import os
import re
import json
import random
from datetime import datetime

import numpy as np
import torch
from PIL import Image, ImageOps
from PIL.PngImagePlugin import PngInfo

import folder_paths

IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff")


# ───────────────────────── 공통 ─────────────────────────
def _natural_key(name):
    """img2.png가 img10.png보다 앞에 오도록 숫자를 숫자로 비교"""
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def clean_folder(folder):
    """앞뒤 공백·따옴표 제거 (탐색기에서 '경로 복사'하면 따옴표가 붙음)"""
    return str(folder or "").strip().strip('"').strip("'").strip()


def list_images(folder):
    folder = clean_folder(folder)
    if not folder or not os.path.isdir(folder):
        return []
    names = [
        n for n in os.listdir(folder)
        if n.lower().endswith(IMAGE_EXTS) and os.path.isfile(os.path.join(folder, n))
    ]
    return sorted(names, key=_natural_key)


def load_image_file(path):
    """ComfyUI 기본 Load Image와 같은 방식으로 IMAGE, MASK를 만듭니다."""
    img = Image.open(path)
    img = ImageOps.exif_transpose(img)
    if img.mode == "I":
        img = img.point(lambda i: i * (1 / 255))
    rgb = img.convert("RGB")
    image = torch.from_numpy(np.array(rgb).astype(np.float32) / 255.0)[None,]
    if "A" in img.getbands():
        alpha = np.array(img.getchannel("A")).astype(np.float32) / 255.0
        mask = 1.0 - torch.from_numpy(alpha)
    else:
        mask = torch.zeros((rgb.size[1], rgb.size[0]), dtype=torch.float32)
    return image, mask.unsqueeze(0)


def tensor_to_pil(t):
    arr = np.clip(255.0 * t.cpu().numpy(), 0, 255).astype(np.uint8)
    if arr.ndim == 3 and arr.shape[-1] == 4:
        return Image.fromarray(arr, "RGBA")
    if arr.ndim == 3 and arr.shape[-1] == 1:
        arr = arr[..., 0]
    if arr.ndim == 2:
        return Image.fromarray(arr, "L").convert("RGB")
    return Image.fromarray(arr[..., :3], "RGB")


_INVALID = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def safe_name(name):
    name = _INVALID.sub("_", str(name or "")).strip().rstrip(".")
    return name


# ───────────────────────── SY Load Image Folder ─────────────────────────
class SYLoadImageFolder:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "folder": ("STRING", {"default": "", "placeholder": "D:\\images\\to_upscale"}),
                "index": ("INT", {"default": 0, "min": 0, "max": 999999, "step": 1}),
                "after_run": (["next image", "stay"], {"default": "next image"}),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK", "STRING", "INT", "INT")
    RETURN_NAMES = ("image", "mask", "filename", "index", "count")
    FUNCTION = "run"
    CATEGORY = "SY"

    @classmethod
    def IS_CHANGED(cls, folder, index, after_run):
        # 같은 번호라도 파일이 바뀌었으면 다시 읽도록 (파일 이름 + 수정 시각)
        names = list_images(folder)
        if 0 <= index < len(names):
            p = os.path.join(clean_folder(folder), names[index])
            return f"{p}|{os.path.getmtime(p)}"
        return f"{folder}|{index}|{len(names)}"

    @classmethod
    def VALIDATE_INPUTS(cls, folder, index, after_run):
        f = clean_folder(folder)
        if not f:
            return "Folder is empty. Enter the folder path."
        if not os.path.isdir(f):
            return f"Folder not found: {f}"
        return True

    def run(self, folder, index, after_run):
        f = clean_folder(folder)
        names = list_images(f)
        count = len(names)
        if count == 0:
            raise ValueError(f"No images in folder: {f}")
        if index >= count:
            # 반복하지 않고 멈춤
            raise ValueError(f"All images are done ({count}/{count}). Set index to 0 to start again.")

        name = names[index]
        image, mask = load_image_file(os.path.join(f, name))
        stem = os.path.splitext(name)[0]
        return {
            "ui": {"sy_progress": [index, count, name]},
            "result": (image, mask, stem, index, count),
        }


# ───────────────────────── SY Save Image ─────────────────────────
class SYSaveImage:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "images": ("IMAGE",),
                "folder": ("STRING", {"default": "", "placeholder": "D:\\images\\upscaled  (empty = ComfyUI output)"}),
                "suffix": ("STRING", {"default": "_upscaled"}),
                "format": (["png", "jpg", "webp"], {"default": "png"}),
                "quality": ("INT", {"default": 95, "min": 1, "max": 100, "step": 1}),
                "if_exists": (["add number", "overwrite", "skip"], {"default": "add number"}),
            },
            "optional": {
                # SY Load Image Folder의 filename을 연결하면 원래 이름으로 저장
                "filename": ("STRING", {"forceInput": True}),
            },
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    RETURN_TYPES = ("IMAGE", "STRING")
    RETURN_NAMES = ("images", "saved_path")
    FUNCTION = "save"
    OUTPUT_NODE = True
    CATEGORY = "SY"

    def save(self, images, folder, suffix, format, quality, if_exists,
             filename=None, prompt=None, extra_pnginfo=None):
        out_dir = clean_folder(folder) or folder_paths.get_output_directory()
        os.makedirs(out_dir, exist_ok=True)

        base = safe_name(filename) if filename else ""
        if not base:
            base = datetime.now().strftime("ComfyUI_%Y%m%d_%H%M%S")
        base = base + safe_name(suffix)
        ext = {"png": ".png", "jpg": ".jpg", "webp": ".webp"}[format]

        saved, previews = [], []
        n = images.shape[0]
        for i in range(n):
            name = base if n == 1 else f"{base}_{i + 1:02d}"
            path = os.path.join(out_dir, name + ext)

            if os.path.exists(path):
                if if_exists == "skip":
                    saved.append(path + " (skipped: already exists)")
                    continue
                if if_exists == "add number":
                    k = 1
                    while os.path.exists(os.path.join(out_dir, f"{name}_{k}{ext}")):
                        k += 1
                    path = os.path.join(out_dir, f"{name}_{k}{ext}")

            img = tensor_to_pil(images[i])
            if format == "png":
                meta = PngInfo()
                if prompt is not None:
                    meta.add_text("prompt", json.dumps(prompt))
                if extra_pnginfo is not None:
                    for k, v in extra_pnginfo.items():
                        meta.add_text(k, json.dumps(v))
                img.save(path, pnginfo=meta, compress_level=4)
            elif format == "jpg":
                img.convert("RGB").save(path, quality=quality, subsampling=0 if quality >= 90 else 2)
            else:
                img.save(path, quality=quality)
            saved.append(path)
            previews.append(self._preview(img))

        return {
            "ui": {"images": previews, "sy_saved": saved},
            "result": (images, "\n".join(saved)),
        }

    @staticmethod
    def _preview(img):
        """노드에 보여줄 작은 미리보기 (temp 폴더, 긴 변 1024px)"""
        p = img.copy()
        p.thumbnail((1024, 1024))
        temp = folder_paths.get_temp_directory()
        os.makedirs(temp, exist_ok=True)
        fn = "sy_save_preview_" + "".join(random.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(8)) + ".png"
        p.save(os.path.join(temp, fn), compress_level=1)
        return {"filename": fn, "subfolder": "", "type": "temp"}


# ───────────────────────── 화면용: 폴더 선택 창 ─────────────────────────
# 브라우저는 보안상 폴더의 실제 경로를 알려주지 않기 때문에,
# ComfyUI 서버가 폴더 목록을 읽어 화면의 "폴더 선택 창"에 보여줍니다.
# (폴더 이름과 이미지 개수만 보여주고, 파일 내용은 읽지 않습니다)

def list_roots():
    """시작 위치 목록: (Windows) 드라이브, 홈, ComfyUI input/output"""
    roots = []
    if os.name == "nt":
        import string
        for c in string.ascii_uppercase:
            d = f"{c}:\\"
            if os.path.exists(d):
                roots.append({"name": f"{c}:", "path": d})
    else:
        roots.append({"name": "/", "path": "/"})
    home = os.path.expanduser("~")
    roots.append({"name": "Home", "path": home})
    try:
        roots.append({"name": "ComfyUI input", "path": folder_paths.get_input_directory()})
    except Exception:
        pass
    roots.append({"name": "ComfyUI output", "path": folder_paths.get_output_directory()})
    return roots


def list_dirs(path):
    """path 안의 하위 폴더 목록과 이미지 개수"""
    path = clean_folder(path)
    if not path:
        return {"path": "", "parent": None, "dirs": [], "images": 0, "roots": list_roots()}
    path = os.path.abspath(path)
    if not os.path.isdir(path):
        return {"error": f"Folder not found: {path}", "roots": list_roots()}
    try:
        entries = os.listdir(path)
    except PermissionError:
        return {"error": f"No permission to open: {path}", "roots": list_roots()}
    dirs = []
    for n in entries:
        if n.startswith(".") or n.startswith("$"):
            continue
        full = os.path.join(path, n)
        try:
            if os.path.isdir(full):
                dirs.append(n)
        except OSError:
            continue
    dirs.sort(key=_natural_key)
    # 위 폴더 ("" = 드라이브·시작 위치 목록으로)
    stripped = path.rstrip("\\/") or path
    parent = os.path.dirname(stripped)
    if os.name == "nt" and len(parent) == 2 and parent[1] == ":":
        parent += "\\"
    if not parent or os.path.abspath(parent) == path:
        parent = ""
    return {"path": path, "parent": parent, "dirs": dirs, "images": len(list_images(path)), "roots": list_roots()}


def make_dir(path, name):
    """새 폴더 만들기 (저장 폴더 고를 때)"""
    name = safe_name(name)
    if not name:
        return {"error": "Enter a folder name."}
    target = os.path.join(clean_folder(path), name)
    try:
        os.makedirs(target, exist_ok=False)
    except FileExistsError:
        return {"error": f"Already exists: {name}"}
    except OSError as e:
        return {"error": str(e)}
    return {"path": target}


# ───────────────────────── 화면용 서버 주소 ─────────────────────────
try:
    from server import PromptServer
    from aiohttp import web

    @PromptServer.instance.routes.get("/sy/folder_count")
    async def _sy_folder_count(request):
        folder = request.query.get("folder", "")
        f = clean_folder(folder)
        names = list_images(f)
        return web.json_response({"exists": os.path.isdir(f), "count": len(names), "files": names[:2000]})

    @PromptServer.instance.routes.get("/sy/list_dirs")
    async def _sy_list_dirs(request):
        return web.json_response(list_dirs(request.query.get("path", "")))

    @PromptServer.instance.routes.post("/sy/make_dir")
    async def _sy_make_dir(request):
        body = await request.json()
        return web.json_response(make_dir(body.get("path", ""), body.get("name", "")))
except Exception as e:  # 서버 없이 테스트할 때
    print(f"[SY] folder routes not registered: {e}")
