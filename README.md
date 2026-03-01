# DNG → JPEG Converter

DNG（Digital Negative）ファイルをJPEGに変換するRustネイティブライブラリと、それを評価するためのElectronデスクトップアプリケーション。

## プロジェクト構成

```
jpeg/
├── native/          # Rust napi-rs ネイティブアドオン
│   ├── src/lib.rs   # 変換ロジック + N-APIバインディング
│   ├── Cargo.toml   # Rust依存関係
│   └── package.json # npm設定
│
├── electron-app/    # Electron 評価用GUIアプリ
│   ├── src/
│   │   ├── main.ts      # メインプロセス + IPCハンドラ
│   │   ├── preload.ts   # contextBridge API公開
│   │   ├── renderer.ts  # UIロジック
│   │   └── index.css    # スタイリング
│   ├── index.html       # メインUI
│   └── package.json
│
└── README.md
```

## セットアップ

### 前提条件

- **Rust** (1.85+)
- **Node.js** (18+)
- **CMake** (ビルドに必要)

### ネイティブライブラリのビルド

```bash
cd native
npm install
PATH="$HOME/.cargo/bin:$PATH" CMAKE_POLICY_VERSION_MINIMUM=3.5 npm run build
```

### Electronアプリの起動

```bash
cd electron-app
npm install
npm start
```

## パッケージング

[Electron Forge](https://www.electronforge.io/) を使用してアプリをパッケージングします。

### 配布パッケージの作成（推奨）

```bash
cd electron-app
npm run make
```

プラットフォームに応じた配布パッケージが `electron-app/out/make/` に生成されます。

| プラットフォーム | 出力形式                                                  |
| ---------------- | --------------------------------------------------------- |
| macOS            | `.zip`（`out/make/zip/darwin/`）                          |
| Windows          | Squirrel インストーラー（`out/make/squirrel.windows/`）   |
| Linux            | `.deb` / `.rpm`（`out/make/deb/` または `out/make/rpm/`） |

### アプリバンドルのみ作成

インストーラーなしで `.app` バンドルだけを生成したい場合：

```bash
cd electron-app
npm run package
```

出力先: `electron-app/out/DNG to JPEG-darwin-arm64/`

### 注意事項

- **ネイティブアドオンのビルドが必要**: パッケージングの前に `native/` のビルドを完了させてください
- **ネイティブアドオンの同梱**: `forge.config.ts` で `extraResource: ['../native']` を指定しており、`native/` フォルダがそのままアプリバンドルに含まれます
- **コード署名（macOS）**: 署名なしの場合、初回起動時に Gatekeeper の警告が表示されることがあります。その場合は右クリック→「開く」で起動してください

## ネイティブライブラリ API

```typescript
// ファイルパスベースの変換
convertDngToJpeg(inputPath: string, outputPath: string): ConvertResult

// メモリ上のバッファベース変換
convertDngBufferToJpeg(buffer: Buffer): Buffer

// ファイル情報取得
getDngInfo(inputPath: string): DngInfo
```

## ライセンス

MIT
