mod assistant;
use serde_json::{Value, json};
use solderbox_inventory::store;

#[tauri::command]
fn load_store() -> Result<store::Snapshot, String> {
    store::load(&store::data_path()?)
}

#[tauri::command]
fn save_store(data: Value, revision: String) -> Result<store::Commit, String> {
    store::save(&store::data_path()?, &revision, &data, false)
}

#[tauri::command]
fn get_store_path() -> Result<String, String> {
    Ok(store::data_path()?.to_string_lossy().into_owned())
}

#[tauri::command]
fn cli_info() -> Result<Value, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let path = exe.with_file_name(format!("solderbox-cli{}", std::env::consts::EXE_SUFFIX));
    Ok(json!({"path": path, "available": path.is_file()}))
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
            get_store_path,
            cli_info,
            assistant::ai_config,
            assistant::ai_save,
            assistant::ai_models,
            assistant::ai_chat,
            assistant::ai_stop,
            assistant::ai_plan
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
