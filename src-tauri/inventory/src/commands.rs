//! Pure inventory operations. Preview and commit both run the same validation here.
use serde::Deserialize;
use serde_json::{Map, Value, json};
use std::collections::HashSet;

type Fields = Map<String, Value>;
type Result<T> = std::result::Result<T, String>;

const CATEGORIES: &[&str] = &[
    "resistor",
    "mlcc",
    "electrolytic",
    "diode",
    "tvs",
    "fuse",
    "led",
    "connector",
    "inductor",
    "ic",
    "other",
];
const GEAR_CATEGORIES: &[&str] = &["station", "consumable", "handtool", "accessory"];
const MODELS: &[&str] = &[
    "hotplate",
    "iron",
    "paste",
    "flux",
    "solder",
    "tweezers",
    "multimeter",
    "hotair",
    "logic",
    "brasswool",
    "wick",
    "mat",
];
const STATUSES: &[&str] = &["owned", "pickup", "shipping", "cart", "wishlist"];
const SAFETY: &[&str] = &["safe", "caution", "danger"];
const REQUIRED: &[&str] = &["id", "name", "category", "package", "value", "quantity"];
const OPTIONAL: &[&str] = &[
    "voltageRating",
    "currentRating",
    "dielectricOrSpec",
    "binLocation",
    "shop",
    "orderId",
    "purchaseDate",
    "safetyLevel",
    "safetyNote",
    "notes",
];
const GEAR_REQUIRED: &[&str] = &["id", "name", "category", "model", "model3d"];
const GEAR_OPTIONAL: &[&str] = &["shop", "remainingPct", "note"];
// JS Number must represent the resulting stock exactly.
const MAX_QUANTITY: i64 = 9_007_199_254_740_991;

fn defaults(gear: bool) -> Value {
    if gear {
        json!({"status":"owned", "priceTotal":0, "keySpecs":[]})
    } else {
        json!({"status":"owned", "priceTotal":0, "unit":"个"})
    }
}

fn schema() -> Value {
    json!({
        "component": {
            "required": REQUIRED, "defaults": defaults(false), "optional": OPTIONAL,
            "category": CATEGORIES, "safetyLevel": SAFETY
        },
        "gear": {
            "required": GEAR_REQUIRED, "defaults": defaults(true), "optional": GEAR_OPTIONAL,
            "category": GEAR_CATEGORIES, "model3d": MODELS
        },
        "status": STATUSES,
        "rules": [
            "提交 UTF-8 JSON 对象。operations 是非空数组，按顺序执行，任一操作失败则整批取消。示例仅展示格式。",
            "add 和 gear-add 使用 item。id 自行指定，必须全局唯一且稳定。订单建议用订单号和商品序号组成 id，同订单同规格不能重复新增。",
            "adjust 用非零整数 delta 增减指定元件的库存。update、gear-update 用 fields 局部修改指定记录，不能改 id 或删除记录。",
            "quantity 为非负整数，按实际件数计。priceTotal 为该行商品总金额（元，非负数字）。remainingPct 为 0 到 100 的数字。",
            "keySpecs 为 [{\"label\":\"规格\",\"value\":\"详情\"}] 形式的数组，更新时整个替换。",
            "其余字段均为字符串，orderId 保留原始数字文本，purchaseDate 使用 YYYY-MM-DD。未知信息省略，字段名区分大小写。"
        ],
        "example": {"operations":[
            {"op":"add","item":{"id":"demo-part-1","name":"0603 电容 22pF","category":"mlcc","package":"0603","value":"22pF","voltageRating":"50V","quantity":100,"priceTotal":2}},
            {"op":"adjust","id":"demo-part-1","delta":-2},
            {"op":"update","id":"demo-part-1","fields":{"binLocation":"C-04"}},
            {"op":"gear-add","item":{"id":"demo-gear-1","name":"镊子","category":"handtool","model":"弯头","model3d":"tweezers"}},
            {"op":"gear-update","id":"demo-gear-1","fields":{"note":"备用"}}
        ]}
    })
}

fn rows<'a>(store: &'a Value, key: &str) -> Result<&'a [Value]> {
    store[key]
        .as_array()
        .map(Vec::as_slice)
        .ok_or_else(|| format!("缺少有效数组 {key}"))
}

fn normalize(text: &str) -> String {
    text.to_lowercase()
        .replace(['µ', 'μ'], "u")
        .replace("ohm", "ω")
}

fn list(store: &Value, gear: bool, flags: &[String]) -> Result<Value> {
    let mut all = gear;
    let mut query = None;
    let mut args = flags.iter();
    while let Some(flag) = args.next() {
        match flag.as_str() {
            "--all" if !all => all = true,
            "--query" if query.is_none() => {
                let text = args
                    .next()
                    .filter(|v| !v.trim().is_empty() && !v.starts_with("--"))
                    .ok_or("--query 需要搜索关键词")?;
                query = Some(normalize(text));
            }
            _ => return Err(format!("无效或重复的查询选项 {flag}")),
        }
    }
    let mut items = Vec::new();
    for row in rows(store, if gear { "gear" } else { "components" })? {
        if !all && matches!(row["status"].as_str(), Some("cart" | "wishlist")) {
            continue;
        }
        if let Some(text) = &query {
            // Search field values only: a query like "id" should not match every object key.
            let values = row
                .as_object()
                .ok_or("记录必须是对象")?
                .values()
                .map(|v| {
                    v.as_str()
                        .map(str::to_owned)
                        .unwrap_or_else(|| v.to_string())
                })
                .collect::<Vec<_>>()
                .join(" ");
            let haystack = normalize(&values);
            if !text.split_whitespace().all(|word| haystack.contains(word)) {
                continue;
            }
        }
        items.push(row);
    }
    Ok(json!({"count": items.len(), "items": items}))
}

pub fn run(args: &[String], store: &Value) -> Result<Value> {
    match args.split_first().map(|(cmd, flags)| (cmd.as_str(), flags)) {
        Some(("schema", [])) => Ok(schema()),
        Some(("list", flags)) => list(store, false, flags),
        Some(("gear", flags)) => list(store, true, flags),
        Some(("get", [id])) => {
            let mut hits = rows(store, "components")?
                .iter()
                .chain(rows(store, "gear")?)
                .filter(|row| row["id"] == id.as_str());
            let item = hits.next().ok_or_else(|| format!("找不到 id {id}"))?;
            if hits.next().is_some() {
                return Err(format!("id {id} 不唯一"));
            }
            Ok(json!({"item": item}))
        }
        _ => Err(
            "用法：list [--query 关键词] [--all] | get ID | gear [--query 关键词] | schema".into(),
        ),
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Batch {
    operations: Vec<Operation>,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "kebab-case", deny_unknown_fields)]
enum Operation {
    Add { item: Fields },
    Adjust { id: String, delta: i64 },
    Update { id: String, fields: Fields },
    GearAdd { item: Fields },
    GearUpdate { id: String, fields: Fields },
}

fn valid_date(date: &str) -> bool {
    let mut parts = date.split('-');
    let (Some(y), Some(m), Some(d), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return false;
    };
    let (Ok(year), Ok(month), Ok(day)) = (y.parse::<i32>(), m.parse::<u8>(), d.parse::<u8>())
    else {
        return false;
    };
    let Ok(month) = time::Month::try_from(month) else {
        return false;
    };
    year > 0
        && time::Date::from_calendar_date(year, month, day)
            .is_ok_and(|valid| valid.to_string() == date)
}

fn validate(fields: &Fields, gear: bool, adding: bool) -> Result<()> {
    let (required, optional, categories) = if gear {
        (GEAR_REQUIRED, GEAR_OPTIONAL, GEAR_CATEGORIES)
    } else {
        (REQUIRED, OPTIONAL, CATEGORIES)
    };
    if adding {
        for key in required {
            if !fields.contains_key(*key) {
                return Err(format!("缺少必填字段 {key}"));
            }
        }
    } else if fields.is_empty() || fields.contains_key("id") {
        return Err("fields 不能为空，也不能改写 id".into());
    }
    let default_values = defaults(gear);
    for (key, value) in fields {
        let key = key.as_str();
        if !required.contains(&key) && !optional.contains(&key) && default_values.get(key).is_none()
        {
            return Err(format!("未知字段 {key}，请检查 schema"));
        }
        let text = value.as_str().unwrap_or("");
        let ok = match key {
            "id" | "orderId" => {
                !text.is_empty() && !text.chars().any(|c| c.is_whitespace() || c.is_control())
            }
            "category" => categories.contains(&text),
            "status" => STATUSES.contains(&text),
            "model3d" => MODELS.contains(&text),
            "safetyLevel" => SAFETY.contains(&text),
            "purchaseDate" => valid_date(text),
            "priceTotal" => value.as_f64().is_some_and(|v| v.is_finite() && v >= 0.0),
            "remainingPct" => value.as_f64().is_some_and(|v| (0.0..=100.0).contains(&v)),
            "quantity" => value
                .as_i64()
                .is_some_and(|v| (0..=MAX_QUANTITY).contains(&v)),
            "keySpecs" => value.as_array().is_some_and(|specs| {
                specs.iter().all(|spec| {
                    spec.as_object().is_some_and(|obj| obj.len() == 2)
                        && ["label", "value"]
                            .iter()
                            .all(|k| spec[*k].as_str().is_some_and(|s| !s.trim().is_empty()))
                })
            }),
            _ if required.contains(&key) || key == "unit" => !text.trim().is_empty(),
            _ => value.is_string(),
        };
        if !ok {
            return Err(format!("字段 {key} 的类型或取值不正确，请检查 schema"));
        }
    }
    Ok(())
}

fn same_product(a: &Value, b: &Value) -> bool {
    let same = |key: &str| {
        // Keep SI prefixes case-sensitive (e.g. mΩ and MΩ).
        let part = |item: &Value| {
            item[key]
                .as_str()
                .unwrap_or("")
                .replace(['µ', 'μ'], "u")
                .split_whitespace()
                .collect::<String>()
        };
        part(a) == part(b)
    };
    a["orderId"].as_str().is_some_and(|s| !s.is_empty())
        && a["orderId"] == b["orderId"]
        && [
            "category",
            "package",
            "value",
            "voltageRating",
            "currentRating",
            "dielectricOrSpec",
        ]
        .iter()
        .all(|k| same(k))
        && (!matches!(a["category"].as_str(), Some("ic" | "other" | "connector")) || same("name"))
}

fn change(store: &mut Value, op: Operation) -> Result<Value> {
    use Operation::*;
    let gear = matches!(op, GearAdd { .. } | GearUpdate { .. });
    let kind = match &op {
        Add { .. } => "add",
        GearAdd { .. } => "gear-add",
        Adjust { .. } => "adjust",
        Update { .. } => "update",
        GearUpdate { .. } => "gear-update",
    };
    let key = if gear { "gear" } else { "components" };
    let items = store[key]
        .as_array_mut()
        .ok_or_else(|| format!("缺少有效数组 {key}"))?;
    let (index, before, after) = match op {
        Add { item } | GearAdd { item } => {
            validate(&item, gear, true)?;
            let mut after = defaults(gear);
            after.as_object_mut().unwrap().extend(item);
            (items.len(), Value::Null, after)
        }
        Adjust { ref id, .. } | Update { ref id, .. } | GearUpdate { ref id, .. } => {
            let index = items
                .iter()
                .position(|row| row["id"] == id.as_str())
                .ok_or_else(|| format!("找不到对应记录 {id}"))?;
            let before = items[index].clone();
            let mut after = before.clone();
            match op {
                Adjust { delta, .. } => {
                    if delta == 0 {
                        return Err("delta 不能为 0".into());
                    }
                    let new = before["quantity"]
                        .as_i64()
                        .and_then(|qty| qty.checked_add(delta))
                        .filter(|n| (0..=MAX_QUANTITY).contains(n))
                        .ok_or("库存不足或数量超出范围")?;
                    after["quantity"] = json!(new);
                }
                Update { fields, .. } | GearUpdate { fields, .. } => {
                    validate(&fields, gear, false)?;
                    after
                        .as_object_mut()
                        .ok_or("记录必须是对象")?
                        .extend(fields);
                }
                _ => unreachable!(),
            }
            (index, before, after)
        }
    };
    if !gear
        && !same_product(&before, &after)
        && items
            .iter()
            .any(|row| row["id"] != after["id"] && same_product(&after, row))
    {
        return Err("同订单下已有相同规格的元件，请先核对现有记录".into());
    }
    let change = json!({"op":kind, "id":after["id"], "before":before, "after":after});
    if index == items.len() {
        items.push(after);
    } else {
        items[index] = after;
    }
    Ok(change)
}

pub fn apply(store: &mut Value, input: &str) -> Result<Value> {
    let batch: Batch = serde_json::from_str(input.trim_start_matches('\u{feff}'))
        .map_err(|e| format!("批次格式错误：{e}"))?;
    if batch.operations.is_empty() {
        return Err("operations 不能为空".into());
    }
    // Keep the caller's snapshot untouched if any later operation fails.
    let mut next = store.clone();
    let mut changes = Vec::new();
    let mut ids = HashSet::new();
    for row in rows(store, "components")?
        .iter()
        .chain(rows(store, "gear")?)
    {
        let id = row["id"].as_str().ok_or("数据中存在无效 id")?;
        if !ids.insert(id.to_owned()) {
            return Err(format!("数据中存在重复 id {id}"));
        }
    }
    for (i, op) in batch.operations.into_iter().enumerate() {
        let summary = change(&mut next, op).map_err(|e| format!("第 {} 项：{e}", i + 1))?;
        if summary["before"].is_null() && !ids.insert(summary["id"].as_str().unwrap().to_owned()) {
            return Err(format!("第 {} 项：id {} 已存在", i + 1, summary["id"]));
        }
        changes.push(summary);
    }
    // Append while processing so that updates can target earlier additions. Move
    // each new group to the top only once, preserving the original order.
    for key in ["components", "gear"] {
        let old_count = rows(store, key)?.len();
        let items = next[key]
            .as_array_mut()
            .ok_or_else(|| format!("缺少有效数组 {key}"))?;
        items.rotate_left(old_count);
    }
    *store = next;
    Ok(json!({"count":changes.len(),"changes":changes}))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(store: &Value, args: &[&str]) -> Result<Value> {
        run(
            &args.iter().map(|s| s.to_string()).collect::<Vec<_>>(),
            store,
        )
    }

    fn sample() -> Value {
        json!({
            "components": [
                {"id":"c1", "name":"贴片电容", "category":"mlcc", "value":"10µF", "package":"0603",
                 "quantity":3, "unit":"个", "binLocation":"C-01", "orderId":"9007199254740993",
                 "priceTotal":2, "status":"owned"},
                {"id":"c2","status":"cart"},
                {"id":"c3","status":"wishlist"}
            ],
            "gear":[{"id":"g","model":"H-735","status":"wishlist"}],
            "theme":"dark"
        })
    }

    #[test]
    fn search_matches_all_tokens_and_respects_status() {
        let db = sample();
        let query = |q: &str| read(&db, &["list", "--query", q]).unwrap();
        assert_eq!(query("0603 10uF c-01")["items"][0]["id"], "c1");
        assert_eq!(query("9007199254740993")["count"], 1);
        assert_eq!(query("0603 1uF")["count"], 0);
        assert_eq!(read(&db, &["list"]).unwrap()["count"], 1);
        assert_eq!(read(&db, &["list", "--all"]).unwrap()["count"], 3);
        assert_eq!(
            read(&db, &["gear", "--query", "h-735"]).unwrap()["count"],
            1
        );
        assert_eq!(read(&db, &["get", "g"]).unwrap()["item"]["model"], "H-735");
        for invalid in [
            &["list", "--query"][..],
            &["list", "--anything"],
            &["get", "missing"],
            &["gear", "--all"],
            &["unknown"],
        ] {
            assert!(read(&db, invalid).is_err());
        }
    }

    #[test]
    fn schema_example_works_without_live_data() {
        let doc = read(&json!({}), &["schema"]).unwrap();
        let mut db = sample();
        let result = apply(&mut db, &doc["example"].to_string()).unwrap();
        assert_eq!(result["count"], 5);
        assert_eq!(result["changes"][0]["before"], Value::Null);
        assert_eq!(result["changes"][1]["before"]["quantity"], 100);
        assert_eq!(result["changes"][1]["after"]["quantity"], 98);
        assert_eq!(db["components"][0]["quantity"], 98);
        assert_eq!(db["components"][0]["unit"], "个");
        assert_eq!(db["components"][0]["binLocation"], "C-04");
        assert_eq!(db["gear"][0]["note"], "备用");
        assert_eq!(db["gear"][0]["keySpecs"], json!([]));
        assert_eq!(db["theme"], "dark");
    }

    #[test]
    fn batch_is_atomic_even_when_last_change_fails() {
        let original = sample();
        for invalid in [
            json!({"op":"adjust","id":"c1","delta":-5}),
            json!({"op":"adjust","id":"c1","delta":9223372036854775807_i64}),
            json!({"op":"adjust","id":"c1","delta":-1,"unknown":"extra"}),
            json!({"op":"delete","id":"c1"}),
            json!({"op":"gear-update","id":"g","fields":{"remainingPct":101}}),
            json!({"op":"gear-update","id":"g","fields":{"keySpecs":[{"label":"a"}]}}),
            json!({"op":"update","id":"g","fields":{"name":"x"}}),
            json!({"op":"add","item":{"id":"missing"}}),
            json!({"op":"add","item":{"id":"g","name":"x","category":"ic","value":"x","package":"x","quantity":1}}),
        ] {
            let mut db = original.clone();
            let input =
                json!({"operations":[{"op":"adjust","id":"c1","delta":1},invalid]}).to_string();
            assert!(apply(&mut db, &input).is_err(), "{input}");
            assert_eq!(db, original);
        }
    }

    #[test]
    fn validates_patches_and_preserves_untouched_data() {
        let mut db = sample();
        for fields in [
            json!({}),
            json!({"id":"changed"}),
            json!({"quantity":-1}),
            json!({"quantity":1.2}),
            json!({"quantity":9007199254740992_i64}),
            json!({"status":"OWNED"}),
            json!({"category":"unknown"}),
            json!({"safetyLevel":"ok"}),
            json!({"priceTotal":-2}),
            json!({"name":" "}),
            json!({"model":"x"}),
            json!({"orderId":123}),
            json!({"purchaseDate":"2026-02-29"}),
            json!({"purchaseDate":"2024-2-1"}),
        ] {
            let input =
                json!({"operations":[{"op":"update","id":"c1","fields":fields}]}).to_string();
            assert!(apply(&mut db, &input).is_err(), "{input}");
        }
        let patch = json!({"operations":[
            {"op":"update","id":"c1","fields":{"purchaseDate":"2024-02-29","binLocation":"B-02"}},
            {"op":"adjust","id":"c1","delta":-3}
        ]});
        apply(&mut db, &patch.to_string()).unwrap();
        assert_eq!(db["components"][0]["quantity"], 0);
        assert_eq!(db["components"][0]["binLocation"], "B-02");
        assert_eq!(db["components"][0]["orderId"], "9007199254740993");
    }

    #[test]
    fn rejects_duplicate_purchase_but_preserves_order_of_distinct_lines() {
        let mut db = sample();
        let mut item = db["components"][0].clone();
        item["id"] = json!("c4");
        item["value"] = json!("10uF");
        let add = |part: &Value| json!({"op":"add","item":part});
        assert!(apply(&mut db, &json!({"operations":[add(&item)]}).to_string()).is_err());
        item["value"] = json!("1uF");
        let mut second = item.clone();
        second["id"] = json!("c5");
        second["value"] = json!("22pF");
        let input = json!({"operations":[add(&item),add(&second)]}).to_string();
        apply(&mut db, &input).unwrap();
        assert_eq!(db["components"][0]["id"], "c4");
        assert_eq!(db["components"][1]["id"], "c5");
        assert_eq!(db["components"][2]["id"], "c1");
        assert!(apply(&mut db, &input).is_err());
    }
}
