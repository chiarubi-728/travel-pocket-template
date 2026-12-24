# 文件索引與維護流程

| 要做什麼 | 從哪裡看 |
| --- | --- |
| 第一次使用、選 HTML／網址／PDF | [快速開始](../START-HERE.txt) · [公版首頁](../README.md) |
| 交給 AI 建成這趟旅行 | [可複製的啟動提示詞](AI-START-PROMPT.txt) · [AI 開發交接](AI-HANDOFF.md) · [行程 JSON 格式](TRIP-SCHEMA.md) |
| 只讀行程、依指定 ID 打包選配 | [唯讀靜態網站與單檔](READONLY.md) |
| 修改既有旅行、升級或轉成網站 | [八組常用修改指令](PROMPT-EXAMPLES.md) |
| 發布或讓同行跨裝置共編 | [ChatGPT Sites](SITES-SETUP.md) · [自選 Cloudflare](CLOUD-SETUP.md) |
| 啟用旅伴暱稱與個人待辦 | [進階選配安裝、限制及測試](../addons/traveler-checklists/README.md) |
| 查優惠券、水溝蓋的來源與日期 | [資料來源](DATA-SOURCES.md) · [優惠券複查紀錄](COUPON-AUDIT-2026-12-21.md) |
| 重跑測試、驗證共用後端 | [驗證與歷史紀錄](VALIDATION.md) |

## 哪份檔案才是原始版本？

- **公版以 GitHub `main` 為準。** 日常修改在 `web/`；`web/data/trip.json` 是預載的空白旅程，須與直接開網頁使用的 `trip.js` 同步。優惠券和水溝蓋也各有同名 JSON／JS，兩者要一致。`PACKAGE-INFO.json` 記錄套件快照的筆數與日期。
- **生成檔不要手改。** `node scripts/build.mjs` 生成靜態 `dist/`；`node scripts/single-file.mjs` 把公版做成「旅行口袋-單檔預覽.html」。共編版本才用 `node scripts/build-sites.mjs` 產生 Sites Worker；`worker/`、`drizzle/` 和 `migrations/` 是後端與資料庫設定。
- **ZIP 是完整原始碼，不是公開網址。** GitHub 的 **Code → Download ZIP** 會包含該版本已提交的原始碼、文件與單檔，不含本機 `dist/`、資料庫狀態或 Git 歷史。需要後端的選配由新旅程先行安裝，不加到其他輸出。
- **入口下載是獨立快照。** 網站下載的 `.txt` 內是公版的單檔 HTML，不會跟著 GitHub 自動更新；不同旅程的成品也不會隨公版更新。產生單檔時會加入 UTF-8 BOM，讓瀏覽器直接讀取 TXT 也能辨識中文。公開入口換版時，用合併後的單檔原樣更新下載檔，並同步更新版本化的下載檔名與連結。

## 修改後怎麼確認？

1. 改原始碼或資料，勿從私人旅程直接複製資料檔。優惠券逐張核對原券；水溝蓋可用 `node scripts/update-pokefuta.mjs` 更新官方快照。資料更新後一併核對 `PACKAGE-INFO.json` 與文件所列筆數、日期。
2. Node.js 22 以上，先產生單檔，再測試與建置：

   ```sh
   node scripts/single-file.mjs
   node --test tests/*.test.mjs
   node --test addons/traveler-checklists/test.mjs
   node scripts/build.mjs
   ```

3. 看單檔和靜態版是否都能開、範本是否維持空白。共用功能有變更時，另跑 [模擬資料庫測試](VALIDATION.md)；正式部署後，用兩個獨立瀏覽器確認資料同步和私人紀錄未同步。
4. 需要交付 ZIP 時，確認下載並解開的是預期版本，包含 `START-HERE.txt`、`docs/`、`web/`、單檔與需要的建置設定，沒有 `.env`、資料庫狀態、部署識別或私人行程。如有更新入口下載，再下載一次，逐位元比對該檔與 GitHub 單檔；只看檔名不算驗證。
