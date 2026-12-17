# 旅程 JSON

以 `web/data/trip.json` 的空白結構為準。所有頂層陣列及字串欄位都必須保留；版本為 `schemaVersion: 1`。

日期為 `YYYY-MM-DD`；時間是顯示用字串，以目的地當地時間輸入。不自動換時區。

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
- `events[].optional: true`：保留此站於主路線；另提供略過備選站的路線。
- 美食與伴手禮可填 `category` 與公開 `image` URL；例如以分類「採買小物」整理雜貨。不要放需登入或敏感照片連結。
- `couponShortcuts` 可放旅程自己的常逛地名（字串陣列）。公版不預設特定城市的捷徑。
- 共用旅行紀錄和收藏是獨立資料，不寫回本檔；公開的旅行紀錄表單與個人紀錄分開。
