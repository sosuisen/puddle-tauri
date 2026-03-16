# Color Sensing Feature — Design Spec

## Overview

アメーバが現在位置の画面色を検知し、明るさに応じて外見と行動を変える機能。暗い場所では活発に明るい場所を探し、明るい場所ではのんびり過ごす。

## Color Sampling

### Rust IPC: `get_screen_color`

- Win32 API `GetDC(NULL)` + `GetPixel` でスクリーン座標の色を取得
- アメーバ中心（ウィンドウ座標 + 60px）から上下左右に30px離れた4点をサンプリング（アメーバ本体を避ける）
- 4点のRGBをグレースケール変換（`0.299R + 0.587G + 0.114B`）し平均値を返す
- IPC: `get_screen_color(x: f64, y: f64) → { brightness: f64 }` （0〜255）
- 各4点の個別の明るさも返す: `{ brightness: f64, top: f64, right: f64, bottom: f64, left: f64 }`

### フロントエンド: 500msポーリング

- `setInterval` で500msごとに `get_screen_color` を呼ぶ
- 結果の `brightness` と各方向の明るさを保持

## Visual Changes

### 輪郭線の色切り替え

- `brightness < 128` → 輪郭線・目・口・zzzをすべて白（`#fff`）に
- `brightness >= 128` → 輪郭線・目・口・zzzをすべて黒（`#000`）に
- ヒットエリアの色は変更不要（ほぼ透明のまま）

## Mode System

### 休憩モード（brightness >= 128）

- 通常動作（既存の仕様どおり）
- 移動速度: 0.6倍（のんびり）
- sleepタイマー: 累計カウンター方式。休憩モード中のみカウントアップし、探索モード中は一時停止。マウス接近でリセット。累計30秒に達し、現在休憩モードならsleepingに移行
- sleepingから3分で自動的にwaking→idle（目覚まし）
- idle待機時間: 3〜15秒

### 探索モード（brightness < 128）

- 移動速度: 1.5倍
- sleepタイマー: 無効化（眠らない）
- idle待機時間: 1〜3秒（短い）
- 目的地選択: 4点のうち最も明るい方向にバイアスをかける

### モード変化による覚醒

- 休憩モードでsleeping中に色が変化して暗くなった場合（brightness < 128）、waking状態を経て起き、探索モードに切り替わる
- 色ポーリングはsleeping中も動作し続ける

### 探索疲労

- 探索モードが3分（180秒）連続すると、疲労で強制sleeping
- マウス不在条件なし（無条件で眠る）
- sleepingから起きたら探索タイマーをリセット

## Movement: 明るい方向への移動

- 4点（上・右・下・左）の明るさを比較
- 最も明るい方向に向かってバイアスした目的地を選ぶ
- 具体的には: ランダム目的地を生成した後、最も明るい方向へ100px分オフセット

## Implementation Scope

### New Files
- なし（既存ファイルへの変更のみ）

### Modified Files
- `src-tauri/src/lib.rs` — `get_screen_color` コマンド追加、Windows用の`windows` crateまたは直接FFI
- `src-tauri/Cargo.toml` — Windows API依存追加
- `src/main.js` — モードシステム、色ポーリング、速度・タイマー制御
- `src/amoeba.js` — 輪郭色の動的切り替え
- `src/movement.js` — 明るい方向へのバイアス付き目的地選択

### Testing
- モードシステムのユニットテストは困難（画面色依存）
- movement.jsのバイアス付き目的地選択はテスト可能
