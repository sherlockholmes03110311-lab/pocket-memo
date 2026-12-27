# Copilot Instructions for ポケットメモ

このリポジトリは GitHub Pages で公開する、ビルド不要のシンプルなスマホ向け Web メモ帳アプリです。

## 技術構成
- Vanilla HTML / CSS / JavaScript のみ（外部ライブラリやビルドツールは原則使わない）
- UI・コメント・メッセージは日本語で統一する
- データはブラウザの `localStorage` に保存する（バックエンド不要）

## ファイルの役割
- `index.html`: 画面構造・セマンティック HTML
- `style.css`: デザインシステム（CSS 変数によるライト/ダーク両対応・レスポンシブ）
- `app.js`: メモの CRUD・検索・ピン留め・コピー・削除Undo・テーマ切り替え
- `README.md`: 使い方と GitHub Pages 公開手順

## 開発時の注意点
- スマホ幅（360px〜）での操作性を最優先にし、`safe-area-inset-*` や `16px` 以上の入力文字サイズを維持する
- 相対パス（`./style.css`, `./app.js`）を使用し、GitHub Pages のサブパス配下でそのまま動作するようにする
- 既存の `localStorage` キー互換性を壊す場合は移行処理を入れる
