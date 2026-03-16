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

## Amoeba Rendering

### Drawing Method

- 8〜12個の制御点を円周上に配置し、ベジェ曲線で結んでアメーバの輪郭を形成
- 各制御点にPerlinノイズで微小な振動を与え、常にぷるぷる動く
- SVG `<path>` の `stroke` で墨絵風の輪郭線を描画（`fill: none`）
- 内部に小さな円で「核」を描画（目のような役割）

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

- **idle → walking:** ランダムなタイマー（数秒〜十数秒）
- **walking → idle:** 目的地に到達
- **idle → sleeping:** 一定時間操作なし（30秒程度）
- **any → surprised:** マウスが急接近
- **any → happy:** マウスホバーでなでる
- **any → dragged:** マウスでドラッグ開始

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
│   ├── index.html           # エントリポイント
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

## Error Handling

- 画面解像度変更時 → ウィンドウサイズを再取得して移動範囲を更新
- マルチモニター → プライマリモニターのみで動作（スコープ限定）
