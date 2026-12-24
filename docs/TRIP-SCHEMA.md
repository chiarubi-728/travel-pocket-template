# 旅程 JSON

以 `web/data/trip.json` 的空白結構為準。所有頂層陣列及字串欄位都必須保留；版本為 `schemaVersion: 1`。

每趟旅程請給不同的 `id`，避免同一瀏覽器把它們當成同一趟。日期為 `YYYY-MM-DD`；時間是顯示用字串，以目的地當地時間輸入。不自動換時區。

```json
{
  "schemaVersion": 1,
  "id": "my-trip",
  "title": "我的旅行",
  "subtitle": "這次想慢慢走",
  "destination": "目的地",
  "startDate": "2027-01-01",
  "endDate": "2027-01-01",
  "flights": [],
  "stays": [],
  "days": [{
    "id": "day-2027-01-01",
    "date": "2027-01-01",
    "title": "抵達與散步",
    "mode": "walking",
    "events": [{
      "id": "event-unique-id",
      "title": "到住宿放行李",
      "time": "15:00 起",
      "mapQuery": "完整住宿名稱與城市",
      "note": "入住時間仍待確認",
      "record": "",
      "status": "planned"
    }]
  }],
  "food": [],
  "gifts": [],
  "bookmarks": [],
  "visits": {},
  "notes": ""
}
```

- `days[].mode`：`walking` / `driving` / `transit`。
- `events[].status`：`planned` / `done` / `skipped`。略過不刪除紀錄，會移出每日路線。
- `flights` / `stays` 元素：`id`、`title`、`date`、`time`、`note`、`url`、`mapQuery`。日期與時間用字串表示，可寫住宿區間。
- `food` / `gifts` / `bookmarks` 元素：`id`、`title`、`area`、`note`、`url`、`mapQuery`。
- 美食可選 `latitude`、`longitude`，必須一起填有效數字；無座標時不估距離。
- `visits`：水溝蓋官方 ID 對應布林，例如 `{"174": true}`。純巡禮標記，不存 GPS。
- 網頁互動會保存到本機或後端；不會覆寫上述 JSON。預載旅程修改 JSON 時，同步 `.js`：`window.TRAVEL_DATA=window.TRAVEL_DATA||{};window.TRAVEL_DATA.trip=<同一份JSON>;`。
- 從網頁匯出的 JSON 可以直接再匯入，不需手動轉成 `.js`。

## 選用欄位

- `events[].travelMode`：前一站到這一站使用的交通方式。不填沿用當天設定。
- `events[].confirmation`：公開可顯示的訂票或訂位狀態，例如「已確認」「待確認」，不填則不顯示；不要填私人訂位代號。獨立於 `status`。航班、住宿和收藏也可帶此欄。
- `events[].boardingMap`、`events[].arrivalMap`：分別是上車與下車地圖的 HTTP(S) 網址；`events[].url` 可放時刻或訂票資訊。相同欄位也能放在航班、住宿與交通收藏。一般的 `mapQuery` 不會自動當成上／下車點。
- `events[].transport: true`：把尚未有上下車地圖的交通行程也列進「交通與訂票」。有上下車地圖的站點或收藏、已有的航班也會列入；都沒有就不顯示交通頁。
- `events[].optional: true`：保留此站於主路線；另提供略過備選站的路線。
- 美食與伴手禮可填 `category` 與公開 `image` URL；例如以分類「採買小物」整理雜貨。不要放需登入或敏感照片連結。
- `couponShortcuts` 可放旅程自己的常逛地名（字串陣列）。公版不預設特定城市的捷徑。
- 共用旅行紀錄和收藏是獨立資料，不寫回本檔；公開的旅行紀錄表單與個人紀錄分開。

- 唯讀打包器可選 `publicNote` 與 `publicUrl`：旅行、每日、各站、航班、住宿及已選項目的公開說明和官方連結。必須先確認可分享；不自動複製原始 note、record 或 url。詳見 [唯讀打包指南](READONLY.md)。

## 集合提醒

原定行程明確寫了時間和地點才整理成當天的普通站點，例如 `title: "飯店大廳集合"`、`time: "08:30"`。有原文提供的地圖搜尋名稱／地址可填 `mapQuery`，也可以把原文的 Google Maps 網址放在 `url`。沒有就不填，不要猜集合時間、地點或網址。當天的「今天／下一站」會在最前面顯示；其他天不顯示。不需要額外欄位或修改現有編輯功能。
