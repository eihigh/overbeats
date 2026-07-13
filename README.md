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
- 2 レーン Canvas エディタと localStorage 保存
- Chart JSON の import/export
- 中央値ベースの Tap tempo と global/range BPM への適用
- 動画再生中のanchor調整に使えるglobal/range対応メトロノーム
- YouTube URL、短縮 URL、video ID の読み込み
- YouTube IFrame Playerとeditorのplay/pause/seek同期
- 250ms再同期と50ms drift補正を行うYouTube時刻補間
- PERFECT/GREAT/GOOD/MISS判定、score、comboの純粋ロジック
- beat pulse、hi-speed、pause menu、resultを備えたPlay mode
- timing、譜面 validation、編集 command の単体テスト

エディタ操作:

- `Space`: プレビュー再生・一時停止
- `1`〜`9`: グリッド選択
- `A S D F` / `J K L ;`: 左右レーンへノート追加
- `ArrowUp` / `ArrowDown`: 前後のグリッドへ移動
- `Enter`: 次のノートを選択
- `Backspace`: 選択ノートを削除。未選択なら前のノートを選択
- `Command/Ctrl + Z`: 元に戻す
- `Command/Ctrl + Shift + Z`: やり直す
- `Tap tempo` 領域にフォーカス中の `Tab`: BPM を計測

Play操作:

- `Space`: 再生・一時停止
- `A S D F` / `J K L ;`: 左右レーン入力
- `ArrowUp` / `ArrowDown`: hi-speedを0.25xずつ変更
- `Escape`: pause menu
