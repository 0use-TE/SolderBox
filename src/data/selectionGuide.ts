export interface GuideEntry {
  part: string;
  spec: string;
  package: string;
  reason: string;
  scenarios: string[];
  caution?: string;
}

export interface GuideSection {
  id: string;
  title: string;
  entries: GuideEntry[];
}

export const SELECTION_GUIDE: GuideSection[] = [
  {
    id: "cap",
    title: "电容（按电压与频率分工）",
    entries: [
      {
        part: "100nF (104K) X7R 50V",
        spec: "50V · X7R",
        package: "0603",
        reason: "高频阻抗极低、50V 耐压余量充足，3.3V~24V 全电压通吃",
        scenarios: ["每颗芯片供电脚退耦", "TPS54302 自举电容 (BOOT)", "数字毛刺滤除"],
      },
      {
        part: "1µF ~ 10µF 低压 MLCC",
        spec: "10V / 16V · X5R/X7R",
        package: "0603",
        reason: "5V/3.3V 下直流偏置衰减可控，体积小省空间",
        scenarios: ["5V Type-C 输入滤波", "3.3V LDO 输入输出", "MCU 主控电源稳压"],
        caution: "禁止用于 24V 电路",
      },
      {
        part: "10µF 50V / 22µF 25V MLCC",
        spec: "50V / 25V · X5R",
        package: "1206",
        reason: "1206 介质体积大，高压下真实有效容值不会暴跌，手焊不立碑",
        scenarios: ["24V Buck 输入主滤波 (C3)", "5V/12V Buck 输出滤波 (C6/C7)"],
      },
      {
        part: "12pF / 18pF / 22pF C0G",
        spec: "50V · C0G/NP0",
        package: "0603",
        reason: "C0G 几乎零温漂、损耗极低，保证晶振频率精准不起振失败",
        scenarios: ["8M / 12M / 24M / 25M 主晶振", "32.768kHz RTC 晶振"],
      },
      {
        part: "100µF ~ 470µF 铝电解",
        spec: "16V (5V用) / 35~50V (24V用)",
        package: "贴片 SMD",
        reason: "充当毫秒级大水塘，吸收电机启动拉低与刹车反电动势",
        scenarios: ["16V：5V 舵机 / USB 储能", "35~50V：24V 电机母线滤波"],
        caution: "铝壳涂黑半月侧为负极 (-)",
      },
    ],
  },
  {
    id: "res",
    title: "常用电阻（0603 1% E12/E24）",
    entries: [
      {
        part: "0Ω",
        spec: "跳线电阻",
        package: "0603",
        reason: "替代飞线连通不同网络，方便调试时断开测量电流",
        scenarios: ["模块供电隔离", "单点接地", "预留兼容焊盘"],
      },
      {
        part: "220Ω / 1kΩ / 10kΩ",
        spec: "±1% · 1/10W",
        package: "0603",
        reason: "最通用的限流与上下拉阻值，覆盖绝大多数数字逻辑与指示灯",
        scenarios: ["1kΩ：3.3V/5V LED 限流", "10kΩ：24V LED 限流 / GPIO 下拉 / 复位上拉"],
      },
      {
        part: "4.7kΩ / 5.1kΩ",
        spec: "±1% · 1/10W",
        package: "0603",
        reason: "通信总线与 Type-C 协议标准指定阻值",
        scenarios: ["4.7kΩ：I2C (SDA/SCL) 上拉", "5.1kΩ：Type-C CC1/CC2 申请 5V 供电"],
      },
      {
        part: "75kΩ + 10kΩ / 68kΩ + 15kΩ",
        spec: "±1% · E24 常见值",
        package: "0603",
        reason: "避免冷门 E96 阻值（如 13.3k/45.3k），常用料盒直接配出精准输出电压",
        scenarios: ["TPS54302：75k+10k → 5.07V", "SY8089：68k+15k → 3.32V"],
      },
    ],
  },
  {
    id: "diode",
    title: "二极管 & TVS 浪涌保护",
    entries: [
      {
        part: "SS34 (3A / 40V)",
        spec: "正向压降 ~0.45V",
        package: "SMA",
        reason: "低压下肖特基耐压越高 Vf 越大，5V/12V 选 40V 压降最小、发热最低",
        scenarios: ["5V / 12V 防反接", "双电源切换", "低压防倒灌"],
      },
      {
        part: "SS56 / B560C (5A / 60V)",
        spec: "正向压降 ~0.60V",
        package: "SMC",
        reason: "24V 浪涌钳位可达 38.9V，40V 管易击穿；60V 留足余量且 SMC 散热好",
        scenarios: ["24V 总输入防反接", "24V 降压前防倒灌", "LM2596 高频续流"],
      },
      {
        part: "M7 / 1N4007 (1A / 1000V)",
        spec: "普通整流管",
        package: "SMA",
        reason: "耐压极高、漏电极小、极便宜；低频场景不要求高速",
        scenarios: ["继电器线圈续流", "交流 220V 桥式整流", "小电流防反接"],
      },
      {
        part: "SMBJ24A / SMAJ5.0A",
        spec: "600W / 400W 单向 TVS",
        package: "SMB / SMA",
        reason: "纳秒级击穿泄放高压尖峰，平时几乎零漏电",
        scenarios: ["SMBJ24A：24V 母线抗电机浪涌", "SMAJ5.0A：5V USB/MCU 防浪涌"],
        caution: "白杠负极接正电源，无杠端接 GND",
      },
    ],
  },
  {
    id: "inductor",
    title: "功率电感 & 保险丝",
    entries: [
      {
        part: "2.2µH 一体成型",
        spec: "Isat ≥ 2.5A",
        package: "0420 (4×4×2mm)",
        reason: "5V 转 3.3V/1.8V 芯片频率高达 1~1.5MHz 且压差小，小感值即可稳流",
        scenarios: ["5V → 3.3V / 1.8V / 1.2V (如 SY8089)"],
      },
      {
        part: "4.7µH 一体成型",
        spec: "Isat ≥ 3A",
        package: "0530 (5×5×3mm)",
        reason: "12V 芯片频率约 500~800kHz，压差增大，4.7µH 为 12V 降压标准值",
        scenarios: ["12V → 5V / 3.3V 同步 Buck"],
      },
      {
        part: "15µH 一体成型",
        spec: "Isat ≥ 2.7A",
        package: "0630 (7×7×3mm)",
        reason: "24V→5V 压差高达 19V 且频率降至 400kHz，需大感值与大磁芯防磁饱和",
        scenarios: ["24V → 5V 降压 (如 TPS54302)"],
      },
      {
        part: "1812 自恢复保险丝 (PPTC)",
        spec: "3A · 8V (5V用) / 30~33V (24V用)",
        package: "1812",
        reason: "短路自动断开、冷却后自动恢复，扛得住电机与电容上电冲击",
        scenarios: ["8V 款：5V Type-C 入口", "30V/33V 款：24V 电源总入口"],
        caution: "耐压必须高于工作电压 × 1.25",
      },
    ],
  },
];
