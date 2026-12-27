use serde_json::{Value, json};
use std::{fs, path::Path, process::Command};
use tempfile::TempDir;

const STORE: &str = "solderbox-data.json";
const BATCH: &str = "库存 变更.json";

fn fixture() -> TempDir {
    let dir = tempfile::tempdir().unwrap();
    let store = json!({
        "version": 8, "theme": "dark", "updatedAt": "2026-01-01 00:00:00", "gear": [],
        "components": [{
            "id": "r1", "name": "测试电阻", "category": "resistor", "value": "10kΩ",
            "package": "0603", "quantity": 6, "unit": "只", "status": "owned", "priceTotal": 1
        }]
    });
    let batch = json!({"operations": [
        {"op": "adjust", "id": "r1", "delta": -2},
        {"op": "update", "id": "r1", "fields": {"notes": "已领用两只"}}
    ]});
    fs::write(dir.path().join(STORE), store.to_string()).unwrap();
    fs::write(dir.path().join(BATCH), batch.to_string()).unwrap();
    dir
}

fn cli(dir: &Path, args: &[&str], success: bool) -> Value {
    let out = Command::new(env!("CARGO_BIN_EXE_solderbox-cli"))
        .current_dir(dir)
        .env("SOLDERBOX_DATA_DIR", dir)
        .args(args)
        .output()
        .unwrap();
    assert_eq!(out.status.success(), success, "{args:?}: {out:?}");
    let bytes = if success { &out.stdout } else { &out.stderr };
    let result: Value = serde_json::from_slice(bytes).unwrap();
    assert_eq!(result["ok"], success);
    if !success {
        assert!(result["error"].as_str().is_some_and(|s| !s.is_empty()));
    }
    result
}

#[test]
fn preview_apply_backup_and_reject_replay() {
    let tmp = fixture();
    let dir = tmp.path();
    let store = dir.join(STORE);
    let original = fs::read(&store).unwrap();
    let list = cli(dir, &["list"], true);
    assert_eq!(list["items"][0]["name"], "测试电阻");
    let preview = cli(dir, &["preview", "--file", BATCH], true);
    assert_eq!(preview["changes"][0]["after"]["quantity"], 4);
    assert_eq!(fs::read(&store).unwrap(), original);

    let rev = preview["revision"].as_str().unwrap();
    let apply = ["apply", "--file", BATCH, "--revision", rev];
    let result = cli(dir, &apply, true);
    assert_eq!(result["changes"], preview["changes"]);
    let backup = Path::new(result["backup"].as_str().unwrap());
    assert!(backup.is_absolute() && backup.starts_with(dir));
    assert_eq!(fs::read(backup).unwrap(), original);
    let committed = fs::read(&store).unwrap();
    let data: Value = serde_json::from_slice(&committed).unwrap();
    assert_eq!(data["components"][0]["quantity"], 4);
    assert_eq!(data["components"][0]["notes"], "已领用两只");
    cli(dir, &apply, false);
    assert_eq!(fs::read(&store).unwrap(), committed);
}

#[test]
fn reject_valid_but_changed_batch_after_preview() {
    let tmp = fixture();
    let dir = tmp.path();
    let original = fs::read(dir.join(STORE)).unwrap();
    let preview = cli(dir, &["preview", "--file", BATCH], true);
    let rev = preview["revision"].as_str().unwrap();
    let replacement = json!({"operations": [{"op": "adjust", "id": "r1", "delta": 8}]});
    fs::write(dir.join(BATCH), replacement.to_string()).unwrap();
    cli(dir, &["apply", "--file", BATCH, "--revision", rev], false);
    assert_eq!(fs::read(dir.join(STORE)).unwrap(), original);
}
