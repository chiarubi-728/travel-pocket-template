# 旅行口袋｜可分享的旅遊網站範本

使用 ChatGPT、Codex、Claude 或 Claude Code，從這份範本建立獨立的旅遊網站。內含旅行時間軸、Google 地圖、可編輯清單與旅行心得，並附日本優惠券與寶可夢水溝蓋資料。

## 行程規劃與共用功能

- **原定行程**保留發布的安排。**旅行紀錄**可逐站改時間、地點、已去過／略過及共用心得；有共用後端才可儲存到雲端。
- **個人紀錄**與舊本機備份不會被上傳，也不會再取代原定行程。
- **共用連結收藏**可按地區、分類、狀態和日期搜尋與篩選，保留未送出的草稿並防止同網址重複收藏。
- **每日路線**可匯出全程或單日地圖標記；混合交通依每站 `travelMode` 分段，也可查看略過備選站的路線。
- 美食支援搜尋分類、伴手禮與採買可加公開照片、優惠券捷徑依旅程自訂；不包含原旅程的照片或私人行程。


## 最簡單的開始方式

**[開啟旅行口袋提示詞產生器](https://travel-pocket-prompt-builder.largebag9.chatgpt.site)**：選旅程人數、要顯示的頁面和編輯方式，再複製產生的提示詞貼給 AI。問答不用登入，也不會上傳輸入內容。

將公開儲存庫連結提供給 AI，或透過 **Code → Download ZIP** 下載完整範本，再貼上 [啟動提示詞](docs/AI-START-PROMPT.txt) 並提供旅行資料。**預設使用 ChatGPT Sites 發布到 `chatgpt.site`，不必先登入 GitHub、建立儲存庫或設定 GitHub Pages。**

有 Sites 工具時，AI 會依當前 Sites 技能建立獨立旅程網站並回傳實際網址，不需先詢問發布平台。若使用者指定其他平台，或環境沒有 Sites 工具／Sites 發布無法完成，再詢問替代方案。其他 AI 工具未必能使用 `chatgpt.site`。

每趟旅行建立獨立專案，結束後保留網站與備份。需要自行維護原始碼時，也可以選用 **Use this template → Create a new repository**；這是選配步驟。

將新專案提供給使用中的 AI 工具，貼上 [啟動提示詞](docs/AI-START-PROMPT.txt)，再提供日期、住宿、航班與想去的地方。個人訂位、聯絡方式及私人心得請保存在個人旅程專案或資料庫，避免提交至公開儲存庫。

GitHub 用來提供範本原始碼；網站發布預設使用 ChatGPT Sites。發布後的存取權限依 Sites 設定處理，跨裝置共用則需完成後端。完整說明見 [Sites 發布指南](docs/SITES-SETUP.md)。

## 開始使用

1. 先讀 `START-HERE.txt`。
2. 把 `docs/AI-START-PROMPT.txt` 貼給 AI，附上完整範本和旅行資料。
3. 只想先看畫面：開 `旅行口袋-單檔預覽.html` 或 `web/index.html`。單檔版已內含 CSS、程式與資料，適合先試用或交給聊天 AI；正式共用請使用完整原始碼。瀏覽器若限制本機儲存／定位，改用以下預覽。

```sh
node scripts/serve.mjs
```

開 `http://127.0.0.1:8080`。本機預覽不需要 npm install、AI API key 或外部套件。Node.js 建議 22 以上。可用 `node scripts/serve.mjs 8081` 指定其他埠。

## 已實作的功能

- 旅程設定：目的地、日期，自動建立最多 60 天的每日時間表。
- 航班、住宿、行程、心得、略過／已去過狀態；新增、編輯、刪除。
- 深海綠／沙色總覽、橫滑日期捷徑、每日路線卡、時間軸，以及獨立的路線圖與口袋清單入口。
- 首頁顯示今天、下一站；使用裝置當地時間，當天預設展開。可切換「旅行紀錄／查看行程」，後者隱藏心得與造訪標記，不會刪除資料。
- 每個地點 Google 地圖、每日多站路線分段；每日可選步行、開車或大眾運輸。混合交通日可用每站地圖另外導航，整天路線依當天選定模式。
- 美食、伴手禮、文章收藏。美食填入緯經度後可顯示直線距離。
- **496 個寶可夢水溝蓋、43 個都道府縣**；GPS／手動地點起點、距離排序、地區／官方日文寶可夢篩選、常見中文別名搜尋、標記去過。資料快照為 2026/12/8，不承諾即時全數。
- **42 筆優惠收藏**：涵蓋日本不同地區與購物平台。保留 2026/12/1 的原整理日期、有效期限、來源和原券連結；不是全部日本優惠券，也沒有把舊券當作永久有效。
- JSON 下載／匯入及列印。本機模式與共用模式顯示不同狀態。
- 共用後端使用版本號防止兩人同時編輯互相蓋掉，衝突時保留未送出草稿供下載。

## 發布網站

### 預設：ChatGPT Sites（chatgpt.site）

將 [啟動提示詞](docs/AI-START-PROMPT.txt) 與完整範本交給具有 Sites 工具的 AI。依 [Sites 發布指南](docs/SITES-SETUP.md)，每趟旅程建立新的 Site 並提供發布網址。原始碼備份、GitHub Pages、自有 Cloudflare 帳號與網域都不是必要的前置步驟。

預設本機保存；需要同行跨裝置共用時，使用 `node scripts/build-sites.mjs`、獨立 D1 與 [Sites 共用驗收](docs/SITES-SETUP.md)。不能只發布靜態檔就宣稱能同步。

### 靜態輸出／本機預覽

```sh
node scripts/build.mjs
```

修改原始碼後可執行 `node scripts/single-file.mjs` 重新產生單檔版；單檔不是另一份需要手工維護的程式。

將 `dist/` 發布到靜態網站空間。資料儲存在使用者的瀏覽器，**不會跨裝置同步**。瀏覽器換裝置、清資料或換網址後，需匯入備份。

用 ChatGPT Sites 時請建立**新的** Site 身分。使用其標準註冊、建置、封裝、發布流程，靜態輸出目錄為 `dist`；每個旅程使用獨立的 Site 專案識別。Cloudflare 的 `wrangler.jsonc` 不會自動套用到 ChatGPT Sites。

### 選配：自有 Cloudflare Worker＋D1

僅在使用者選擇自有 Cloudflare 部署時使用這條路徑。使用 `worker/index.js`、`migrations/0001_trip.sql`、`wrangler.jsonc`，依 [Cloudflare 指南](docs/CLOUD-SETUP.md) 在部署者的帳號建立獨立資料庫與網站；設定檔中的資料庫 ID 為佔位值，正式發布前需替換。

一個部署網址對應一份共用旅程。只有旅程擁有者同意「持有網址者可以編輯」時，才啟用免登入共用寫入。

## 搭配 AI 工具使用

- ChatGPT／Codex：讀 `AGENTS.md`、`docs/AI-HANDOFF.md` 及 `docs/SITES-SETUP.md`，有 Sites 工具就預設發布到 `chatgpt.site`。
- Claude／Claude Code 或其他環境：可接手這份 HTML/CSS/JS；先確認有無 Sites 工具，沒有時才詢問可用的發布方式。若選擇 Claude Artifact，需重新驗證保存、分享及登入限制，不能假定原後端自動相容。
- 只有聊天介面、無法解壓 ZIP 時：優先提供 `AI-START-PROMPT.txt`、`AI-HANDOFF.md`，再上傳或貼上 `web/` 和資料檔，依介面檔案限制分批提供。請 AI 保留所有 42 筆優惠及完整水溝蓋資料。

## 更新資料

```sh
node scripts/update-pokefuta.mjs
```

只讀取官方公開來源並更新水溝蓋資料，不改旅程紀錄；官方結構改變或缺座標時會停止，不猜座標。請更新後重新測試並發布。優惠券需逐張開原頁確認，沒有安全的通用自動續期方式。

`web/data/trip.json` 給 AI 批次編輯；`trip.js` 是直接開啟 HTML 所用的同一份資料。若修改預載資料，需同步兩者。網頁互動儲存寫入本機／雲端，不會自行覆寫原始碼。

## 驗證

```sh
node --test tests/*.test.mjs
node scripts/build.mjs
```

測試範圍與實際結果見 `docs/VALIDATION.md`。正式部署後，仍需以多個裝置確認共用功能。

## 資料與權利

範本提供空白旅程，不含個人訂位、帳號憑證或正式服務識別。優惠券來源、角色名稱與寶可夢圖片的權利屬原權利人，圖片只連到官方圖源，原券條碼不重畫、不裁切。請看 [資料來源](docs/DATA-SOURCES.md)。
