# 旅行口袋｜把排好的行程做成旅行手冊

把自己的 Excel、試算表連結或文字行程交給 AI，做成互動網頁檔、PDF 或可分享的網站。可以沿用原版，也可以調整版面、配色和功能。使用這份範本不需要購買網域或準備 AI API key。

[看成品示範](https://travel-pocket-prompt-builder.largebag9.chatgpt.site/demo-okinawa-palette.html) · [已有成品，直接修改](docs/PROMPT-EXAMPLES.md)

## 複製這段給 AI

把下面這段話和你的行程一起傳給 AI。已經在同一個對話提供過行程，就直接貼這段。

```text
請用 https://github.com/chiarubi-728/travel-pocket-template 的 main 最新版製作我的旅行口袋。
先讀 AGENTS.md、START-HERE.txt 和 docs/AI-START-PROMPT.txt，依照裡面的說明處理。
先看我的行程，只問還缺的資料和偏好，一次問完。列出適用的選配，讓我自己決定。
新成品預設唯讀。分享版請排除訂位代號、證件及私人聯絡資料。未經我同意不要上線。
交付時先說明怎麼開，再附檔案或實際網址。若讀不到專案，請告訴我需要附哪個檔案。
```

**AI 讀不到 GitHub？** [下載完整 ZIP](https://github.com/chiarubi-728/travel-pocket-template/archive/refs/heads/main.zip)，直接附給 AI。若只要互動網頁檔，也可以解壓縮後只附「旅行口袋-單檔預覽.html」和行程。AI 不收 HTML 時，將範本副檔名改成 `.txt`。不必公開你的試算表。

## 想拿到什麼？

| 成品 | 怎麼使用 | 編輯方式 |
| --- | --- | --- |
| 互動網頁檔 | 下載一個 HTML，用瀏覽器開，傳檔案給旅伴 | 唯讀或在自己的瀏覽器修改。每人各一份 |
| PDF 行程手冊 | 傳檔案、離線看或列印。地圖連結需網路 | 固定內容，修改後重新產生 |
| 線上網站 | AI 要能實際發布。確認能開啟的人，再分享網址 | 唯讀、本機修改或跨裝置共編。共編需另設資料庫與權限 |

## 有哪些功能可選？

| 功能 | 預設與可調整項目 |
| --- | --- |
| 旅程首頁與時間軸 | 依行程顯示航班、住宿、每日安排與地圖。互動版支援出發倒數、今天／下一站與路線匯出 |
| 外觀 | 沿用原版，風格和配色可分開指定。互動版可切換配色 |
| 交通與訂票 | 有資料才顯示，保留上下車地圖、時間與訂位狀態 |
| 美食與伴手禮 | 選用後獨立列出，可指定分類與地圖 |
| 日本優惠券 | 選用後依地區、門市與旅行日期核對。37 筆，2026/12/21 複查 |
| 寶可夢水溝蓋 | 選用後可按地區整理。互動版可依角色、距離篩選。496 個，2026/12/8 快照 |
| 編輯與備份 | 新成品預設唯讀。可編輯版可匯入、匯出 JSON。共編時原定行程、共用紀錄和本機個人紀錄分開 |
| [旅伴身分與各自待辦](addons/traveler-checklists/README.md) | 僅完整專案的進階選配。1～16 人，可取暱稱、同步清單。需有 D1 的網站，預設關閉 |

PDF 的選配以章節呈現。優惠券和水溝蓋是資料快照，出發前請核對[來源與限制](docs/DATA-SOURCES.md)。每趟旅行請另建專案，私人行程和憑證不要放進公開儲存庫。

## 預覽、發布與維護

- **下載後開始使用**　[快速開始](START-HERE.txt) · [完整啟動提示詞](docs/AI-START-PROMPT.txt) · [常用修改指令](docs/PROMPT-EXAMPLES.md)
- **本機預覽**　開啟 [旅行口袋-單檔預覽.html](旅行口袋-單檔預覽.html) 可看空白公版。也可用 Node.js 22 以上執行 `node scripts/serve.mjs`，再開啟 `http://127.0.0.1:8080`，免安裝套件。
- **網站發布**　[ChatGPT Sites 與共編](docs/SITES-SETUP.md) · [自選 Cloudflare](docs/CLOUD-SETUP.md)
- **自行開發**　[行程格式](docs/TRIP-SCHEMA.md) · [文件索引與更新流程](docs/README.md)

想跟著問答一步步完成？[開啟旅行口袋提示詞產生器](https://travel-pocket-prompt-builder.largebag9.chatgpt.site)
