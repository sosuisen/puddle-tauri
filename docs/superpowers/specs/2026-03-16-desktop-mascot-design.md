# Desktop Mascot App — Design Spec

## Overview

デスクトップ上を自由に動き回る禅スタイルのアメーバマスコットアプリ。Tauri v2 + SVG動的パス操作で実装。白黒・輪郭重視のミニマルなベクターグラフィックで、豊かな感情表現とユーザーインタラクションを持つ。

## Architecture

```
┌─────────────────────────────┐
│  Tauri (Rust)               │
│  - 小型透明ウィンドウ管理     │
│  - always-on-top制御         │
│  - ウィンドウ位置制御(IPC)    │
│  - システムトレイ            │
└──────────┬──────────────────┘
           │ IPC (invoke/listen)
┌──────────▼──────────────────┐
│  Webview (HTML/JS/SVG)      │
│  - アメーバ描画 (SVG path)   │
│  - アニメーションループ       │
│  - 感情ステートマシン        │
│  - ドラッグ操作              │
└─────────────────────────────┘
```

- Tauriがアメーバサイズの小型透明ウィンドウを作成（約120x120px）
- ウィンドウがアメーバに追従して画面上を移動（`set_position()` via IPC）
- Webview内でSVGアメーバを描画・アニメーション
- ウィンドウ全体がアメーバ領域なのでクリックスルー制御は不要
- システムトレイから終了・設定変更

### Tauri Window Configuration

`tauri.conf.json` のウィンドウ設定:
- `transparent: true` — 背景透明
- `decorations: false` — フレームなし
- `alwaysOnTop: true` — 最前面
- `width: 120, height: 120` — アメーバを収めるサイズ
- `resizable: false`
- `skipTaskbar: true` — タスクバーに表示しない
- `shadow: false` — ウィンドウの影を無効化（`set_shadow(false)` をsetupで呼ぶ）
- Windows (WebView2) では透明ウィンドウに既知の制限あり — 必要に応じて背景色を `rgba(0,0,0,0)` に設定し、WebView2の透明化オプションを有効にする

### Animation Loop

- `requestAnimationFrame` で駆動（ディスプレイリフレッシュレートに同期）
- 各フレームの処理順序:
  1. ステートマシンの更新（タイマー・遷移チェック）
  2. 移動位置の更新
  3. Perlinノイズによる制御点の振動更新
  4. SVGパスの再描画
- アイドル時のCPU負荷を抑えるため、sleeping状態ではフレームレートを間引く（3フレームに1回更新）

### IPC Contract

**Frontend → Rust (invoke):**
- `move_window(x: f64, y: f64)` — ウィンドウ位置をデスクトップ座標で移動
- `set_window_rect(x: f64, y: f64, width: f64, height: f64)` — 位置とサイズを一括変更（dragged/dropped時。上方向に伸ばす場合はY座標も同時に上へずらす必要があるため一括操作）
- `get_screen_size() → { width, height }` — プライマリモニターの解像度取得

**Rust → Frontend (listen):**
- `tray-action(action: string)` — トレイメニュー操作（"reset" / "speed-up" / "speed-down" / "quit"）

**Note:** 画面解像度変更は `get_screen_size` を5秒ごとにポーリングして検知（Tauriに組み込みイベントなし）

## Amoeba Rendering

### Drawing Method

- 8〜12個の制御点を円周上に配置し、ベジェ曲線で結んでアメーバの輪郭を形成
- 各制御点にPerlinノイズで微小な振動を与え、常にぷるぷる動く
- SVG `<path>` の `stroke` で墨絵風の輪郭線を描画（`fill: none`、`pointer-events: none`）
- 輪郭と同じ形のほぼ透明なヒットエリアパス（`fill: rgba(0,0,0,0.01)`、`pointer-events: fill`）を背後に配置し、マウスイベントを受け取る
- 目は縦棒（`stroke-linecap: round`の縦線）を2つ描画。状態に応じて形状が変化（×印、下弧、上弧など）
- `getControlPoints`はradiusXとradiusYを個別に受け取り、楕円変形に対応

### SVG Sizing

- アメーバの基本半径: 40px
- SVG viewBox: 通常 `0 0 120 120`（ウィンドウサイズに一致）。dragged時は `0 0 120 180` に拡大
- アメーバはSVGの中心（60, 60）に描画。デスクトップ上の移動はウィンドウ自体の `set_position()` で行う
- Perlinノイズパラメータ: frequency=0.01, amplitude=8px（体の振動）、movement wobble: frequency=0.005, amplitude=15px

### Visual Style

- 白黒、輪郭線重視の禅・水墨画的ミニマルスタイル
- `stroke-width`、`stroke-linecap` で筆のような質感
- 背景は透明

## Emotion State Machine

### States

| State | Visual Expression |
|-------|------------------|
| idle | ゆっくりぷるぷる。目は縦棒。ゆるく動く |
| walking | 進行方向にやや伸びる。振動が速くなる。目（縦棒）が進行方向へ7pxシフト |
| sleeping | 横に広がり縦に潰れて寝そべる（scaleY=0.4〜0.65, scaleX=1.2〜1.4）。目が下向き弧（閉じ目）。口が小さなo形で開閉。"zzz"が段階的に大きく浮遊（Comic Sans）。体・口が同じ呼吸周期で変動 |
| waking | 前半: 体は寝そべったまま、目が水平線（- -）に変化。後半: 体が元の形に戻る。（1.2秒）。zzz・口は非表示 |
| surprised | 目が~（波線）。クリック時のみ発動（0.75秒）。sleeping以外の状態からのみ |
| happy | 小刻みにバウンス。目が上向き弧（笑顔） |
| dragged | 摘ままれて上に伸びる。ウィンドウを上方向に120→180pxに拡大（`set_window_rect`でY座標も上へずらす）。SVGのviewBoxも120x180に拡大し、描画位置を下にオフセット。マウスに追従移動。クリックと5pxの移動閾値で区別 |
| dropped | ぺちゃんと縦に潰れてから弾性で元の形に戻る（0.4秒）。復帰時にウィンドウ・viewBoxを120x120に戻す |

### State Transitions

- **idle → walking:** ランダムなタイマー（3〜15秒）
- **walking → idle:** 目的地に到達
- **any → sleeping:** マウスがアメーバの近くに60秒間来ない（mouseenter/mouseleaveで計測）。sleepタイマーは状態遷移で消えず、マウス接近でのみクリア
- **sleeping → waking:** クリックのみ。マウスホバーでは起きない
- **waking → idle:** wakingアニメーション完了後（1.2秒）自動遷移
- **any(sleeping以外) → surprised:** クリック（mousedown→mouseup、5px未満の移動）
- **surprised → walking(flee):** 驚きアニメーション完了後（0.75秒）、マウスから逃げる方向へ移動
- **idle/walking → happy:** マウスホバーが1秒以上継続
- **happy → idle:** ホバー終了後2秒
- **any → dragged:** ドラッグ（mousedown後5px以上移動）
- **dragged → dropped:** マウスボタン離した時
- **dropped → idle:** 潰れ→弾性復帰アニメーション完了時（0.4秒）
- **キーボード:** `s`キーで強制sleeping
- **sleeping → idle:** マウス接近（mouseenter）

## Interaction System

### Mouse Interactions

| Action | Behavior |
|--------|----------|
| ホバー（なでる） | happy状態に遷移。目が上向き弧（笑顔）になる |
| クリック | surprised状態に遷移。目が×印。その後逃走 |
| ドラッグ（5px以上移動） | dragged状態。摘ままれて縦に伸び、マウス位置へウィンドウごと追従移動 |
| ドロップ | dropped状態。ぺちゃんと縦に潰れ、弾性で元の形に戻ってidle |

### Movement System

- ランダムに目的地を選び、そこへ向かって移動（速度: 30〜60px/s）
- 画面端に到達したら反転 or 新しい目的地を選択
- 移動パスは直線ではなく、わずかに蛇行（Perlinノイズで揺らす）
- 到着後、idle状態で数秒〜十数秒待機してから次の移動

### Window Behavior

- アメーバサイズの小型透明ウィンドウ（120x120px）
- ウィンドウ全体がアメーバ領域 → クリックスルー制御は不要
- アメーバの移動に合わせてRust側で `set_position()` を呼びウィンドウを移動
- マウスイベントはWebView内で直接受け取れる（ウィンドウ = アメーバ領域のため）

### System Tray

- トレイアイコンから右クリックメニュー
- メニュー項目: 感情リセット / 速度調整 / 終了

## Project Structure

```
mascot/
├── src-tauri/
│   ├── src/
│   │   ├── main.rs          # ウィンドウ生成・トレイ・IPC
│   │   └── lib.rs           # Tauri commands
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── icons/
├── src/
│   ├── index.html           # HTMLエントリポイント
│   ├── main.js              # アプリ初期化・モジュール結合
│   ├── amoeba.js            # SVG描画・パス変形
│   ├── state-machine.js     # 感情ステートマシン
│   ├── movement.js          # 移動・パス計算
│   ├── interaction.js       # マウスイベント処理
│   ├── perlin.js            # Perlinノイズ
│   └── style.css            # 最小限のスタイル
└── package.json
```

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Framework | Tauri v2 |
| Frontend | Vanilla JS (no framework) |
| Rendering | SVG + JS dynamic path manipulation |
| Build | Vite |
| Test | Vitest |

## Testing Strategy

- **State machine:** 各状態遷移が正しく発火するかユニットテスト
- **Movement logic:** 画面端での反転、目的地到達判定
- **Rendering:** 手動の目視確認（ブラウザで開発中にプレビュー）

## Startup Behavior

- 起動時、画面中央にアメーバを配置
- idle状態で開始し、数秒後にランダム移動を開始

## Scope & Limitations

- プライマリモニターのみで動作（マルチモニター非対応）
- 位置の永続化なし（毎回中央から開始）
- ユーザーカスタマイズ（色・サイズ変更）は初期スコープ外
- パフォーマンス目標: idle時 CPU 2%以下
- ピクセル値はすべて論理ピクセル（CSS px）。高DPI環境ではブラウザ/Tauriが自動スケーリング

## Error Handling

- 画面解像度変更時 → 5秒ポーリングで検知し、ウィンドウサイズを再取得して移動範囲を更新
- アメーバが画面外に出た場合 → 画面内にクランプ
