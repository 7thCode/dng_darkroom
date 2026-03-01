import { app, BrowserWindow, ipcMain, dialog } from "electron";
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import started from "electron-squirrel-startup";

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

// ネイティブアドオンの読み込み
// Viteのバンドルを避けるためcreateRequireを使用
const _require = createRequire(__filename);
const nativeAddonPath = app.isPackaged
  ? path.join(process.resourcesPath, "native", "index.js")
  : path.resolve(app.getAppPath(), "..", "native", "index.js");
const nativeAddon = _require(nativeAddonPath);

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 900,
    minHeight: 700,
    titleBarStyle: "hiddenInset",
    backgroundColor: "#0f0f1a",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }
};

// IPC ハンドラ登録
function registerIpcHandlers() {
  // ファイル選択ダイアログ
  ipcMain.handle("dialog:openFile", async () => {
    const result = await dialog.showOpenDialog({
      title: "DNGファイルを選択",
      filters: [
        { name: "DNG Files", extensions: ["dng", "DNG"] },
        {
          name: "RAW Files",
          extensions: ["dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf"],
        },
        { name: "All Files", extensions: ["*"] },
      ],
      properties: ["openFile"],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    return result.filePaths[0];
  });

  // 保存先選択ダイアログ
  ipcMain.handle("dialog:saveFile", async (_event, defaultName: string) => {
    const result = await dialog.showSaveDialog({
      title: "JPEGファイルの保存先を選択",
      defaultPath: defaultName,
      filters: [{ name: "JPEG Files", extensions: ["jpg", "jpeg"] }],
    });

    if (result.canceled || !result.filePath) {
      return null;
    }

    return result.filePath;
  });

  // DNG→JPEG変換
  ipcMain.handle(
    "dng:convert",
    async (_event, inputPath: string, outputPath: string) => {
      try {
        const result = nativeAddon.convertDngToJpeg(inputPath, outputPath);
        return { success: true, data: result };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return { success: false, error: message };
      }
    },
  );

  // DNG情報取得
  ipcMain.handle("dng:info", async (_event, inputPath: string) => {
    try {
      const info = nativeAddon.getDngInfo(inputPath);
      return { success: true, data: info };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, error: message };
    }
  });

  // バッファベース変換（プレビュー用）
  ipcMain.handle("dng:preview", async (_event, inputPath: string) => {
    try {
      const inputBuffer = fs.readFileSync(inputPath);
      const jpegBuffer = nativeAddon.convertDngBufferToJpeg(inputBuffer);
      // Base64でレンダラに返す
      const base64 = Buffer.from(jpegBuffer).toString("base64");
      return { success: true, data: `data:image/jpeg;base64,${base64}` };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, error: message };
    }
  });

  // ファイルをBase64で読み込む（出力プレビュー用）
  ipcMain.handle("file:readBase64", async (_event, filePath: string) => {
    try {
      const buffer = fs.readFileSync(filePath);
      const base64 = buffer.toString("base64");
      return { success: true, data: `data:image/jpeg;base64,${base64}` };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, error: message };
    }
  });

  // Base64データURLをファイルに書き込む（露出補正済み画像の保存用）
  ipcMain.handle(
    "file:writeBase64",
    async (_event, filePath: string, dataUrl: string) => {
      try {
        // "data:image/jpeg;base64,..." の base64 部分だけ取り出す
        const base64 = dataUrl.split(",")[1];
        if (!base64) {
          return { success: false, error: "無効なデータURLです" };
        }
        const buffer = Buffer.from(base64, "base64");
        fs.writeFileSync(filePath, buffer);
        return { success: true };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return { success: false, error: message };
      }
    },
  );
}

app.on("ready", () => {
  registerIpcHandlers();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
