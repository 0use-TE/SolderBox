//! Shared persistence for the desktop app and the local console client.
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;

pub const FILE_NAME: &str = "solderbox-data.json";
pub const MISSING: &str = "missing";
pub const CONFLICT: &str = "CONFLICT: 库存已变化，请重新读取后再操作";

#[derive(Serialize)]
pub struct Snapshot {
    pub revision: String,
    pub data: Option<Value>,
}

#[derive(Serialize)]
pub struct Commit {
    pub revision: String,
    pub backup: Option<PathBuf>,
}

pub fn data_path() -> Result<PathBuf, String> {
    // Use the same OS data directory as Tauri's app_data_dir on desktop.
    let dir = match std::env::var_os("SOLDERBOX_DATA_DIR") {
        Some(value) => {
            let path = PathBuf::from(value);
            if !path.is_absolute() {
                return Err("SOLDERBOX_DATA_DIR 需要使用绝对路径".into());
            }
            path
        }
        None => dirs::data_dir()
            .ok_or("无法获取用户数据目录")?
            .join("com.ouse.solderbox"),
    };
    Ok(dir.join(FILE_NAME))
}

pub(crate) fn digest(bytes: &[u8]) -> String {
    use std::fmt::Write as _;
    let mut hex = String::with_capacity(64);
    for b in Sha256::digest(bytes) {
        write!(hex, "{b:02x}").unwrap();
    }
    hex
}

fn read_bytes(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(path) {
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("读取库存失败: {e}")),
    }
}

fn check_shape(data: &Value, allow_migration: bool) -> Result<(), String> {
    let version = data["version"].as_u64().ok_or("缺少库存版本号")?;
    if !(version == 8 || (allow_migration && (5..8).contains(&version)))
        || !data["components"].is_array()
        || !data["gear"].is_array()
    {
        return Err("库存格式或版本不匹配，已保留原文件".into());
    }
    Ok(())
}

pub fn load(path: &Path) -> Result<Snapshot, String> {
    let Some(bytes) = read_bytes(path)? else {
        return Ok(Snapshot {
            revision: MISSING.into(),
            data: None,
        });
    };
    let data = serde_json::from_slice(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&bytes))
        .map_err(|e| format!("库存 JSON 无效，已保留原文件: {e}"))?;
    check_shape(&data, true)?;
    Ok(Snapshot {
        revision: digest(&bytes),
        data: Some(data),
    })
}

fn temp_write(dir: &Path, bytes: &[u8]) -> std::io::Result<NamedTempFile> {
    let mut tmp = NamedTempFile::new_in(dir)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    Ok(tmp)
}

pub fn save(path: &Path, expected: &str, data: &Value, backup: bool) -> Result<Commit, String> {
    check_shape(data, false)?;
    let dir = path.parent().ok_or("无效的数据路径")?;
    fs::create_dir_all(dir).map_err(|e| format!("创建数据目录失败: {e}"))?;
    // Lock a stable sibling. Locking the data file itself would race with replacement.
    let lock = File::options()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(path.with_extension("lock"))
        .map_err(|e| format!("打开库存锁失败: {e}"))?;
    lock.lock().map_err(|e| format!("锁定库存失败: {e}"))?;
    let current = read_bytes(path)?;
    let revision = current
        .as_deref()
        .map(digest)
        .unwrap_or_else(|| MISSING.into());
    if expected != revision {
        return Err(CONFLICT.into());
    }
    let bytes = serde_json::to_vec_pretty(data).map_err(|e| e.to_string())?;
    let tmp = temp_write(dir, &bytes).map_err(|e| format!("写入临时文件失败: {e}"))?;
    let backup_path = if let Some(old) = current.filter(|_| backup) {
        let backups = dir.join("backups");
        fs::create_dir_all(&backups).map_err(|e| format!("创建备份目录失败，未写入: {e}"))?;
        let stamp = time::OffsetDateTime::now_utc().unix_timestamp_nanos();
        let dest = backups.join(format!("solderbox-{stamp}-{}.json", &revision[..10]));
        temp_write(&backups, &old)
            .and_then(|file| file.persist_noclobber(&dest).map_err(|e| e.error))
            .map_err(|e| format!("备份失败，未写入: {e}"))?;
        Some(dest)
    } else {
        None
    };
    tmp.persist(path)
        .map_err(|e| format!("替换库存文件失败: {e}"))?;
    Ok(Commit {
        revision: digest(&bytes),
        backup: backup_path,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn concurrent_writers_cannot_overwrite_each_other() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(FILE_NAME);
        let seed = json!({"version":8,"components":[],"gear":[]});
        let rev = save(&path, MISSING, &seed, false).unwrap().revision;
        let previous = fs::read(&path).unwrap();
        let handles: Vec<_> = (0..6)
            .map(|n| {
                let mut next = seed.clone();
                let (p, r) = (path.clone(), rev.clone());
                next["writer"] = json!(n);
                std::thread::spawn(move || save(&p, &r, &next, true))
            })
            .collect();
        let results: Vec<_> = handles.into_iter().map(|h| h.join().unwrap()).collect();
        let (ok, err): (Vec<_>, Vec<_>) = results.into_iter().partition(Result::is_ok);
        assert_eq!(ok.len(), 1);
        assert!(err.iter().all(|e| e.as_ref().err().unwrap() == CONFLICT));
        let commit = ok[0].as_ref().unwrap();
        assert_eq!(fs::read(commit.backup.as_ref().unwrap()).unwrap(), previous);
        assert_eq!(load(&path).unwrap().revision, commit.revision);
    }

    #[test]
    fn unreadable_or_future_store_is_not_treated_as_empty() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(FILE_NAME);
        assert_eq!(load(&path).unwrap().revision, MISSING);
        for content in ["broken", r#"{"version":9,"components":[],"gear":[]}"#] {
            fs::write(&path, content).unwrap();
            assert!(load(&path).is_err());
            assert_eq!(fs::read_to_string(&path).unwrap(), content);
        }
    }
}
