# overbeats 実装計画

## 1. MVP の完成条件

YouTube 動画を選び、2 レーンの譜面をキーボードで作成し、その譜面を同じブラウザ上で最後までプレイできる状態を MVP とする。

MVP に含めるもの:

- YouTube IFrame Player API による動画の読み込み、再生、一時停止、シーク
- global BPM と範囲指定 BPM を併用できる譜面
- 2 レーン、tap note のみの譜面データ
- コンセプトに記載したキーボード中心の譜面エディタ
- Tab 連打による BPM 推定と BPM・拍アンカーの直接編集
- プレイ画面、入力判定、コンボ、スコア、結果表示
- エディタ用・プレイ用のキーコンフィグ
- JSON の import/export とブラウザへの自動保存
- GitHub Pages などの静的ホスティングへのデプロイ

MVP に含めないもの:

- アカウント、譜面投稿、サーバー、ランキング
- 停止、スクロール速度変更などの途中イベント
- ロングノート、同一レーン同時ノート、オンライン対戦
- モバイル・タッチ操作
- YouTube 以外の音源

対応画面は viewport 幅 1024px 以上の横向きタブレット・デスクトップとする。縦積みレイアウトは設けず、1023px 以下ではアプリを起動せず非対応画面を表示する。入力遅延と音声同期の制約から、スマートフォンは画面幅を満たす場合も動作保証対象外とする。

## 2. 技術方針

- Vanilla HTML/CSS/JavaScript の ES Modules で実装する。UI フレームワークは導入しない。
- Vite を開発サーバー、テスト、静的ビルドに使う。
- JavaScript ファイルに JSDoc 型を記述し、TypeScript 7 の `checkJs` で型検査する。
- Vitest で時間変換、クオンタイズ、編集操作、判定を単体テストする。
- 描画は DOM ではなく Canvas 2D を使う。高密度な連打でもノーツ数に比例した DOM 更新を発生させない。
- アプリ状態は plain object と小さな store で管理し、ドメインロジックは DOM、Canvas、YouTube API から分離する。
- 外部ランタイム依存は YouTube IFrame Player API のみに抑える。

想定コマンド:

```sh
npm run dev
npm run test
npm run typecheck
npm run build
```

## 3. 時間と譜面のモデル

### 3.1 millisecond と timing range

ノート位置と編集位置は動画先頭を 0 とする整数 millisecond で保持する。BPM はノート位置そのものではなく、編集グリッドと拍表示を導出するために使う。

- `globalTiming`: 譜面全体の既定 BPM と四分音符拍の位相を持つ。
- `timingRanges`: `[startMs, endMs)` の区間だけ global を上書きする。
- range 同士は重複させない。range がない時刻では常に global を使う。
- `anchorMs`: 四分音符拍が存在する基準時刻。global、range ごとに独立して持ち、負値も許可する。
- range の初期 `anchorMs` は `startMs` とし、必要なら直接調整できる。
- 4/4 拍子固定。

時刻 `timeMs` で有効な timing は以下で決める。

```text
effectiveTiming(timeMs) =
  range where startMs <= timeMs < endMs, if present
  globalTiming, otherwise
```

音価の分母を `denominator` としたとき、グリッド間隔とグリッド候補は以下で求め、最後に整数 millisecond へ丸める。

```text
intervalMs = 60000 / bpm * 4 / denominator
gridTimeMs(n) = round(anchorMs + n * intervalMs)
```

| キー | 音価 | denominator |
| --- | --- | ---: |
| 1 | 1/4 | 4 |
| 2 | 1/8 | 8 |
| 3 | 1/16 | 16 |
| 4 | 1/32 | 32 |
| 5 | 1/64 | 64 |
| 6 | 1/6 | 6 |
| 7 | 1/12 | 12 |
| 8 | 1/24 | 24 |
| 9 | 1/48 | 48 |

クオンタイズ時は有効区間内にある候補だけを採用する。range 境界付近では、現在区間と隣接区間からそれぞれ直前・直後の候補を生成し、絶対時間差が最小のものを選ぶ。同距離なら未来側を優先する。これにより BPM の切り替わりをまたぐ移動でもグリッドを飛ばさない。

### 3.2 JSON スキーマ

```json
{
  "version": 1,
  "id": "local-uuid",
  "title": "Chart title",
  "artist": "Artist",
  "charter": "Charter",
  "youtubeVideoId": "dQw4w9WgXcQ",
  "globalTiming": {
    "bpm": 180,
    "anchorMs": 1250
  },
  "timingRanges": [
    {
      "startMs": 30000,
      "endMs": 45000,
      "bpm": 200,
      "anchorMs": 30000
    }
  ],
  "notes": [
    { "timeMs": 1250, "lane": 0 },
    { "timeMs": 1417, "lane": 1 }
  ]
}
```

制約:

- `version` は必須。読み込み時に未知の version は拒否する。
- 時刻値は整数、`bpm > 0`、`timeMs >= 0`、`lane` は `0 | 1`。
- range は `startMs >= 0`、`endMs > startMs` とし、相互に重複させない。隣接は許可する。
- timingRanges は `startMs` の昇順、notes は `timeMs`、次に `lane` の昇順で保存する。
- 同じ `timeMs` と `lane` の組み合わせは 1 件まで。同時刻の左右同時押しは許可する。
- import 時は構造と値を検証し、不正データは編集状態へ反映しない。

## 4. アプリ構成

単一ページ内に `Library`、`Editor`、`Play`、`Result` の 4 view を持つ。URL hash で view と譜面 ID を表し、リロード可能にする。

```text
/
├── index.html
├── package.json
├── jsconfig.json
├── vite.config.js
├── src/
│   ├── main.js
│   ├── styles.css
│   ├── app/
│   │   ├── router.js
│   │   └── store.js
│   ├── chart/
│   │   ├── constants.js
│   │   ├── schema.js
│   │   ├── timing.js
│   │   ├── quantize.js
│   │   └── repository.js
│   ├── youtube/
│   │   └── player.js
│   ├── editor/
│   │   ├── editor.js
│   │   ├── commands.js
│   │   ├── renderer.js
│   │   └── tap-tempo.js
│   ├── game/
│   │   ├── game.js
│   │   ├── judge.js
│   │   ├── renderer.js
│   │   └── score.js
│   ├── input/
│   │   ├── bindings.js
│   │   └── keyboard.js
│   └── views/
│       ├── library-view.js
│       ├── editor-view.js
│       ├── play-view.js
│       └── result-view.js
└── test/
    ├── timing.test.js
    ├── quantize.test.js
    ├── editor-commands.test.js
    ├── judge.test.js
    └── schema.test.js
```

責務の境界:

- `chart`: 譜面形式、時刻変換、永続化。ブラウザ UI を知らない。
- `editor/commands`: 現在位置と notes を受け取り、新しい編集状態を返す純粋関数。
- `game/judge`: 入力時刻と未判定 notes から判定結果を返す純粋関数。
- `renderer`: 状態を読むだけで、譜面やスコアを変更しない。
- `youtube/player`: IFrame API を Promise ベースの小さな adapter に閉じ込める。
- `input`: 物理キーから action への変換を担当し、Editor と Play は物理配列を知らない。

## 5. 画面と操作仕様

### 5.1 Library

- ローカル保存済み譜面をタイトル、動画 ID、更新日時で一覧表示する。
- `New chart`、`Import JSON`、`Edit`、`Play`、`Export`、`Delete` を提供する。
- 初回起動時は動作確認用のサンプル譜面を 1 件作成する。
- 保存先は version 付きの localStorage。譜面本文と設定は別 key にする。

### 5.2 Editor

レイアウト:

- 左: YouTube source と再生コントロール。任意で動画を分離表示する
- 中央: YouTube player 全面に重ねる 2 レーンの縦スクロール譜面。判定位置を固定し、時間軸側を動かす
- 右: 曲情報、global timing、timing range 一覧、grid、現在 ms、選択ノート、保存状態
- 画面下: 操作説明ではなく、現在の action と割り当てキーを示すコンパクトなステータスバー

編集状態:

```text
positionMs: number
selectedNote: { timeMs, lane } | null
gridDenominator: number
isPlaying: boolean
```

コマンド仕様:

- `Space`: YouTube の play/pause。再生開始時は選択を解除する。
- `Enter`: 全レーンから `timeMs > positionMs` の最小時刻へ移動し、その時刻のノートを選択する。同時刻に 2 件あれば lane 0 を先に選ぶ。
- `Backspace`、選択あり: 選択ノートを削除し、位置は維持、選択を解除する。
- `Backspace`、選択なし: 全レーンから `timeMs < positionMs` の最大時刻へ移動し、そのノートを選択する。同時刻に 2 件あれば lane 0 を先に選ぶ。
- `1` から `9`: 対応する grid を選ぶ。
- lane action: `positionMs` に最も近い有効 grid 時刻へ対象 lane のノートを置く。同じ lane に既存ノートがあれば、空くまで未来方向へ grid 1 個ずつ進める。追加したノートを選択し、position もその時刻へ移す。
- `ArrowUp`: timing range 境界を考慮した次の grid 時刻へ移動する。
- `ArrowDown`: timing range 境界を考慮した前の grid 時刻へ移動する。0 ms 未満には移動しない。
- 譜面上の wheel / trackpad scroll: grid に snap せず、Canvas の時間スケールに沿って連続 millisecond で移動する。下方向は未来、上方向は過去とし、Play 中は無視する。
- YouTube duration を取得できた場合は譜面横に縦シークバーを表示する。下端を 0 ms、上端を動画終了時刻とし、整数 millisecond で直接 seek する。
- 再生中は Space とプレイ停止用 UI 以外の編集コマンドを無視する。
- input、textarea、select にフォーカス中はグローバルショートカットを発火しない。

クオンタイズ計算は浮動小数点で行い、保存直前に整数 ms へ丸める。同距離ルールは未来側を採用する。

Tap tempo:

- 専用の `Tap tempo` 入力領域がフォーカスを持つ間だけ Tab をテンポ入力として扱う。
- 直近 8 タップの時刻を保持し、間隔の中央値から BPM を算出する。
- 2 秒以上空いたら履歴をリセットする。
- 算出 BPM は候補として表示し、適用先を global または選択中 range から選んで `Apply` する。誤タップで既存 BPM を即時破壊しない。
- global の BPM・anchor と、range の開始・終了・BPM・anchor は数値入力でも編集できる。
- `Add range` は現在位置を start、global BPM を初期 BPM として作成する。終了位置を指定するまでは draft とし、譜面保存対象にしない。
- range の追加・変更時は重複を即時検証し、重複中は Apply を無効にする。

### 5.3 Play

- Editor、Play とも YouTube player 全面に Canvas を重ねる。動画の分離表示は任意とし、フォーカスが iframe に奪われないよう overlay 側で入力を取る。
- 開始前に 3、2、1 のカウントダウンを表示し、ユーザー操作を起点に動画再生する。
- ノーツは上から判定線へ落下する細い棒として描画する。
- 現在時刻の effective timing が示す四分音符の位相から背景ガイドの opacity を周期変化させ、BPM range 内でも拍を見失いにくくする。
- `ArrowUp` / `ArrowDown` で hi-speed を段階変更する。範囲は `0.5x` から `4.0x`、刻みは `0.25x`。
- hi-speed はノーツの見かけの移動距離だけを変え、判定時刻は変えない。
- プレイ中のレーン入力は config 済みの複数キーを同じ lane action に集約する。
- `Escape` で一時停止メニューを開き、再開または終了できる。

YouTube 同期:

- 描画ループは `requestAnimationFrame` で動かす。
- 基準時刻は YouTube の `getCurrentTime()` とする。
- API 呼び出し値はフレーム単位で滑らかでないため、取得時の `performance.now()` と再生状態を使ってフレーム間を補間する。
- 250 ms ごとに YouTube 時刻と補間時刻を比較し、差が 50 ms を超えたら基準を補正する。
- seek、pause、buffering、再生速度変化時は補間基準を即時リセットする。

### 5.4 判定とスコア

初期判定幅:

| 判定 | 絶対時間差 |
| --- | ---: |
| PERFECT | 45 ms 以下 |
| GREAT | 90 ms 以下 |
| GOOD | 140 ms 以下 |
| MISS | 140 ms 超過 |

- 入力時は同じ lane の未判定ノートのうち、判定幅内で時間差の絶対値が最小のものを判定する。
- 候補が同距離なら時刻が早いノートを優先する。
- 現在時刻が note 時刻 + 140 ms を過ぎた未判定ノートは MISS にする。
- 空打ちはスコアとコンボに影響させない。入力フィードバックのみ表示する。
- PERFECT/GREAT/GOOD はそれぞれ 1000/700/300 点、MISS は 0 点。
- 最大スコアを `notes.length * 1000` とし、結果画面では得点率、各判定数、最大コンボを表示する。
- GOOD 以上でコンボ継続、MISS でコンボを切る。

### 5.5 Key config

action 単位で `KeyboardEvent.code` を保存する。文字ではなく物理キー位置を使い、特殊配列でも設定画面で意図した位置を選べるようにする。

初期値:

```text
game.laneLeft:  KeyA, KeyS, KeyD, KeyF
game.laneRight: KeyJ, KeyK, KeyL, Semicolon
editor.laneLeft:  KeyA, KeyS, KeyD, KeyF
editor.laneRight: KeyJ, KeyK, KeyL, Semicolon
```

- 各 lane に 1 個以上、任意個数のキーを割り当て可能にする。
- action 内の重複は禁止する。
- Play の左右 lane 間の重複は禁止する。
- 予約操作との衝突を保存前に表示する。
- `Reset defaults` を用意する。

## 6. 実装フェーズ

### Phase 0: 開発基盤

成果物:

- [x] Vite、Vitest、TypeScript 7 の設定
- [x] HTML shell、CSS variables、ES Modules entry point
- [x] `dev`、`test`、`typecheck`、`build` scripts

受け入れ条件:

- [x] 各 npm script が成功する。
- [x] `dist/` を静的サーバーで開き、初期画面が表示される。
- [x] JSDoc の不正な型代入で typecheck が失敗することを一度確認できる。

### Phase 1: Chart core

実装内容:

- [x] chart typedef と version 1 validator
- [x] millisecond 正規化と effective timing の解決
- [x] global/range の grid 候補生成、最近傍 grid、前後 grid の計算
- [x] localStorage への自動保存と復元
- [x] JSON import/export

受け入れ条件:

- [x] 全 9 grid でノート位置が整数 ms として保存される。
- [x] range 内では range BPM、範囲外では global BPM の grid が選ばれる。
- [x] range 境界の直前・境界上・直後で effective timing と前後 grid が正しい。
- [x] 不正な lane、BPM、重複 note、重複 range、未知 version を拒否する。
- [x] 保存した譜面がリロード後に同一内容で復元される。

### Phase 2: Editor core

実装内容:

- [x] `editor/commands` の純粋関数
- [x] キーボード dispatcher
- [x] Canvas 譜面表示と現在位置、選択表示
- [x] undo/redo を command 実行前後の state snapshot で実装する。履歴上限は 100

受け入れ条件:

- [x] concept に記載された全編集操作をキーボードだけで実行できる。
- [x] 既存位置への連続入力で、同一 lane のノーツが有効 BPM の grid 間隔で未来へ並ぶ。
- [x] 連続入力が range 境界を越えると、次のノートから切り替わった BPM の grid に従う。
- [x] 再生中に編集コマンドを押しても state が変化しない。
- [x] undo/redo で追加、削除、global timing、timing range の変更を戻せる。

### Phase 3: YouTube とテンポ調整

実装内容:

- [x] YouTube adapter と API loading/error state
- [x] editor の play/pause/seek 同期
- [x] Tap tempo UI
- [x] 動画再生中に anchor を合わせるメトロノーム
- [x] global timing、timing range の編集 UI
- [x] YouTube URL から video ID を抽出する helper

受け入れ条件:

- [x] 通常 URL、短縮 URL、video ID のいずれでも動画を読み込める。
- [x] 動画の一時停止位置と editor の position 表示が一致する。
- [x] 120 BPM 相当の Tab 入力から妥当な候補値が得られる。
- [x] BPM 候補を global と選択中 range のどちらにも適用できる。
- [x] メトロノームが effective timing の BPM、anchor、range 切替へ追従する。
- [x] 無効、埋め込み禁止、削除済み動画で復帰可能なエラー UI を表示する。

### Phase 4: Play core

実装内容:

- [x] Canvas lane renderer と beat pulse
- [x] YouTube 時刻補間
- [x] judge、score、combo
- [x] hi-speed と pause menu
- [x] result view

受け入れ条件:

- [x] 判定境界の直前、境界上、直後を unit test で区別できる。
- [x] 同 lane の高密度ノーツでも各入力が別ノートに 1 回だけ割り当たる。
- [x] hi-speed 変更で判定結果が変化しない。
- [ ] seek/buffering 後にノーツ表示と動画時刻が再同期する。
- [x] 1 曲完走後に判定合計が総ノーツ数と一致する。

### Phase 5: Key config と Library

実装内容:

- [x] key capture UI、衝突検証、設定保存
- [x] chart 一覧、新規作成、複製、削除
- [x] import/export UX と確認 dialog
- [x] サンプル譜面

受け入れ条件:

- [x] ブラウザ再起動後も譜面が残る。
- [x] ブラウザ再起動後もキー設定が残る。
- [x] 特殊配列を想定し、表示文字が変わっても設定した `code` による action が発火する。
- [x] 不正 JSON の import で既存データが失われない。
- [x] 削除は確認後のみ実行される。

### Phase 6: 仕上げと公開

実装内容:

- [x] tablet landscape 1024x768、desktop 1280x720 と 1920x1080 での responsive 調整
- [x] 譜面領域と lane action を `100dvh` 内へ収める
- [x] devicePixelRatio 対応 Canvas
- [x] visibility change、フォーカス喪失、YouTube error の処理
- [x] GitHub Actions で test/typecheck/build
- [ ] GitHub Pages deploy workflow
- [x] README に起動方法と操作を記載
- [x] README に譜面 JSON 仕様を記載

受け入れ条件:

- [ ] Chrome、Firefox、Safari の現行版で主要フローを手動確認する。
- [ ] 1,000 notes の譜面を 60 fps 目標で表示できる。
- [ ] タブ切り替え時に自動 pause し、復帰時に勝手に再生しない。
- [ ] CI が成功し、公開 URL でサンプル譜面を編集・プレイできる。

## 7. テスト戦略

単体テストを厚くする領域:

- [x] integer millisecond の正規化
- [x] global/range の effective timing 解決と境界条件
- [ ] 全 grid の候補生成、クオンタイズ、同距離ルール
- [x] editor command の追加、衝突時繰り上げ、選択、削除、移動
- [x] chart validator
- [ ] chart migration entry point
- [x] 判定窓の境界、候補選択、MISS 掃き出し
- [x] score と combo
- [x] tap tempo の中央値、reset 条件
- [ ] key binding の重複検証

手動確認が必要な領域:

- [ ] YouTube autoplay 制約と iframe error
- [ ] 音声と Canvas の体感同期
- [ ] 高密度連打時の視認性と入力感
- [ ] 特殊配列での key capture
- [ ] ブラウザ間の keyboard event と Canvas 表示

Phase 4 完了後に、global 180 BPM から range 240 BPM へ変化する 1/32 と、global 160 BPM に range 変動を含む 1/24 の検証用譜面を作り、境界前後の見た目、入力、判定を比較する。

## 8. 主要リスクと対策

### YouTube 時刻精度

`getCurrentTime()` は音ゲー判定用 clock として完全ではない。MVP では定期取得と `performance.now()` 補間で現実的な精度を狙う。実機でズレが安定して残る場合は、譜面の `anchorMs` とは別に端末別の `inputCalibrationMs` と `visualCalibrationMs` を設定へ追加する。

### iframe の入力フォーカス

YouTube iframe を直接操作するとキーイベントを失う。プレイ開始後は Canvas overlay をフォーカス可能にし、player controls は非表示にする。Editor では iframe 操作後に editor surface へフォーカスを戻す導線を設ける。

### 高密度譜面の視認性

ノーツを細い棒だけにせず、四分拍 pulse、補助線、lane 発光、判定線上の入力 flash を組み合わせる。まず 3 種類の検証譜面で評価し、色や残像などの装飾はその後に調整する。

### localStorage の喪失

自動保存だけに依存せず、常に JSON export を提供する。将来サーバー投稿を追加しても chart schema と repository interface を維持し、保存先だけ交換できる構造にする。

## 9. MVP 後の拡張順

1. 入力・表示キャリブレーション
2. 譜面プレビューと難易度メタデータ
3. 停止やスクロール速度変更を持つ timing event
4. IndexedDB への移行と下書き履歴
5. 投稿 API、認証、譜面 ID のサーバー管理
6. ランキング、リプレイ、不正対策

サーバー機能を追加する際も、YouTube 動画 ID と譜面データだけを保持し、音源や動画ファイルは保存しない。