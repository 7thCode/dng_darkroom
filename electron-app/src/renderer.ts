import './index.css';

// Type declaration for the preload API
declare global {
  interface Window {
    dngApi: {
      openFile: () => Promise<string | null>;
      saveFile: (defaultName: string) => Promise<string | null>;
      convert: (
        inputPath: string,
        outputPath: string,
      ) => Promise<{ success: boolean; data?: any; error?: string }>;
      getInfo: (
        inputPath: string,
      ) => Promise<{ success: boolean; data?: any; error?: string }>;
      getPreview: (
        inputPath: string,
      ) => Promise<{ success: boolean; data?: string; error?: string }>;
      getPathForFile: (file: File) => string;
      readBase64: (
        filePath: string,
      ) => Promise<{ success: boolean; data?: string; error?: string }>;
      writeBase64: (
        filePath: string,
        dataUrl: string,
      ) => Promise<{ success: boolean; error?: string }>;
    };
  }
}

// ── State ──
let selectedFilePath: string | null = null;
let originalInputDataUrl: string | null = null;
let originalOutputDataUrl: string | null = null;

// ── DOM Elements ──
const dropZone = document.getElementById('drop-zone')!;
const fileInfoBadge = document.getElementById('file-info-badge')!;
const fileNameEl = document.getElementById('file-name')!;
const clearFileBtn = document.getElementById('clear-file')!;
const controlsSection = document.getElementById('controls')!;
const qualitySlider = document.getElementById('quality-slider') as HTMLInputElement;
const qualityValue = document.getElementById('quality-value')!;
const exposureSlider = document.getElementById('exposure-slider') as HTMLInputElement;
const exposureValue = document.getElementById('exposure-value')!
const previewBtn = document.getElementById('preview-btn')!;
const convertBtn = document.getElementById('convert-btn')!;
const progressSection = document.getElementById('progress-section')!;
const progressFill = document.getElementById('progress-fill')!;
const progressText = document.getElementById('progress-text')!;
const previewSection = document.getElementById('preview-section')!;
const inputPreview = document.getElementById('input-preview') as HTMLImageElement;
const outputPreview = document.getElementById('output-preview') as HTMLImageElement;
const inputLoading = document.getElementById('input-loading')!;
const outputPlaceholder = document.getElementById('output-placeholder')!;
const resultSection = document.getElementById('result-section')!;
const infoSection = document.getElementById('info-section')!;

// ── Helpers ──
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

// Canvas APIを使って露出補正を適用し、imgElementに反映する
function applyExposure(imgEl: HTMLImageElement, sourceDataUrl: string, ev: number): void {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    if (ev !== 0) {
      const factor = Math.pow(2, ev);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imageData.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i]     = Math.min(255, Math.round(d[i]     * factor));
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * factor));
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * factor));
        // alpha(d[i+3]) はそのまま
      }
      ctx.putImageData(imageData, 0, 0);
    }
    imgEl.src = canvas.toDataURL('image/jpeg', 0.95);
  };
  img.src = sourceDataUrl;
}

function getCurrentEv(): number {
  return parseInt(exposureSlider.value, 10) / 10;
}

function formatEv(ev: number): string {
  const sign = ev > 0 ? '+' : ev < 0 ? '' : '±';
  return `${sign}${ev.toFixed(1)} EV`;
}

// 露出補正をCanvasで適用し、DataURLとしてPromiseで返す
function applyExposureToDataUrl(sourceDataUrl: string, ev: number): Promise<string> {
  return new Promise((resolve) => {
    if (ev === 0) {
      resolve(sourceDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const factor = Math.pow(2, ev);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imageData.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i]     = Math.min(255, Math.round(d[i]     * factor));
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * factor));
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * factor));
      }
      ctx.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.95));
    };
    img.src = sourceDataUrl;
  });
}

function getBaseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || filePath;
}

function show(el: HTMLElement) {
  el.classList.remove('hidden');
}

function hide(el: HTMLElement) {
  el.classList.add('hidden');
}

// ── File Selection ──
async function selectFile() {
  console.log('[DNG] selectFile called');
  try {
    const filePath = await window.dngApi.openFile();
    console.log('[DNG] openFile result:', filePath);
    if (filePath) {
      handleFileSelected(filePath);
    }
  } catch (err) {
    console.error('[DNG] openFile error:', err);
  }
}

async function handleFileSelected(filePath: string) {
  console.log('[DNG] handleFileSelected:', filePath);
  selectedFilePath = filePath;

  // UI更新
  fileNameEl.textContent = getBaseName(filePath);
  show(fileInfoBadge);
  hide(resultSection);

  // プレビューセクション表示
  show(previewSection);
  inputPreview.src = '';
  outputPreview.src = '';
  show(outputPlaceholder);
  hide(inputLoading);

  // ファイル情報取得
  const infoResult = await window.dngApi.getInfo(filePath);
  if (infoResult.success && infoResult.data) {
    show(infoSection);
    const data = infoResult.data;
    document.getElementById('info-file-size')!.textContent = formatBytes(
      data.fileSize,
    );
    document.getElementById('info-is-raw')!.textContent = data.isRaw
      ? '✅ はい'
      : '❌ いいえ';
    document.getElementById('info-is-image')!.textContent = data.isImage
      ? '✅ はい'
      : '❌ いいえ';
    document.getElementById('info-is-supported')!.textContent = data.isSupported
      ? '✅ サポート済み'
      : '⚠️ 未サポート';
  }

  // 入力プレビュー自動生成
  await loadInputPreview(filePath);
}

async function loadInputPreview(filePath: string) {
  show(inputLoading);
  try {
    const result = await window.dngApi.getPreview(filePath);
    if (result.success && result.data) {
      originalInputDataUrl = result.data;
      applyExposure(inputPreview, originalInputDataUrl, getCurrentEv());
    }
  } catch (err) {
    console.error('プレビュー読み込みエラー:', err);
  } finally {
    hide(inputLoading);
  }
}

function clearFile() {
  selectedFilePath = null;
  originalInputDataUrl = null;
  originalOutputDataUrl = null;
  // 露出スライダーをリセット
  exposureSlider.value = '0';
  exposureValue.textContent = formatEv(0);
  hide(fileInfoBadge);
  hide(previewSection);
  hide(resultSection);
  hide(infoSection);
  hide(progressSection);
}

// ── Preview ──
async function generatePreview() {
  if (!selectedFilePath) {
    alert('先にDNGファイルを選択してください');
    return;
  }

  previewBtn.setAttribute('disabled', '');
  show(inputLoading);

  try {
    const result = await window.dngApi.getPreview(selectedFilePath);
    if (result.success && result.data) {
      inputPreview.src = result.data;
    } else {
      console.error('プレビュー生成エラー:', result.error);
    }
  } finally {
    hide(inputLoading);
    previewBtn.removeAttribute('disabled');
  }
}

// ── Convert ──
async function convertFile() {
  if (!selectedFilePath) {
    alert('先にDNGファイルを選択してください');
    return;
  }

  // 出力先を入力ファイルと同じディレクトリに自動設定
  const outputPath = selectedFilePath.replace(/\.[^.]+$/, '.jpg');
  if (!outputPath || outputPath === selectedFilePath) {
    alert('出力パスの生成に失敗しました');
    return;
  }

  // UI更新
  convertBtn.setAttribute('disabled', '');
  previewBtn.setAttribute('disabled', '');
  show(progressSection);
  progressFill.style.width = '0%';
  progressText.textContent = '変換中...';

  // プログレスアニメーション
  let progress = 0;
  const progressInterval = setInterval(() => {
    progress = Math.min(progress + Math.random() * 15, 90);
    progressFill.style.width = `${progress}%`;
  }, 200);

  try {
    const result = await window.dngApi.convert(selectedFilePath, outputPath);

    clearInterval(progressInterval);
    progressFill.style.width = '100%';

    if (result.success && result.data) {
      progressText.textContent = '✅ 変換完了！';

      const data = result.data;

      // 結果表示
      show(resultSection);
      document.getElementById('result-input-size')!.textContent = formatBytes(
        data.inputSize,
      );
      document.getElementById('result-output-size')!.textContent = formatBytes(
        data.outputSize,
      );

      const compressionRatio =
        ((1 - data.outputSize / data.inputSize) * 100).toFixed(1);
      document.getElementById(
        'result-compression',
      )!.textContent = `${compressionRatio}%`;

      const elapsedSec = (data.elapsedMs / 1000).toFixed(2);
      document.getElementById(
        'result-time',
      )!.textContent = `${elapsedSec} 秒`;

      // 出力プレビュー — Base64で読み込んで表示
      hide(outputPlaceholder);
      const previewResult = await window.dngApi.readBase64(outputPath);
      if (previewResult.success && previewResult.data) {
        originalOutputDataUrl = previewResult.data;
        const ev = getCurrentEv();
        // 露出補正を適用した画像をプレビューに反映
        applyExposure(outputPreview, originalOutputDataUrl, ev);
        // EV != 0 のとき、補正済み画像をファイルに書き戻す
        if (ev !== 0) {
          const correctedDataUrl = await applyExposureToDataUrl(originalOutputDataUrl, ev);
          const writeResult = await window.dngApi.writeBase64(outputPath, correctedDataUrl);
          if (!writeResult.success) {
            console.error('露出補正の書き込みに失敗:', writeResult.error);
          }
        }
      }
    } else {
      progressText.textContent = `❌ エラー: ${result.error}`;
    }
  } catch (err: unknown) {
    clearInterval(progressInterval);
    const message = err instanceof Error ? err.message : String(err);
    progressText.textContent = `❌ エラー: ${message}`;
  } finally {
    convertBtn.removeAttribute('disabled');
    previewBtn.removeAttribute('disabled');

    // 3秒後にプログレス非表示
    setTimeout(() => hide(progressSection), 3000);
  }
}

// ── Event Listeners ──

// ドロップゾーンクリック
dropZone.addEventListener('click', selectFile);

// ドラッグ＆ドロップ
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  e.stopPropagation();
  dropZone.classList.remove('drag-over');

  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    const file = files[0];
    // webUtils.getPathForFile を使用してファイルパスを取得
    try {
      const filePath = window.dngApi.getPathForFile(file);
      console.log('[DNG] drop filePath:', filePath);
      if (filePath) {
        handleFileSelected(filePath);
      }
    } catch (err) {
      console.error('[DNG] getPathForFile error:', err);
    }
  }
});

// ファイルクリア
clearFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  clearFile();
});

// 品質スライダー
qualitySlider.addEventListener('input', () => {
  qualityValue.textContent = `${qualitySlider.value}%`;
});

// 露出スライダー
exposureSlider.addEventListener('input', () => {
  const ev = getCurrentEv();
  exposureValue.textContent = formatEv(ev);
  exposureValue.classList.toggle('positive', ev > 0);
  exposureValue.classList.toggle('negative', ev < 0);
  if (originalInputDataUrl) {
    applyExposure(inputPreview, originalInputDataUrl, ev);
  }
  if (originalOutputDataUrl) {
    applyExposure(outputPreview, originalOutputDataUrl, ev);
  }
});

// プレビューボタン
previewBtn.addEventListener('click', generatePreview);

// 変換ボタン
convertBtn.addEventListener('click', convertFile);
