# Desktop Mascot App — Design Spec

## Overview

デスクトップ上を自由に動き回る禅スタイルのアメーバマスコットアプリ。Tauri v2 + SVG動的パス操作で実装。白黒・輪郭重視のミニマルなベクターグラフィックで、豊かな感情表現とユーザーインタラクションを持つ。

## Architecture

```
┌─────────────────────────────┐
│  Tauri (Rust)               │
│  - 透明ウィンドウ管理        │
│  - always-on-top制御         │
│  - クリックスルー制御         │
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

- Tauriが透明・フレームなし・always-on-topのウィンドウを作成
- Webview内でSVGアメーバを描画・アニメーション
- アメーバの外側はクリックスルー（デスクトップ操作を妨げない）
- システムトレイから終了・設定変更

### Tauri Window Configuration

`tauri.conf.json` のウィンドウ設定:
- `transparent: true` — 背景透明
- `decorations: false` — フレームなし
- `alwaysOnTop: true` — 最前面
- `fullscreen: false`, サイズはプライマリモニターの解像度に合わせる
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
- `set_click_through(ignore: bool)` — クリックスルーのオン/オフ切り替え
- `get_screen_size() → { width, height }` — プライマリモニターの解像度取得

**Rust → Frontend (listen):**
- `tray-action(action: string)` — トレイメニュー操作（"reset" / "quit"）
- `display-changed` — 解像度変更通知

## Amoeba Rendering

### Drawing Method

- 8〜12個の制御点を円周上に配置し、ベジェ曲線で結んでアメーバの輪郭を形成
- 各制御点にPerlinノイズで微小な振動を与え、常にぷるぷる動く
- SVG `<path>` の `stroke` で墨絵風の輪郭線を描画（`fill: none`）
- 内部に小さな円で「核」を描画（目のような役割）

### SVG Sizing

- アメーバの基本半径: 40px
- SVG viewBox: `0 0 {screenWidth} {screenHeight}`（画面全体を1つのSVGキャンバスとして使用）
- アメーバの位置はSVG内の `<g transform="translate(x, y)">` で移動
- Perlinノイズパラメータ: frequency=0.01, amplitude=8px（体の振動）、movement wobble: frequency=0.005, amplitude=15px

### Visual Style

- 白黒、輪郭線重視の禅・水墨画的ミニマルスタイル
- `stroke-width`、`stroke-linecap` で筆のような質感
- 背景は透明

## Emotion State Machine

### States

| State | Visual Expression |
|-------|------------------|
| idle | ゆっくりぷるぷる。核がゆるく動く |
| walking | 進行方向にやや伸びる。振動が速くなる |
| sleeping | 振動が極小。核が閉じる（線になる）。"zzz" が浮かぶ |
| surprised | 一瞬膨張してから縮む。核が大きくなる |
| happy | 小刻みにバウンス。核が弧を描く（笑顔） |
| dragged | ドラッグ方向に大きく伸びる。離すとぷるんと戻る |

### State Transitions

- **idle → walking:** ランダムなタイマー（3〜15秒）
- **walking → idle:** 目的地に到達
- **idle → sleeping:** 一定時間操作なし（30秒）
- **any → surprised:** マウスが急接近（速度閾値: 500px/s以上）。優先度: dragged > surprised > happy
- **surprised → walking(flee):** 驚きアニメーション完了後（0.5秒）、マウスから逃げる方向へ移動
- **any → happy:** マウスホバーが1秒以上継続
- **happy → idle:** ホバー終了後2秒
- **any → dragged:** マウスでドラッグ開始
- **dragged → idle:** ドロップ後、弾性アニメーション完了時
- **sleeping → idle:** マウス接近 or クリック

## Interaction System

### Mouse Interactions

| Action | Behavior |
|--------|----------|
| ホバー（なでる） | happy状態に遷移。核が笑顔になる |
| 急接近 | surprised → マウスから逃げる方向に移動 |
| ドラッグ | dragged状態。マウスに追従し、引っ張り方向に伸びる |
| ドロップ | ぷるんと弾性で元の形に戻る。その場でidle |

### Movement System

- ランダムに目的地を選び、そこへ向かって移動（速度: 30〜60px/s）
- 画面端に到達したら反転 or 新しい目的地を選択
- 移動パスは直線ではなく、わずかに蛇行（Perlinノイズで揺らす）
- 到着後、idle状態で数秒〜十数秒待機してから次の移動

### Window Behavior

- Tauriウィンドウは画面全体サイズの透明ウィンドウ
- アメーバ部分のみマウスイベントを受け取る（hit test）
- それ以外の領域はクリックスルー → 通常のデスクトップ操作が可能
- Rust側で `set_ignore_cursor_events` を動的に切り替え

### Hit Testing Strategy

- JS側で `document.onmousemove` を監視し、マウス座標とアメーバ中心の距離を計算
- アメーバの基本半径 + マージン（10px）以内ならアメーバ上と判定
- アメーバ上にマウスが入った時 → `set_click_through(false)` を呼んでイベントを受け取る
- アメーバから離れた時 → `set_click_through(true)` でクリックスルーに戻す
- IPC呼び出しの頻度を抑えるため、状態変化時（enter/leave）のみ呼び出す（毎フレームではない）
- 注意: click-through有効時は `mousemove` がWebViewに届かない可能性がある。対策として、アメーバ周辺にわずかなマージン領域を常にクリック可能に保ち、マウス進入を検知する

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

- 画面解像度変更時 → `display-changed` イベントでウィンドウサイズを再取得して移動範囲を更新
- アメーバが画面外に出た場合 → 画面内にクランプ
