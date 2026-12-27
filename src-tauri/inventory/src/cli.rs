use crate::{commands, store};
use serde_json::{Value, json};
use std::io::Read;

fn help() -> Value {
    json!({
        "commands": {
            "list [--query TEXT] [--all]": "搜索元件，多个关键词用空格分隔。默认不含购物车和心愿单。",
            "gear [--query TEXT]": "搜索焊接装备",
            "get ID": "按唯一 ID 查询元件或装备",
            "schema": "查看批量操作的字段、单位、枚举与示例",
            "preview --file FILE": "校验 UTF-8 JSON 文件，返回 changes 和此次预览的 revision，不写入",
            "apply --file FILE --revision REV": "使用同一批次及预览的 revision 写入，返回 backup 及新版本"
        },
        "usage": "solderbox-cli <command>。--file - 从标准输入读取。失败时退出码非零，错误 JSON 在 stderr。"
    })
}

fn batch_args(args: &[String], apply: bool) -> Result<(String, Option<&str>), String> {
    let (mut file, mut revision) = (None, None);
    let mut flags = args.iter();
    while let Some(flag) = flags.next() {
        let value = flags
            .next()
            .filter(|s| !s.is_empty() && !s.starts_with("--"))
            .ok_or_else(|| format!("{flag} 缺少参数"))?;
        match flag.as_str() {
            "--file" if file.is_none() => file = Some(value.as_str()),
            "--revision" if apply && revision.is_none() => revision = Some(value.as_str()),
            _ => return Err(format!("未知或重复的选项 {flag}")),
        }
    }
    if apply && revision.is_none() {
        return Err("请先 preview，再用 --revision 提供对应的预览版本".into());
    }
    let file = file.ok_or("请用 --file 指定 UTF-8 JSON 文件或 -")?;
    let input = if file == "-" {
        let mut input = String::new();
        std::io::stdin().read_to_string(&mut input).map(|_| input)
    } else {
        std::fs::read_to_string(file)
    }
    .map_err(|e| format!("无法读取批次: {e}"))?;
    Ok((input, revision))
}

pub fn run(args: &[String]) -> Result<Value, String> {
    let cmd = args.first().map(String::as_str).unwrap_or("help");
    match cmd {
        "help" | "--help" | "-h" if args.len() <= 1 => return Ok(help()),
        "schema" => return commands::run(args, &Value::Null),
        "list" | "get" | "gear" | "preview" | "apply" => (),
        _ => return Err("无效命令，请运行 solderbox-cli help".into()),
    }
    let path = store::data_path()?;
    let snapshot = store::load(&path)?;
    let mut data = snapshot
        .data
        .ok_or("尚无库存，请先启动一次 SolderBox 桌面版")?;
    if data["version"] != 8 {
        return Err("库存版本不匹配，请先用桌面版完成升级".into());
    }
    if !matches!(cmd, "preview" | "apply") {
        let mut response = commands::run(args, &data)?;
        response["revision"] = json!(snapshot.revision);
        return Ok(response);
    }
    let (input, expected) = batch_args(&args[1..], cmd == "apply")?;
    // Bind preview to BOTH the inventory and batch to catch changes between calls.
    let batch = store::digest(input.trim().as_bytes());
    let token = format!("{}.{batch}", snapshot.revision);
    if expected.is_some_and(|r| r != token) {
        return Err("CONFLICT: 库存或批次已变化，请重新查询、核对并预览".into());
    }
    let mut result = commands::apply(&mut data, &input)?;
    if cmd == "preview" {
        result["revision"] = json!(token);
        result["applied"] = json!(false);
        return Ok(result);
    }
    let stamp = time::OffsetDateTime::now_utc()
        .format(time::macros::format_description!(
            "[year]-[month]-[day] [hour]:[minute]:[second]"
        ))
        .map_err(|e| e.to_string())?;
    data["updatedAt"] = json!(stamp);
    let commit = store::save(&path, &snapshot.revision, &data, true)?;
    result["applied"] = json!(true);
    result["revision"] = json!(commit.revision);
    result["backup"] = json!(commit.backup);
    Ok(result)
}
