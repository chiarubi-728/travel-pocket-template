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
- 行程、航班與住宿都可選填 **訂位狀態** `bookingStatus`（`candidate`, `pending`, `booked`, `ticketed`）、`bookingFollowUp`（100 字以內，如「加人待回覆」）及 `bookingDeadline`（YYYY-MM-DD）。這些欄位不影響遊玩紀錄。
- 行程可選填 `boardingPoint`（200 字以內）；可用上車點地圖與地點地圖區分起訖位置。
- 住宿可選填 `rooms`, `bookedGuests`, `plannedGuests`（正整數），依序為房間數、訂單登記人數、實際預計入住人數。舊備份不需要新增欄位。
- `flights` / `stays` 元素：`id`、`title`、`date`、`time`、`note`、`url`、`mapQuery`。日期與時間用字串表示，可寫住宿區間。
- `food` / `gifts` / `bookmarks` 元素：`id`、`title`、`area`、`note`、`url`、`mapQuery`。
- 美食可選 `latitude`、`longitude`，必須一起填有效數字；無座標時不估距離。
- `visits`：水溝蓋官方 ID 對應布林，例如 `{"174": true}`。純巡禮標記，不存 GPS。
- 網頁互動會保存到本機或後端；不會覆寫上述 JSON。預載旅程修改 JSON 時，同步 `.js`：`window.TRAVEL_DATA=window.TRAVEL_DATA||{};window.TRAVEL_DATA.trip=<同一份JSON>;`。
- 從網頁匯出的 JSON 可以直接再匯入，不需手動轉成 `.js`。
