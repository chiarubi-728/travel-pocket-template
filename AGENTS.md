# 旅行口袋：AI 開發指引

開始前讀取 `START-HERE.txt`、`docs/AI-HANDOFF.md` 及 `docs/TRIP-SCHEMA.md`。

## 預設發布方式

- 使用者要求建立並發布旅程網站時，預設使用 ChatGPT Sites，取得 `chatgpt.site` 網址。已有可用的 Sites 工具時，不必先詢問發布平台。
- 遵循環境中當前的 Sites 技能與原生工具；新旅程建立新的 Site，既有旅程沿用其專案識別。不得捏造網址或宣稱未完成的部署已成功。
- GitHub 是範本的取得與選配原始碼備份來源。下載或讀取公開範本後即可開發；不要要求先登入 GitHub、建立儲存庫、設定 GitHub Pages 或購買網域。
- 只有使用者指定其他平台，或確認目前沒有 Sites 工具／Sites 發布無法完成時，才詢問替代方案。不要自行切換到 GitHub Pages、Cloudflare、Vercel 或 Netlify，也不要為發布安裝未經選擇的平台工具。
- 使用者只要本機預覽、只儲存或修改範本原始碼時，不要建立或發布示範 Site。此儲存庫本身是可重用範本。
- 發布平台與存取權限分開處理：遵循 Sites 的新站預設及既有站的權限；需要同行共用時確認部署的存取方式符合需求，不自行將私人旅程改為公開。

## 資料與功能

- 預設本機保存；使用者要求跨裝置共用時，在 Sites 內用 `node scripts/build-sites.mjs` 與獨立 D1 部署 `/api/journal`、`/api/bookmarks`，不要求另開 Cloudflare 帳號。參閱 `docs/SITES-SETUP.md`。
- 靜態發布不等於共用同步。未完成並驗證後端時，必須保留本機模式的正確提示。
- 完整範本保留優惠券、水溝蓋、編輯、備份及匯入功能；衍生旅程成品依使用者選項交付，未選資料不打包、唯讀不包含寫入。只要單檔時不部署。新旅程不複用其他旅程的個人資料或服務識別。
- 本機檢查：`node --test tests/core.test.mjs`、`node scripts/build.mjs`。修改網站原始碼後執行 `node scripts/single-file.mjs` 更新單檔預覽。
