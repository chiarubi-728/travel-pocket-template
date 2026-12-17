CREATE TABLE IF NOT EXISTS pocket_records (
  kind TEXT NOT NULL CHECK(kind IN ('journal','bookmarks')),
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision >= 1),
  deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(kind,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS pocket_bookmark_url ON pocket_records(json_extract(data,'$.url'))
  WHERE kind='bookmarks' AND deleted=0;
