import { contextBridge, ipcRenderer, webUtils } from 'electron';

// レンダラプロセスに公開するAPI
contextBridge.exposeInMainWorld('dngApi', {
  // ファイル選択ダイアログを開く
  openFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFile'),

  // 保存先選択ダイアログを開く
  saveFile: (defaultName: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:saveFile', defaultName),

  // DNG→JPEG変換（ファイルパスベース）
  convert: (
    inputPath: string,
    outputPath: string,
  ): Promise<{ success: boolean; data?: unknown; error?: string }> =>
    ipcRenderer.invoke('dng:convert', inputPath, outputPath),

  // DNG ファイル情報を取得
  getInfo: (
    inputPath: string,
  ): Promise<{ success: boolean; data?: unknown; error?: string }> =>
    ipcRenderer.invoke('dng:info', inputPath),

  // DNG プレビュー生成（Base64 JPEG）
  getPreview: (
    inputPath: string,
  ): Promise<{ success: boolean; data?: string; error?: string }> =>
    ipcRenderer.invoke('dng:preview', inputPath),

  // ドロップされたファイルのパスを取得
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),

  // ファイルをBase64で読み込む（出力プレビュー用）
  readBase64: (
    filePath: string,
  ): Promise<{ success: boolean; data?: string; error?: string }> =>
    ipcRenderer.invoke('file:readBase64', filePath),

  // Base64データURLをファイルに書き込む（露出補正済み画像の保存用）
  writeBase64: (
    filePath: string,
    dataUrl: string,
  ): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke('file:writeBase64', filePath, dataUrl),
});
