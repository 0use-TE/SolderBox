import { ComponentCategory, ComponentItem, ItemStatus, SafetyLevel } from "../types";

function detectCategory(text: string): ComponentCategory {
  if (/TVS|SMAJ|SMBJ|SMCJ|ESD/i.test(text)) return "tvs";
  if (/保险丝|PPTC|PTTC|自恢复|FUSE/i.test(text)) return "fuse";
  if (/电解电容|铝电解/i.test(text)) return "electrolytic";
  if (/贴片电容|陶瓷电容|C0G|NP0|X7R|X5R|\d+(?:pF|nF|uF)/i.test(text) && !/电解/.test(text)) return "mlcc";
  if (/电阻|欧姆|\d+(?:\.\d+)?[kKmMrRΩ](?:\b|欧)/.test(text)) return "resistor";
  if (/LED|发光管|发光二极管/i.test(text)) return "led";
  if (/肖特基|二极管|1N400|1N58|SS\d{2}|B560|M7|BAT54/i.test(text)) return "diode";
  if (/Type-C|母座|端子|KF301|排针|接插件|插座/i.test(text)) return "connector";
  if (/电感|SWPA|NR|0630|6045|\d+uH/i.test(text)) return "inductor";
  if (/TPS|LM2596|DRV8871|AMS1117|STM32|ESP32|RV1106|芯片|IC/i.test(text)) return "ic";
  return "other";
}

function detectPackage(text: string): string {
  const m = text.match(/(0201|0402|0603|0805|1206|1812|2410|2512|SMA|SMB|SMC|SOD-?123|SOD-?323|SOD-?523|SOT-?23(?:-\d)?|SO-8|QFN-\d+|\d+(?:\.\d+)?[*×x]\d+(?:\.\d+)?mm)/i);
  return m ? m[1].toUpperCase() : "未标封装";
}

function detectVoltage(text: string): string | undefined {
  const m = text.match(/(\d+(?:\.\d+)?)\s*V(?![a-zA-Z])/i);
  return m ? `${m[1]}V` : undefined;
}

function detectValue(text: string, cat: ComponentCategory): string {
  if (cat === "resistor") {
    const m = text.match(/(?:阻值[:：]?\s*|;)(\d+(?:\.\d+)?\s*[kKmMrRΩ])/i) || text.match(/\b(\d+(?:\.\d+)?[kKmMrR])\b/);
    return m ? m[1].toUpperCase().replace("R", "Ω") : "贴片电阻";
  }
  if (cat === "mlcc" || cat === "electrolytic") {
    const m = text.match(/(\d+(?:\.\d+)?\s*(?:pF|nF|uF))/i);
    return m ? m[1].replace(/u/i, "µ") : "电容";
  }
  if (cat === "diode" || cat === "tvs") {
    const m = text.match(/(SS\d{2,3}|B560C|M[1-7]|1N\d{4}|SM[ABC]J[\d.]+C?A|BAT54[SCA]?)/i);
    return m ? m[1].toUpperCase() : "二极管";
  }
  if (cat === "fuse") {
    const m = text.match(/(\d+(?:\.\d+)?\s*(?:A|mA))/i);
    return m ? m[1] : "保险丝";
  }
  return text.slice(0, 18);
}

function detectQuantity(text: string): { qty: number; unit: string } {
  const packMatch = text.match(/[（(]\s*(\d+)\s*(只|个|颗|pcs|PCS)\s*[)）]/) || text.match(/(\d+)\s*(只|个|颗)/);
  const multMatch = text.match(/\bx(\d+)\b/i);
  const packQty = packMatch ? parseInt(packMatch[1], 10) : 1;
  const mult = multMatch ? parseInt(multMatch[1], 10) : 1;
  const unit = packMatch ? packMatch[2] : "个";
  return { qty: packQty * mult, unit };
}

function detectSafety(cat: ComponentCategory, voltage?: string): { level: SafetyLevel; note?: string } {
  if (!voltage) return { level: "safe" };
  const v = parseFloat(voltage);
  if (Number.isNaN(v)) return { level: "safe" };
  if ((cat === "fuse" || cat === "mlcc" || cat === "electrolytic") && v <= 10) {
    return { level: "danger", note: `耐压仅 ${voltage} · 严禁用于 24V 电路！` };
  }
  if ((cat === "mlcc" || cat === "electrolytic") && v <= 16) {
    return { level: "caution", note: `耐压 ${voltage} · 仅限 ≤12V 电路，勿接 24V` };
  }
  return { level: "safe" };
}

/**
 * Parses pasted Taobao cart / order text into structured ComponentItem drafts.
 */
export function parseTaobaoText(raw: string): ComponentItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ComponentItem[] = [];
  let currentShop = "";
  let currentStatus: ItemStatus = "cart";
  let currentOrderId = "";

  // Group into item blocks whenever we see a markdown link [title](item.taobao.com...) or price line
  let block: string[] = [];
  const flushBlock = () => {
    if (block.length === 0) return;
    const joined = block.join(" ");
    // Must look like an actual item (has specs or price or taobao item link)
    if (!/item\.taobao|容值|阻值|颜色|封装|￥\d|0603|0805|1206|SMA|SMB|SMC|1812/i.test(joined)) {
      block = [];
      return;
    }
    const cat = detectCategory(joined);
    const pkg = detectPackage(joined);
    const voltage = detectVoltage(joined);
    const value = detectValue(joined, cat);
    const { qty, unit } = detectQuantity(joined);
    const priceMatches = [...joined.matchAll(/￥\s*(\d+(?:\.\d+)?)/g)].map((m) => parseFloat(m[1]));
    const price = priceMatches.length ? priceMatches[0] : 0;
    const safety = detectSafety(cat, voltage);

    // Build concise title
    const titleMatch = joined.match(/\[([^\]]{3,40})\]\(https?:\/\/item\.taobao/);
    const cleanTitle = titleMatch
      ? `${pkg !== "未标封装" ? pkg + " " : ""}${value} ${titleMatch[1].replace(/\[交易快照\]/, "").slice(0, 16).trim()}`
      : `${pkg} ${value}`;

    results.push({
      id: `imp-${Date.now()}-${results.length}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanTitle,
      category: cat,
      value,
      package: pkg,
      voltageRating: voltage,
      quantity: qty,
      unit,
      status: currentStatus,
      priceTotal: price,
      shop: currentShop || undefined,
      orderId: currentOrderId || undefined,
      purchaseDate: new Date().toISOString().slice(0, 10),
      safetyLevel: safety.level,
      safetyNote: safety.note,
      notes: "从淘宝文本一键解析导入",
    });
    block = [];
  };

  for (const line of lines) {
    const orderM = line.match(/订单号[:：]\s*(\d+)/);
    if (orderM) {
      flushBlock();
      currentOrderId = orderM[1];
      currentStatus = "owned";
    }
    const shopM = line.match(/\[([^\]]+?(?:旗舰店|商城|电子|保险丝|工具|专营店))\]/);
    if (shopM) {
      currentShop = shopM[1];
      if (!orderM) currentStatus = "owned";
    }
    if (/待取件|已签收|交易成功/.test(line)) currentStatus = "owned";

    if (/\[[^\]]+\]\(https?:\/\/item\.taobao\.com/.test(line)) {
      flushBlock();
      block.push(line);
    } else {
      block.push(line);
    }
  }
  flushBlock();

  return results;
}
