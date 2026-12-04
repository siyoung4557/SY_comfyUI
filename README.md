# SY_comfyUI — Siyoung의 ComfyUI 커스텀 노드 모음

## 설치
```
cd ComfyUI/custom_nodes
git clone https://github.com/siyoung4557/SY_comfyUI.git
```
또는 GitHub Desktop → File → Clone repository → URL 탭에 위 주소 입력.
ComfyUI를 다시 시작하면 **SY** 카테고리에 노드가 보입니다.

업데이트: GitHub Desktop에서 Fetch origin → Pull origin (또는 `git pull`)

---

## SY Preview Image
Preview Image 노드의 제목줄 오른쪽 위에 **Save** 버튼이 있습니다.
- 버튼을 누르면 '다른 이름으로 저장' 창이 열려 원하는 폴더에 PNG로 저장합니다.
- 한 번 폴더를 고르면 다음 저장 때는 그 폴더에서 저장 창이 열립니다.
- 저장 창은 Chrome/Edge + localhost 접속에서만 열립니다. 다른 환경에서는 일반 다운로드로 저장됩니다.
- 제목줄 버튼이 동작하지 않으면 노드를 우클릭해 `💾 Save image as...`를 사용하세요.
- **View** (Save 왼쪽) 또는 **노드 안 이미지 더블클릭**: 이미지를 **모니터 전체화면**으로 크게 보기 (원본 해상도). 오른쪽 위 ⛶ / 🗗로 브라우저 창 크기와 전환
  - **마우스 휠**: 마우스 위치 기준 확대/축소 (Ctrl 필요 없음) · **이미지를 끌어서** 이동
  - **더블클릭**: 화면 맞춤 ↔ 100% · **← →**: 여러 장일 때 다른 이미지
  - **이미지 밖 클릭 / Esc / ✕**: 닫기 (Esc 한 번에 전체화면과 함께 닫힘) · 우클릭 메뉴 `🔍 View image`로도 열 수 있음

## SY Prompt List
여러 개의 title / prompt 세트를 한 노드에서 관리하고, 그중 하나를 출력합니다.
- **+ Add Prompt**: 입력 창에서 title·prompt를 입력하고 Save → 맨 아래에 추가
- **⋮ 메뉴**: Copy Prompt(prompt 복사) / Edit(수정) / ▲(위로) / ▼(아래로) / Delete(삭제)
  - ▲ / ▼는 눌러도 메뉴가 닫히지 않고 옮겨진 세트를 따라갑니다 (여러 칸을 연속으로 이동). 맨 위·맨 아래에서는 흐리게 비활성. 메뉴 밖을 누르면 닫힘. (SY Random Prompt도 동일)
- **라디오 버튼 / index(0부터)**: 출력할 세트 선택. 선택하면 mode가 fixed로 바뀝니다.
- **mode**: `fixed` = 선택한 세트 출력, `randomize` = 실행할 때마다 무작위 세트 출력(뽑힌 번호가 화면에 표시됨)
- **랜덤 후보 체크**(번호 아래 작은 체크칸): randomize일 때 **체크된 세트 중에서만** 뽑습니다. 체크된 게 없으면 전체에서 뽑습니다. fixed일 때도 보이고 선택할 수 있지만 결과에는 영향이 없습니다. + Add Prompt 옆 **☑ All / ☐ None**으로 전체 체크·해제.
- title을 비워두면 `Prompt N`으로 자동 이름이 붙습니다.
- **Add / Edit 창은 떠 있는 창**: 배경(캔버스)을 막지 않아 창을 띄운 채로 다른 노드를 선택·복사할 수 있습니다. 제목줄을 끌어 이동, 항상 위에 표시, 한 번에 하나만 열림. 캔버스를 휠로 확대하면 창도 같이 커짐(기본 크기보다 작아지지 않고, 화면보다 커지지 않음).
- **편집 창 크기 조절**: 창 오른쪽 아래 모서리를 끌면 크기가 바뀌고 Prompt 입력칸도 함께 커집니다.
- **편집 창 🔍**: 수정 창 제목줄의 돋보기 → 검색어 입력 → Prompt 입력칸 안에서 일치하는 부분이 파란색으로 표시 (대소문자 구분 안 함, 고치는 중에도 따라 바뀜, 창을 닫으면 사라짐)
- **🔍 검색**(제목줄 오른쪽 위, 또는 우클릭 → Search...): 검색어와 같은 부분을 title·prompt에서 파란색으로 표시 (대소문자 구분 안 함). Clear 또는 빈 검색어로 해제. 검색 중에는 돋보기가 파란색.
- 출력: `prompt`, `t & p`(`<title>  prompt` 형태로 합친 글자) — 모두 STRING. 세트가 하나도 없으면 빈 문자열.

### 다른 노드에서 가져오기 (title_list / prompt_list 입력)
1. 다른 노드의 title 목록 → `title_list`, prompt 목록 → `prompt_list`에 연결 (title_list는 없어도 됨)
2. Queue(실행) 한 번 → **기존 목록이 전부 지워지고** 받은 목록으로 새로 채워짐 (같은 순서끼리 짝지음, title이 비면 `Prompt N`, prompt가 빈 세트는 건너뜀)
3. 이번 실행은 항상 0번 세트를 출력
4. **가져온 뒤에는 연결선을 끊으세요.** 연결된 채로 다시 실행하면 수정한 내용이 다시 덮어써집니다.

받을 수 있는 형태: 리스트 출력 / JSON 배열 글자(`["a","b"]`) / 한 덩어리 글자(prompt 1개로 처리)

## SY Random Prompt
SY Prompt List와 같은 방식으로 title / prompt 세트를 관리하면서, 실행할 때마다 **가중치에 따라 하나를 무작위로** 뽑습니다.
- **뽑힐 확률 = 그 세트의 가중치 ÷ 전체 가중치 합.** 하나를 바꿔도 나머지를 고칠 필요가 없습니다. (예: 3·1·1 → 60%·20%·20%, 첫 번째를 2로 → 50%·25%·25%)
- 카드 제목줄의 **가중치 버튼**을 누르면 **가중치 입력 창**이 뜹니다: 숫자 입력, − / + 버튼, 빠른 선택(0 · 1 · 3 · 5 · 10 · 30 · 50 · 70 · 90 · 100), 바뀔 확률 미리 보기(예: 60% → 50%). Enter = OK, Esc = 취소. Add/Edit 창에도 Weight 칸이 있습니다.
- **↺ All weights = 1** (+ Add Prompt 옆): 확인 창을 거쳐 모든 가중치를 1로 되돌림 (이미 전부 1이면 비활성).
- 가중치 **0 = 절대 안 뽑힘** (카드가 흐리게 표시). 소수점 가능, 새 세트 기본값 1. 전부 0이면 모두 같은 확률 + 경고 표시.
- 실행하면 뽑힌 세트에 **파란 테두리**가 표시됩니다.
- ⋮ 메뉴(Copy Prompt / Edit / ▲ / ▼ / Delete), 떠 있는 Add/Edit 창, 🔍 검색, title_list / prompt_list 가져오기(가중치 1)는 SY Prompt List와 같습니다.
- 출력: `prompt`, `t & p`

## SY Prompt Picker
다른 노드에서 **선으로 연결받은** 여러 프롬프트 중 하나를 **가중치에 따라 무작위로** 뽑습니다.
- 처음엔 입력 포트 `prompt_1` 하나. **연결할 때마다 아래에 빈 포트가 하나씩** 생깁니다 (항상 맨 끝에 빈 포트 1개).
- 중간 포트의 연결을 끊으면 그 포트는 없어지고 **아래 포트들이 위로 당겨집니다** (가중치도 같이 이동).
- 노드 안 목록: 포트 번호 / 연결된 노드 이름 / 마지막 실행 때 받은 글 / **가중치 버튼** / 확률 %. 가중치 창과 **↺ All weights = 1**은 SY Random Prompt와 같습니다.
- 확률 = 그 포트의 가중치 ÷ 연결된 포트들의 가중치 합. 0 = 절대 안 뽑힘, 전부 0이면 모두 같은 확률.
- 연결은 됐지만 **내용이 비어 있는 프롬프트는 후보에서 빠집니다** (목록에 "empty — skipped" 표시). 뽑을 게 하나도 없으면 오류로 멈춥니다.
- 실행할 때마다 새로 뽑고, 뽑힌 포트에 파란 테두리가 표시됩니다.
- 출력: `prompt` (뽑힌 글), `number` (뽑힌 포트 번호, `prompt_2`면 2)

## SY Set / SY Get
연결선 없이 값을 **이름**으로 주고받는 노드 쌍입니다. (KJNodes Set/Get과 같은 방식, 화면 전용 — 파이썬 코드 없음)
- **SY Set**: 아무 타입이나 입력 1개를 받고 이름(Name)을 붙입니다. 입력을 연결하면 이름이 비어 있을 때 타입 이름으로 자동 지정됩니다.
- **SY Get**: 이름 목록에서 하나를 골라 그 Set의 입력을 그대로 내보냅니다. 출력 타입은 Set 입력 타입을 따라갑니다.
- 실행할 때 Get 자리에 Set의 원래 연결이 바꿔 끼워져 서버로 전달됩니다. (서버는 Set/Get을 모름)
- 같은 이름의 Set이 생기면 `_2`, `_3`…이 붙고 알림이 뜹니다. Set 이름을 바꾸면 연결된 Get도 함께 바뀝니다.
- 같은 그래프 안에서만 찾습니다. (서브그래프 안의 Set/Get은 그 서브그래프 안에서만 연결)

### Filter (Get 목록 줄이기)
- **SY Set**: Name 아래 **Filter** 칸에 그룹 이름을 적습니다. (예: `AAA`)
- **SY Get**: Name 아래 **Filter** 드롭다운에서 그룹을 고르면, Name 목록에 **그 Filter의 Set만** 보입니다.
  - 드롭다운에는 Set들에 적힌 Filter 값만 나와서 오타가 날 수 없습니다. `(all)` = 전부 보기
  - 대소문자·앞뒤 공백은 구분하지 않습니다. (`AAA` = `aaa`)
- 현재 고른 Name이 Filter 밖이 되어도 지워지지 않고 `(current, filtered out)`으로 맨 위에 남습니다.
- Filter는 목록 표시에만 영향이 있고, 실행 결과와는 무관합니다.
- 우클릭 메뉴: (Get) **Go to SY Set** / (Set) **Go to SY Get**

## SY Load Image Folder / SY Save Image
폴더의 이미지를 한 장씩 순서대로 처리하고, 결과를 원하는 폴더에 저장합니다. (예: 폴더 일괄 업스케일)

### SY Load Image Folder
- `folder`: 이미지 폴더 경로 (예: `D:\images\to_upscale`). 탐색기에서 복사한 따옴표 붙은 경로도 됩니다.
- **📁 Choose folder…**: 클릭으로 폴더를 고르는 창 (드라이브 → 폴더 클릭으로 이동 → Select this folder). 폴더 안 이미지 개수도 표시.
- `index`: 다음에 처리할 순번 (0부터). 이름순 정렬, `img2`가 `img10`보다 앞.
- `after_run`: `next image` = 실행할 때마다 index가 1씩 올라감 / `stay` = 그대로
- **▶ Run remaining (N)**: 남은 장수만큼 한 번에 대기열에 넣기 / **⟲ Reset to first image**: index를 0으로
- 노드 아래에 **진행 게이지**와 숫자(`3 / 25`), 지금 처리 중인 파일 이름 표시. 제목줄에도 `· 3/25` 표시.
  - 대기열에 넣은 수가 아니라 **실제로 처리된 장수** 기준 / 진하게 = 끝난 장, 연하게 = 처리 중인 장 / 다 끝나면 초록, 오류로 멈추면 주황
- 마지막 장을 넘으면 처음으로 돌아가지 않고 멈춥니다.
- 출력: `image`, `mask`(투명 PNG의 알파), `filename`(확장자 없는 원래 이름), `index`, `count`
- 지원 형식: png, jpg, jpeg, webp, bmp, tif, tiff

### SY Save Image
- `folder`: 저장 폴더 (비우면 ComfyUI output 폴더). 없으면 자동으로 만듭니다.
- **📁 Choose folder…**: 클릭으로 저장 폴더 고르기. 창 안에서 **+ New folder**로 새 폴더도 만들 수 있습니다.
- `filename` 입력에 Load Image Folder의 `filename`을 연결하면 **원래 이름 + suffix**로 저장 (예: `photo_4K.png`)
- `format`: png / jpg / webp, `quality`: jpg·webp 품질
- `if_exists`: 같은 이름이 있을 때 `add number`(_1, _2…) / `overwrite` / `skip`
- 투명도(알파)가 있는 이미지는 png·webp에서 유지됩니다. 노드에 작은 미리보기가 표시됩니다.

### 끝났을 때 알림
- 마지막 이미지까지 처리가 끝나면: 화면 알림 + 짧은 알림음 + 탭 제목에 ✅
- 다른 창을 보고 있으면 바탕화면 알림도 뜹니다 (처음 ▶ Run remaining을 누를 때 브라우저가 허락을 물어봄)
- 처리 중 오류로 멈추면: 몇 번째 이미지(파일 이름)에서 멈췄는지 오류 알림 + ⚠️

### 예제 워크플로
`example_workflows/SY_Folder_Batch_Upscale_SeedVR2_4K.json` — SeedVR2 4K 폴더 일괄 업스케일.
ComfyUI 메뉴의 **템플릿(Workflow Templates)**에서 `SY_comfyUI` 항목으로도 열 수 있습니다.

`example_workflows/SY_Krea2_TwoStage_1MP_to_3MP.json` — Krea 2 Turbo 2단계 생성(1MP로 구도 → 3MP로 마무리).
필요한 커스텀 노드: **Two-Stage Sampler and Krea 2 Resolution Picker** (ComfyUI Manager에서 설치). 모델: krea2_turbo_fp8_scaled / qwen3vl_4b_fp8_scaled / qwen_image_vae
