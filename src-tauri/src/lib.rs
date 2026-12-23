use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn store_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取本地数据目录: {}", e))?;
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建数据目录: {}", e))?;
    Ok(dir.join("solderbox-data.json"))
}

#[tauri::command]
fn load_store(app: AppHandle) -> Result<Option<String>, String> {
    let path = store_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("读取本地数据失败: {}", e))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_store(app: AppHandle, data: String) -> Result<String, String> {
    let path = store_file_path(&app)?;
    fs::write(&path, data).map_err(|e| format!("写入本地数据失败: {}", e))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn get_store_path(app: AppHandle) -> Result<String, String> {
    let path = store_file_path(&app)?;
    Ok(path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .invoke_handler(tauri::generate_handler![
            load_store,
            save_store,
            get_store_path
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
