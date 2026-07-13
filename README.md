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
- timing、譜面 validation、編集 command の単体テスト

エディタ操作:

- `Space`: プレビュー再生・一時停止
- `1`〜`9`: グリッド選択
- `A S D F` / `J K L ;`: 左右レーンへノート追加
- `ArrowUp` / `ArrowDown`: 前後のグリッドへ移動
- `Enter`: 次のノートを選択
- `Backspace`: 選択ノートを削除。未選択なら前のノートを選択
