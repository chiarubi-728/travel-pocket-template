# 同行免登入共用：獨立 Cloudflare Worker + D1

這是選配。直接開 HTML、純靜態部署都是本機保存；只有完成這裡的後端才會跨裝置共用。每位朋友請使用自己的帳號與新資料庫。

## 前置

- Node.js 22 以上，自己的 Cloudflare 帳號。
- 在解壓後的範本根目錄執行以下指令。
- `wrangler.jsonc` 裡的全零 database_id 是本機測試佔位，不能當作正式資料庫 ID。

## 建立與測試

```sh
npx wrangler login
npx wrangler d1 create my-travel-pocket-db
```

把 create 回傳的 `database_id` 填入 `wrangler.jsonc`，binding 名稱維持 `DB`。若改資料庫名，config 與指令名稱一起改；Worker `name` 換成自己的唯一網站名。不要將 Cloudflare token 放進程式或聊天。

```sh
npx wrangler d1 migrations apply my-travel-pocket-db --local
npx wrangler dev
```

開 Wrangler 印出的本機網址，頁面應顯示「共用雲端已連線」。此時是本機 D1 模擬，不是正式網路共用。

## 發布

```sh
npx wrangler d1 migrations apply my-travel-pocket-db --remote
npx wrangler deploy
```

將回傳 HTTPS 網址傳給同行者。在「設定／備份」確認是共用雲端模式，再建立旅程或匯入 JSON。後端初始為空，靜態 data/trip.js 是預載範本，不會自動變成資料庫紀錄。

若你先在本機規劃，先下載 JSON，開正式網址再匯入，便會寫進正式共用資料庫。

## 正式驗證

1. 手機／無痕視窗 A 建立一筆行程。
2. 裝置 B 開相同 HTTPS 網址，按「重新讀取」，應看到同一筆。
3. A 和 B 同時編輯，後送出的舊版本應收到衝突提醒，不可把先儲存者蓋掉。
4. 下載未送出草稿，重新讀取後將內容合併再儲存。
5. 確認定位許可可用、距離排序正常；GPS 不出現在下載的旅程 JSON。

本機整合測試通過不代表已在朋友帳號部署。網站流量與資料庫成本、額度以朋友自己的 hosting 方案為準。

## 若改用 ChatGPT Sites / Claude

請讓朋友的 AI 讀 `AI-HANDOFF.md`，把 `/api/trip` 與資料表適配到它支援的後端。這裡的 Cloudflare CLI 設定不會自動在另一個平台生效。無法提供共用後端時，保留本機模式並清楚標示，不以 localStorage 冒充同步。

## 官方文件

- [Workers 靜態檔案與 ASSETS binding](https://developers.cloudflare.com/workers/static-assets/binding/)
- [D1 建立與綁定](https://developers.cloudflare.com/d1/get-started/)
- [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)

設定格式核對日期：2026/12/8。後續 CLI 改版請對照官方文件。
