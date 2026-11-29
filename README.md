# xcx-scratch2maqueen

Scratch2Maqueen を Xcratch から読み込んで使うための拡張機能です。
Maqueen Lite／Maqueen Lite V5 ロボットカーを、Scratch2Maqueen ファームウェアを書き込んだ micro:bit 経由で Bluetooth 制御します。

- 拡張 ID：`scratch2maqueen`
- 配布ファイル：`dist/scratch2maqueen.mjs`（単体で動作する ES モジュール。`blockClass` と `entry` を export）
- 接続方式：環境で自動切替。Web Bluetooth がある環境（Chrome／Edge）では Web Bluetooth、それ以外では Scratch Link（デスクトップ版 Scratch Link、および iPad の Scrub が内蔵する ScratchLinkKit）
- 公開後の URL（予定）：`https://naominix.github.io/xcx-scratch2maqueen/dist/scratch2maqueen.mjs`

## 使い方

1. micro:bit に Scratch2Maqueen ファームウェアの HEX を書き込みます（scratch2maqueen リポジトリの firmware-v1.1.0 以降。V5 の色変更ブロックには第2段階対応ファームウェアが必要です）
2. Xcratch の拡張機能読み込みで、この `.mjs` の URL を指定します（ローカル確認時はローカルサーバー等で配信してください）
3. エディタ左下の接続ボタン、または「Maqueen に接続する」ブロックを実行し、デバイス選択で micro:bit を選びます

## ブロック

従来の Scratch2Maqueen と同じブロック一式に加えて、接続用ブロック（接続する／切断する／接続している?）と、Maqueen Lite V5 専用グループにヘッドライトの色変更ブロック（左／右、赤・緑・黄・青・紫・シアン・白・消灯）があります。

底面ライト（WS2812、4灯）のブロックもあります：全部の色をカラーピッカーで指定、1灯ずつ指定、虹色に流す（拡張側のタイマーで色相を回すアニメーション。色を手動で指定するか消灯すると止まります）、消灯。両車体共通で使えます（対応ファームウェアが必要）。

色を指定した側は色が優先され、指定していない側は従来の LED 入/切ブロックが効きます。従来車体では色ブロックは何もしません。

## 備考

- scratch-vm 組み込み版（scratch2maqueen リポジトリの PR #2）と本 .mjs 版の両形式に対応します。プロトコルとファームウェアは共通です
- 検証状況：Node 上のモックで getInfo・送信フレーム・受信フレーム解析を確認済み。Xcratch 実機確認はこれからです
