# 唯讀成品與選配打包

需要完整公版原始碼及 Node.js 22 以上，無需安裝 npm 套件。先在專案根目錄用合成旅程試跑，指定一個不存在的輸出目錄。路徑依執行命令的目錄解析，上層目錄要已存在。

```sh
node scripts/build-readonly.mjs examples/readonly/config.json examples/readonly/trip.json ../pocket-demo
```

- 用瀏覽器直接開 `../pocket-demo/travel-pocket.html`，分享單檔時只給這個檔案。
- 純靜態網站只取 `../pocket-demo/static/`，裡面只有 `index.html`，與單檔內容完全相同。原本 Sites 共用版的 Worker、資料庫和設定都不要帶入。這個命令不會發布，發布前須另確認分享範圍。若主機本來就有其他後端或快取，也須另查，不能靠換首頁關閉既有服務。
- 每次換一個新目錄，避免混入上次選的資料。失敗時不交付任何部分。請把輸入與輸出留在公版工作樹之外，避免加入 Git 或誤放進完整公版的 `web/`、`dist/`。
- 一般 `build.mjs`、`single-file.mjs` 仍打包完整範本，`build-sites.mjs` 仍產生共用版。入口下載的完整單檔不含這個打包工具。

## 設定與來源

複製 [設定範例](../examples/readonly/config.json) 和 [合成旅程](../examples/readonly/trip.json) 到工作目錄外再調整。命令三個參數依序為設定檔、已確認可分享的旅程 JSON、新目錄。兩份輸入皆為 UTF-8 JSON。只讀取明確指定的旅程，不載入公版預設旅程、個人備份或線上紀錄。

`mode` 只接受 `readonly`。本機編輯、共編、登入、個別待辦皆不支援。旅伴待辦沿用[原本獨立選配](../addons/traveler-checklists/README.md)，需另外確認寫入權限，暱稱不能驗證身分。

`pages` 必須列出下表全部五個欄位。每個值都是字串 ID 陣列，按列出順序取資料。`[]` 會排除整頁與資料，沒有自動全選。未列出、重複或不認得的設定欄位、錯誤型別、重複或查無資料的選取 ID 都會中止。示範勾選只為驗證打包，並未判斷是否適用任何真實旅程。

| 欄位 | 選取來源 | 作用 |
| --- | --- | --- |
| food | 輸入旅程 food | 美食 |
| gifts | 輸入旅程 gifts | 伴手禮 |
| bookmarks | 輸入旅程 bookmarks | 指定可分享的收藏，含選中交通項目 |
| coupons | web/data/coupons.json 的 items | 公版優惠券快照、地區、門檻、期限、限制與原券連結 |
| lids | web/data/pokefuta.json 的 items | 公版水溝蓋快照、角色、地址、地圖與官方頁 |

`palette` 使用 `default`、`ocean`、`forest`、`tea`、`rose` 之一，或使用物件，完整指定 `ocean`、`palette-bg`、`gold`、`ocean-soft`、`paper`、`line`、`coral`、`ink`、`muted` 九個 #RRGGBB 色碼。換色只在本次開啟有效。

## 交付前核對

旅程遵循 [schemaVersion 1](TRIP-SCHEMA.md)。此命令要求有效起訖日期，最多 60 天，每日日期在範圍內且不重複。可以沒有逐日活動，例如只放住宿。合成範例之外的資料要先自行整理成可分享欄位。

- 固定保留旅名、副標、目的地、日期、航班、住宿和原定行程。逐日順序照輸入，不合併共用紀錄。依 title、date、time、mapQuery、交通方式、備選與造訪狀態產生時間表與公版分段路線。只取「已確認／待確認、已訂位／未訂位、已訂票／未訂票、已預訂／未預訂」等列舉狀態。交通頁依航班、上下車地圖或 transport 標記產生。美食、伴手禮與收藏另取 area、category。
- 不複製旅程原始 JSON、識別碼、note、notes、record、visits、照片、私人聯絡欄位、訂位代碼、憑證或未知欄位。旅程 url、boardingMap、arrivalMap 只接受 HTTPS 的 www.google.com、www.google.com.tw、www.google.co.jp 的 /maps/search/ 搭配 query、maps.google.com 的 / 搭配 q，或 maps.app.goo.gl 英數短連結。重建地圖時丟棄額外參數。其他原始網址省略，建議填 mapQuery 公開地名或地址。核對短網址指到預期地點。
- 不要遺失旅伴必須知道的公開資訊：將已核對可分享的入住規定、集合門口、交通提醒等整理到對應旅程、每日、航班、住宿、站點或已勾選項目的 `publicNote`；官方時刻表、景點網站等可放 `publicUrl`（只接受 HTTPS，無帳密、非預設連接埠、查詢參數或片段）。這些欄位必須明確整理，不會自動從原 note、record 或 url 升格；URL 路徑也必須人工檢查無私人識別字串。原券及已核對的地圖另有各自白名單。
- **白名單無法判讀文字裡的個資。** 若訂位碼寫在標題、時間、地名或地圖查詢裡仍會輸出。勾選與否只影響選配資料，原定行程如有同名餐廳仍會保留。分享前請逐欄檢查，並搜尋實際成品原始內容。唯讀沒有登入或存取管制，取得檔案的人能讀取並複製內容。
- 不啟用 JavaScript 也可看行程、航班、住宿、選配和地圖連結。開啟後依裝置當地時間顯示倒數、今天、下一站或回顧，下一站略過已去過與略過的站，未定時間只列參考。集合提醒只顯示原定、未略過且有時間的明確集合，地圖只取原文地圖或公開查詢地名，不猜測集合位置。多個地區、分類或角色時提供篩選。這版沒有定位、距離排序、照片或個人標記。地圖與原券需使用者點選並連網。優惠券只按快照可解析的截止日提示，出發前另查原券和適用門市。

## 重跑驗收

```sh
node --test tests/*.test.mjs
node --test addons/traveler-checklists/test.mjs
node scripts/build.mjs
node scripts/single-file.mjs
git diff --exit-code -- 旅行口袋-單檔預覽.html
node scripts/build-sites.mjs
node tests/sites-journal.mjs
python tests/readonly-browser.py
```

最後一項需有 Python Playwright 及 Chromium，使用本機暫存目錄與 loopback 靜態伺服器。前一項是舊共用版的記憶體資料庫測試，與唯讀輸出分開。Node 測試覆蓋五類選配的 32 種組合、合成敏感值、無效設定與輸出內容。瀏覽器測試用合成全選行程，檢查單檔與靜態頁、390／1280 寬、開關 JS、日期狀態、地圖、換色、篩選及直接進入 #setup。未選頁面和寫入程式須在原始檔就不存在。若公版調整時間解析或配色，也須同步核對唯讀端。
