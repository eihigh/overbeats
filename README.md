# overbeats

連打するための 2 レーン音楽ゲーム。

対象画面は横向きタブレット以上（viewport 幅 1024px 以上）。入力遅延と音声同期の制約から、スマートフォンは対応対象外。

- [コンセプト](concept.md)
- [実装計画](IMPLEMENTATION_PLAN.md)

## Development

```sh
npm install
npm run dev
```

検証コマンド:

```sh
npm run typecheck
npm test
npm run build
```

## Implemented

- 整数 millisecond のノートデータ
- global BPM と range BPM のハイブリッド timing
- 2 レーン Canvas エディタとversion付きlocalStorage Library
- Libraryからの新規作成、複製、編集、Play、JSON import/export、確認付き削除
- `#library`、`#editor/<id>`、`#play/<id>`のreload可能なhash route
- Chart JSON の import/export
- 中央値ベースの Tap tempo と global/range BPM への適用
- 動画再生中のanchor調整に使えるglobal/range対応メトロノーム
- YouTube URL、短縮 URL、video ID の読み込み
- YouTube IFrame Playerとeditorのplay/pause/seek同期
- 動画をCanvas背面に表示する既定レイアウトと、保存可能な分離表示切替
- 250ms再同期と50ms drift補正を行うYouTube時刻補間
- PERFECT/GREAT/GOOD/MISS判定、score、comboの純粋ロジック
- beat pulse、hi-speed、pause menu、resultを備えたPlay mode
- `KeyboardEvent.code`ベースで保存されるキーコンフィグ
- timing、譜面 validation、編集 command の単体テスト

エディタ操作:

- `Space`: プレビュー再生・一時停止
- `1`〜`9`: グリッド選択
- `A S D F` / `J K L ;`: 左右レーンへノート追加
- `ArrowUp` / `ArrowDown`: 前後のグリッドへ移動
- 譜面上のwheel / trackpad scroll: snapなしで時間軸を前後へ移動
- 動画duration取得時の縦シークバー: 下端0ms、上端動画終了時刻で直接seek
- `Enter`: 次のノートを選択
- `Backspace`: 選択ノートを削除。未選択なら前のノートを選択
- `Command/Ctrl + Z`: 元に戻す
- `Command/Ctrl + Shift + Z`: やり直す
- `Tap tempo` 領域にフォーカス中の `Tab`: BPM を計測
- `Key config` のスロットを選択後、割り当てたい物理キーを入力

Play操作:

- `Space`: 再生・一時停止
- `A S D F` / `J K L ;`: 左右レーン入力
- `ArrowUp` / `ArrowDown`: hi-speedを0.25xずつ変更
- `Escape`: pause menu

## Chart JSON v1

```json
{
	"version": 1,
	"id": "example-chart",
	"title": "Example velocity",
	"artist": "Example artist",
	"charter": "Example charter",
	"youtubeVideoId": "M7lc1UVf-VE",
	"globalTiming": {
		"bpm": 180,
		"anchorMs": 0
	},
	"timingRanges": [
		{
			"startMs": 10000,
			"endMs": 20000,
			"bpm": 220,
			"anchorMs": 10000
		}
	],
	"notes": [
		{ "timeMs": 1000, "lane": 0 },
		{ "timeMs": 1167, "lane": 1 }
	]
}
```

- 時刻はすべて整数millisecond。
- `bpm`は正数、`anchorMs`は負値を含む整数。
- timing rangeは`startMs`を含み`endMs`を含まない`[startMs, endMs)`。range同士は重複不可。
- range内ではrangeのBPMとanchorを使用し、それ以外ではglobal timingを使用する。
- `lane`は左が`0`、右が`1`。同じ時刻・同じlaneのノートは重複不可。
- export時はtiming rangesを開始時刻順、notesを時刻・lane順に整列する。
