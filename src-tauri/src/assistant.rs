use base64::{Engine as _, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use solderbox_inventory::{commands, store};
use std::{fs, io::Write, time::Duration};

#[derive(Serialize, Deserialize, Default)]
struct Config {
    url: String,
    model: String,
    secret: String,
}

#[cfg(windows)]
fn protect(mut bytes: Vec<u8>, encrypt: bool) -> Result<Vec<u8>, String> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_mut_ptr(),
    };
    let mut out = CRYPT_INTEGER_BLOB::default();
    // DPAPI allocates the returned blob. Copy before releasing it with LocalFree.
    unsafe {
        let ok = if encrypt {
            CryptProtectData(
                &input,
                null(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &input,
                null_mut(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 {
            return Err("Windows 无法处理密钥，请在当前账户重新保存".into());
        }
        let copy = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(out.pbData.cast());
        Ok(copy)
    }
}
#[cfg(not(windows))]
fn protect(_: Vec<u8>, _: bool) -> Result<Vec<u8>, String> {
    Err("当前版本仅支持在 Windows 保存密钥".into())
}

fn load() -> Result<Config, String> {
    let path = store::data_path()?.with_file_name("assistant.json");
    match fs::read(path) {
        Ok(raw) => serde_json::from_slice(&raw).map_err(|_| "模型配置格式异常".into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Config::default()),
        Err(_) => Err("无法读取模型配置".into()),
    }
}
fn endpoint(url: &str) -> Result<String, String> {
    let s = url.trim().trim_end_matches('/');
    let s = s
        .strip_suffix("/chat/completions")
        .unwrap_or(s)
        .trim_end_matches('/');
    let u = reqwest::Url::parse(s).map_err(|_| "请填写完整的 API 地址")?;
    let local = matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !(u.scheme() == "https" || local && u.scheme() == "http")
        || !u.username().is_empty()
        || u.password().is_some()
        || u.query().is_some()
        || u.fragment().is_some()
    {
        return Err("仅允许 HTTPS 或本机 HTTP 地址，请勿在地址中填写密钥或参数".into());
    }
    Ok(u.as_str().trim_end_matches('/').to_owned())
}
fn public(c: Config) -> Value {
    json!({"url":c.url,"model":c.model,"hasKey":!c.secret.is_empty()})
}

#[tauri::command]
pub fn ai_config() -> Result<Value, String> {
    Ok(public(load()?))
}

#[tauri::command]
pub fn ai_save(url: String, model: String, key: String, clear: bool) -> Result<Value, String> {
    let url = endpoint(&url)?;
    let model = model.trim().to_string();
    if model.is_empty() || model.len() > 200 || model.starts_with("sk-") {
        return Err("请检查模型名称".into());
    }
    let secret = if clear {
        String::new()
    } else {
        secret_for(&url, &key)?
    };
    let cfg = Config { url, model, secret };
    let path = store::data_path()?.with_file_name("assistant.json");
    let mut t =
        tempfile::NamedTempFile::new_in(path.parent().unwrap()).map_err(|_| "无法创建配置")?;
    t.write_all(&serde_json::to_vec(&cfg).map_err(|_| "配置无效")?)
        .map_err(|_| "保存配置失败")?;
    t.persist(path).map_err(|_| "保存配置失败")?;
    Ok(public(cfg))
}

async fn request(cfg: Config, body: Option<Value>) -> Result<reqwest::Response, String> {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let url = endpoint(&cfg.url)?;
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|_| "无法初始化网络客户端")?;
    let mut req = match body {
        Some(b) => client.post(format!("{url}/chat/completions")).json(&b),
        None => client.get(format!("{url}/models")),
    };
    if !cfg.secret.is_empty() {
        let raw = STANDARD.decode(cfg.secret).map_err(|_| "密钥格式错误")?;
        let key = String::from_utf8(protect(raw, false)?).map_err(|_| "无法读取密钥")?;
        req = req.bearer_auth(key);
    }
    let res = req.send().await.map_err(|e| {
        if e.is_timeout() {
            "模型响应超时，请重试"
        } else {
            "连接失败，请检查网络和 API 地址"
        }
    })?;
    if !res.status().is_success() {
        return Err(format!(
            "模型服务返回 HTTP {}，请核对地址、密钥、额度与模型权限",
            res.status().as_u16()
        ));
    }
    Ok(res)
}
#[tauri::command]
pub async fn ai_models(url: String, key: String) -> Result<Vec<String>, String> {
    let url = endpoint(&url)?;
    let secret = secret_for(&url, &key)?;
    let response = request(
        Config {
            url,
            secret,
            model: String::new(),
        },
        None,
    )
    .await?
    .json::<Value>()
    .await
    .map_err(|_| "服务未返回有效 JSON")?;
    let ids: Vec<_> = response["data"]
        .as_array()
        .ok_or("服务不支持模型列表，请手动填写")?
        .iter()
        .filter_map(|v| v["id"].as_str().map(str::to_owned))
        .collect();
    if ids.is_empty() {
        return Err("没有可用模型，请手动填写".into());
    }
    Ok(ids)
}
fn secret_for(url: &str, key: &str) -> Result<String, String> {
    if !key.trim().is_empty() {
        return Ok(STANDARD.encode(protect(key.trim().as_bytes().to_vec(), true)?));
    }
    let old = load()?;
    Ok(if old.url == url {
        old.secret
    } else {
        String::new()
    })
}
type Cancel = (u32, Box<dyn FnOnce() + Send>);
static ACTIVE: std::sync::Mutex<Option<Cancel>> = std::sync::Mutex::new(None);

#[tauri::command]
pub fn ai_stop(round: u32) {
    let mut active = ACTIVE.lock().unwrap();
    if active.as_ref().is_some_and(|a| a.0 == round) {
        (active.take().unwrap().1)();
    }
}

#[tauri::command]
pub async fn ai_chat(
    messages: Vec<Value>,
    url: String,
    model: String,
    round: u32,
    on_delta: tauri::ipc::Channel<String>,
) -> Result<String, String> {
    let cfg = load()?;
    if cfg.url != url || cfg.model != model {
        return Err("配置已更改，请重新打开助手".into());
    }
    let body = json!({"model":cfg.model,"messages":messages,"stream":true});
    let task = tauri::async_runtime::spawn(async move {
        let res = request(cfg, Some(body)).await?;
        read_chat(res, |delta| {
            on_delta
                .send(delta.to_owned())
                .map_err(|_| "会话已关闭".to_owned())
        })
        .await
    });
    let abort = task.inner().abort_handle();
    if let Some((_, stop)) = ACTIVE
        .lock()
        .unwrap()
        .replace((round, Box::new(move || abort.abort())))
    {
        stop()
    }
    let result = task.await;
    ai_stop(round);
    result.map_err(|_| "已停止")?
}

async fn read_chat(
    mut res: reqwest::Response,
    mut emit: impl FnMut(&str) -> Result<(), String>,
) -> Result<String, String> {
    if res
        .headers()
        .get("content-type")
        .and_then(|h| h.to_str().ok())
        .is_some_and(|s| s.starts_with("application/json"))
    {
        let v = res.json::<Value>().await.map_err(|_| "响应格式错误")?;
        return v["choices"][0]["message"]["content"]
            .as_str()
            .filter(|s| !s.trim().is_empty())
            .map(str::to_owned)
            .ok_or("模型没有返回文本".into());
    }
    let mut text = String::new();
    let mut pending = Vec::new();
    let mut complete = false;
    let mut data = String::new();
    // Decode only whole lines: TCP chunks can split UTF-8 characters and SSE events.
    'stream: loop {
        let chunk = res.chunk().await.map_err(|_| "回答中断，请重试")?;
        if let Some(bytes) = &chunk {
            pending.extend_from_slice(bytes)
        } else {
            pending.extend_from_slice(b"\n\n")
        }
        if pending.len() + text.len() + data.len() > 4_000_000 {
            return Err("回答过长".into());
        }
        let mut start = 0;
        for (i, &byte) in pending.iter().enumerate() {
            if byte != b'\n' {
                continue;
            }
            let line = std::str::from_utf8(&pending[start..i])
                .map_err(|_| "响应编码错误")?
                .trim_end_matches('\r');
            start = i + 1;
            if let Some(value) = line.strip_prefix("data:") {
                if !data.is_empty() {
                    data.push('\n')
                }
                data.push_str(value.trim_start());
            }
            if !line.is_empty() || data.is_empty() {
                continue;
            }
            if data.trim() == "[DONE]" {
                complete = true;
                break 'stream;
            }
            let event: Value = serde_json::from_str(&data).map_err(|_| "流式响应格式错误")?;
            data.clear();
            if !event["error"].is_null() {
                return Err("模型服务中断".into());
            }
            let choice = &event["choices"][0];
            if let Some(delta) = choice["delta"]["content"]
                .as_str()
                .filter(|d| !d.is_empty())
            {
                emit(delta)?;
                text.push_str(delta);
            }
            if let Some(reason) = choice["finish_reason"].as_str().filter(|s| !s.is_empty()) {
                if reason != "stop" {
                    return Err("回答未完成，请重试".into());
                }
                complete = true;
            }
        }
        pending.drain(..start);
        if chunk.is_none() {
            break;
        }
    }
    if !complete {
        return Err("回答中断，请重试".into());
    }
    if text.trim().is_empty() {
        return Err("模型没有返回文本".into());
    }
    Ok(text)
}

#[test]
fn streamed_chat() {
    let body = ": keepalive\r\n\r\ndata: {\"choices\":[{\"delta\":{\"reasoning_content\":\"hidden\"}}]}\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"你好\"}}]}\r\n\r\ndata: {\"choices\":[{\"delta\":{\"content\":\"！\"}}]}\n\ndata: [DONE]\n\n";
    let mut parts = Vec::new();
    let response = tauri::http::Response::new(body.to_owned()).into();
    let text = tauri::async_runtime::block_on(read_chat(response, |delta| {
        parts.push(delta.to_string());
        Ok(())
    }))
    .unwrap();
    assert_eq!(parts, ["你好", "！"]);
    assert_eq!(text, "你好！");
    let response =
        tauri::http::Response::new(body.split("data: [DONE]").next().unwrap().to_owned()).into();
    assert!(tauri::async_runtime::block_on(read_chat(response, |_| Ok(()))).is_err());
}

// No arbitrary file access or commands. Only a reviewed, versioned inventory batch.
fn apply(data: &mut Value, ops: Vec<Value>, rev: &str) -> Result<Vec<Value>, String> {
    if ops.is_empty() || ops.len() > 100 {
        return Err("每批支持 1 至 100 项变更".into());
    }
    let mut changes = Vec::new();
    for (i, mut op) in ops.into_iter().enumerate() {
        let kind = op["op"].as_str().ok_or("缺少操作类型")?;
        if kind == "delete" {
            let id = op["id"]
                .as_str()
                .filter(|s| !s.is_empty())
                .ok_or("缺少元件 ID")?;
            let rows = data["components"].as_array_mut().ok_or("无效库存")?;
            let index = rows
                .iter()
                .position(|v| v["id"] == id)
                .ok_or("元件不存在")?;
            if rows.iter().filter(|v| v["id"] == id).count() != 1 {
                return Err("元件 ID 重复".into());
            }
            changes.push(json!({"op":"delete","before":rows.remove(index),"after":null}));
        } else {
            if !matches!(kind, "add" | "update" | "adjust") {
                return Err("不支持的操作".into());
            }
            if kind == "add" {
                let item = op["item"].as_object_mut().ok_or("缺少元件信息")?;
                item.insert("id".into(), json!(format!("ai-{}-{i}", &rev[..12])));
                item.insert("status".into(), json!("owned"));
            }
            let summary = commands::apply(data, &json!({"operations":[op]}).to_string())?;
            changes.push(summary["changes"][0].clone());
        }
    }
    Ok(changes)
}
#[tauri::command]
pub fn ai_plan(
    operations: Vec<Value>,
    revision: String,
    commit: bool,
    stamp: String,
) -> Result<Value, String> {
    let path = store::data_path()?;
    let snap = store::load(&path)?;
    if snap.revision != revision {
        return Err(store::CONFLICT.into());
    }
    let mut data = snap.data.ok_or("找不到库存")?;
    let changes = apply(&mut data, operations, &revision)?;
    if commit {
        data["updatedAt"] = json!(stamp);
        store::save(&path, &revision, &data, true)?;
    }
    Ok(json!(changes))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "Manual smoke test of saved provider, never sends inventory"]
    fn saved_models() {
        let list =
            tauri::async_runtime::block_on(ai_models(load().unwrap().url, String::new())).unwrap();
        assert!(list.contains(&load().unwrap().model));
    }
    #[test]
    fn scope_and_validation() {
        assert!(endpoint("http://external.example/v1").is_err());
        assert_eq!(
            endpoint("http://localhost:11434/v1/chat/completions").unwrap(),
            "http://localhost:11434/v1"
        );
        let mut db = json!({"components":[],"gear":[]});
        let rev = "0123456789abcdef";
        let c=apply(&mut db,vec![json!({"op":"add","item":{"name":"测试","category":"resistor","value":"10kΩ","package":"0603","quantity":5}})],rev).unwrap();
        let id = &c[0]["after"]["id"];
        assert!(
            apply(
                &mut db,
                vec![json!({"op":"adjust","id":id,"delta":-6})],
                rev
            )
            .is_err()
        );
        assert!(apply(&mut db, vec![json!({"op":"delete","id":"bad"})], rev).is_err());
        apply(&mut db, vec![json!({"op":"delete","id":id})], rev).unwrap();
        assert_eq!(db["components"], json!([]));
    }
    #[cfg(windows)]
    #[test]
    fn protected_roundtrip() {
        let bytes = b"example-only".to_vec();
        assert_eq!(
            protect(protect(bytes.clone(), true).unwrap(), false).unwrap(),
            bytes
        );
    }
}
