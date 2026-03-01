#[macro_use]
extern crate napi_derive;

use napi::{bindgen_prelude::*, Error, Status};
use std::fs;
use std::path::Path;
use std::time::Instant;

/// 変換結果の情報
#[napi(object)]
pub struct ConvertResult {
    /// 出力ファイルパス
    pub output_path: String,
    /// 入力ファイルサイズ（バイト）
    pub input_size: i64,
    /// 出力ファイルサイズ（バイト）
    pub output_size: i64,
    /// 変換にかかった時間（ミリ秒）
    pub elapsed_ms: f64,
}

/// DNG ファイル情報
#[napi(object)]
pub struct DngInfo {
    /// ファイルサイズ（バイト）
    pub file_size: i64,
    /// サポートされているファイルかどうか
    pub is_supported: bool,
    /// RAW ファイルかどうか
    pub is_raw: bool,
    /// 画像ファイルかどうか
    pub is_image: bool,
}

/// DNG ファイルをJPEGに変換する（ファイルパスベース）
///
/// @param inputPath - 入力DNGファイルのパス
/// @param outputPath - 出力JPEGファイルのパス
/// @returns ConvertResult - 変換結果情報
#[napi]
pub fn convert_dng_to_jpeg(input_path: String, output_path: String) -> Result<ConvertResult> {
    let input = Path::new(&input_path);
    let output = Path::new(&output_path);

    // 入力ファイルの存在確認
    if !input.exists() {
        return Err(Error::new(
            Status::InvalidArg,
            format!("入力ファイルが見つかりません: {}", input_path),
        ));
    }

    // 入力ファイルサイズ取得
    let input_metadata = fs::metadata(&input_path).map_err(|e| {
        Error::new(
            Status::GenericFailure,
            format!("入力ファイルの読み取りに失敗: {}", e),
        )
    })?;
    let input_size = input_metadata.len() as i64;

    // 出力ディレクトリの作成
    if let Some(parent) = output.parent() {
        fs::create_dir_all(parent).map_err(|e| {
            Error::new(
                Status::GenericFailure,
                format!("出力ディレクトリの作成に失敗: {}", e),
            )
        })?;
    }

    let start = Instant::now();

    // raw_preview_rs を使用してRAW→JPEG変換
    // ファイルパスベースの変換
    raw_preview_rs::convert_raw_to_jpeg(&input_path, &output_path)
        .map_err(|e| Error::new(Status::GenericFailure, format!("DNG→JPEG変換に失敗: {}", e)))?;

    let elapsed = start.elapsed();

    // 出力ファイルサイズ取得
    let output_metadata = fs::metadata(&output_path).map_err(|e| {
        Error::new(
            Status::GenericFailure,
            format!("出力ファイルの読み取りに失敗: {}", e),
        )
    })?;
    let output_size = output_metadata.len() as i64;

    Ok(ConvertResult {
        output_path: output_path.to_string(),
        input_size,
        output_size,
        elapsed_ms: elapsed.as_secs_f64() * 1000.0,
    })
}

/// DNG バッファをJPEGバッファに変換する（メモリベース）
///
/// @param buffer - 入力DNGデータのバッファ
/// @returns Buffer - 出力JPEGデータのバッファ
#[napi]
pub fn convert_dng_buffer_to_jpeg(buffer: Buffer) -> Result<Buffer> {
    let input_bytes: &[u8] = buffer.as_ref();

    // raw_preview_rs を使用してメモリ上で変換
    // 戻り値は (Vec<u8>, ExifInfo) タプル
    let (jpeg_bytes, _exif) =
        raw_preview_rs::convert_raw_bytes_to_vec(input_bytes).map_err(|e| {
            Error::new(
                Status::GenericFailure,
                format!("バッファのDNG→JPEG変換に失敗: {}", e),
            )
        })?;

    Ok(Buffer::from(jpeg_bytes))
}

/// DNG ファイルの情報を取得する
///
/// @param inputPath - 入力ファイルのパス
/// @returns DngInfo - ファイル情報
#[napi]
pub fn get_dng_info(input_path: String) -> Result<DngInfo> {
    let path = Path::new(&input_path);

    if !path.exists() {
        return Err(Error::new(
            Status::InvalidArg,
            format!("ファイルが見つかりません: {}", input_path),
        ));
    }

    let metadata = fs::metadata(&input_path).map_err(|e| {
        Error::new(
            Status::GenericFailure,
            format!("ファイル情報の取得に失敗: {}", e),
        )
    })?;

    let is_supported = raw_preview_rs::is_supported_file(&input_path);
    let is_raw = raw_preview_rs::is_raw_file(&input_path);
    let is_image = raw_preview_rs::is_image_file(&input_path);

    Ok(DngInfo {
        file_size: metadata.len() as i64,
        is_supported,
        is_raw,
        is_image,
    })
}
