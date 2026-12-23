import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  Card,
  FluentProvider,
  Input,
  Slider,
  tokens,
  webDarkTheme,
  webLightTheme,
} from "@fluentui/react-components";
import {
  BookOpen,
  ClipboardPaste,
  Cpu,
  Download,
  Minus,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import type { Update } from "@tauri-apps/plugin-updater";
import {
  ComponentCategory,
  ComponentItem,
  GearCategory,
  GearItem,
  GearModelType,
  ItemStatus,
  SolderBoxStore,
  ThemeMode,
} from "./types";
import { INITIAL_STORE } from "./data/seedData";
import { SELECTION_GUIDE } from "./data/selectionGuide";
import { loadStore, saveStore } from "./utils/storage";
import { parseTaobaoText } from "./utils/taobaoParser";
import {
  checkForAppUpdate,
  downloadAndInstallUpdate,
  type UpdateState,
} from "./utils/updater";
import Gear3DViewer from "./components/Gear3DViewer";

type NavTab = "gear" | "components" | "guide";

const CATEGORY_LABELS: Record<ComponentCategory, string> = {
  resistor: "电阻",
  mlcc: "陶瓷电容",
  electrolytic: "铝电解",
  diode: "二极管",
  tvs: "TVS",
  fuse: "保险丝",
  led: "LED",
  connector: "接插件",
  inductor: "电感",
  ic: "芯片",
  other: "其他",
};

const GEAR_LABELS: Record<GearCategory, string> = {
  station: "设备",
  consumable: "耗材",
  handtool: "工具",
  accessory: "配件",
};

const STATUS_LABELS: Record<ItemStatus, string> = {
  owned: "有",
  pickup: "有",
  shipping: "有",
  cart: "待购",
  wishlist: "无",
};

export default function App() {
  const [store, setStore] = useState<SolderBoxStore>(INITIAL_STORE);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false
  );
  const [loaded, setLoaded] = useState(false);
  const [dataPath, setDataPath] = useState("");
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [updateState, setUpdateState] = useState<UpdateState>({ status: "idle" });
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("gear");
  const [selectedGearId, setSelectedGearId] = useState<string>("gear-hotplate");

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<ComponentCategory | "all">("all");
  const [guideTab, setGuideTab] = useState<string>("all");

  const [showAddComp, setShowAddComp] = useState(false);
  const [showAddGear, setShowAddGear] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [rawTaobao, setRawTaobao] = useState("");
  const [parsedList, setParsedList] = useState<ComponentItem[]>([]);

  const [compDraft, setCompDraft] = useState<Partial<ComponentItem>>({
    category: "resistor",
    package: "0603",
    quantity: 100,
    unit: "只",
    status: "owned",
    priceTotal: 2,
    safetyLevel: "safe",
  });
  const [gearDraft, setGearDraft] = useState<Partial<GearItem>>({
    category: "handtool",
    model3d: "tweezers",
    status: "owned",
    priceTotal: 0,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadStore().then(({ store: s, path }) => {
      setStore(s);
      setDataPath(path);
      if (s.gear.length > 0) setSelectedGearId(s.gear[0].id);
      setLoaded(true);
    });
    getVersion().then((v) => setAppVersion(v)).catch(() => {});
    // Startup silent update check
    checkForAppUpdate()
      .then(({ state, update }) => {
        if (state.status === "available" && update) {
          setUpdateState(state);
          setPendingUpdate(update);
        }
      })
      .catch(() => {});
  }, []);

  const handleCheckUpdate = async () => {
    if (updateState.status === "checking" || updateState.status === "downloading") return;
    setUpdateState({ status: "checking" });
    const { state, update } = await checkForAppUpdate();
    setUpdateState(state);
    setPendingUpdate(update);
    if (state.status === "latest" || state.status === "error") {
      setTimeout(() => {
        setUpdateState((cur) => (cur.status === state.status ? { status: "idle" } : cur));
      }, 3000);
    }
  };

  const handleInstallUpdate = async () => {
    if (!pendingUpdate || updateState.status === "downloading") return;
    setUpdateState({ status: "downloading", version: pendingUpdate.version, progress: 0 });
    try {
      await downloadAndInstallUpdate(pendingUpdate, (progress) => {
        setUpdateState({ status: "downloading", version: pendingUpdate.version, progress });
      });
    } catch (err) {
      setUpdateState({
        status: "error",
        message: err instanceof Error ? err.message : "更新失败",
      });
    }
  };

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      saveStore(store).then((p) => setDataPath(p)).catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [store, loaded]);

  const dark = store.theme === "auto" ? systemDark : store.theme === "dark";

  const cycleTheme = () => {
    const order: ThemeMode[] = ["auto", "light", "dark"];
    const next = order[(order.indexOf(store.theme) + 1) % order.length];
    setStore((prev) => ({ ...prev, theme: next }));
  };

  const selectedGear = useMemo(
    () => store.gear.find((g) => g.id === selectedGearId) || store.gear[0],
    [store.gear, selectedGearId]
  );

  const purchasedComponents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.components.filter((c) => {
      if (c.status === "cart" || c.status === "wishlist") return false;
      if (catFilter !== "all" && c.category !== catFilter) return false;
      if (!q) return true;
      return [c.name, c.value, c.package, c.voltageRating, c.binLocation, c.safetyNote]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [store.components, search, catFilter]);

  const updateComponent = (id: string, patch: Partial<ComponentItem>) => {
    setStore((prev) => ({
      ...prev,
      components: prev.components.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const deleteComponent = (id: string) => {
    setStore((prev) => ({
      ...prev,
      components: prev.components.filter((c) => c.id !== id),
    }));
  };

  const updateGear = (id: string, patch: Partial<GearItem>) => {
    setStore((prev) => ({
      ...prev,
      gear: prev.gear.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  };

  const handleAddComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compDraft.name || !compDraft.value) return;
    const item: ComponentItem = {
      id: `cmp-${Date.now()}`,
      name: compDraft.name.trim(),
      category: compDraft.category || "other",
      value: compDraft.value.trim(),
      package: compDraft.package?.trim() || "0603",
      voltageRating: compDraft.voltageRating?.trim() || undefined,
      quantity: Number(compDraft.quantity) || 1,
      unit: compDraft.unit || "个",
      binLocation: compDraft.binLocation?.trim() || undefined,
      status: "owned",
      priceTotal: Number(compDraft.priceTotal) || 0,
      safetyLevel: compDraft.safetyLevel || "safe",
      safetyNote: compDraft.safetyNote?.trim() || undefined,
    };
    setStore((prev) => ({ ...prev, components: [item, ...prev.components] }));
    setShowAddComp(false);
  };

  const handleAddGear = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gearDraft.name) return;
    const item: GearItem = {
      id: `gear-${Date.now()}`,
      name: gearDraft.name.trim(),
      category: gearDraft.category || "handtool",
      model: gearDraft.model?.trim() || "常规",
      model3d: (gearDraft.model3d as GearModelType) || "tweezers",
      status: gearDraft.status || "owned",
      priceTotal: Number(gearDraft.priceTotal) || 0,
      keySpecs: [{ label: "型号", value: gearDraft.model?.trim() || "常规" }],
    };
    setStore((prev) => ({ ...prev, gear: [...prev.gear, item] }));
    setSelectedGearId(item.id);
    setShowAddGear(false);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solderbox-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const parsed = JSON.parse(String(r.result)) as SolderBoxStore;
        if (parsed && Array.isArray(parsed.components) && Array.isArray(parsed.gear)) {
          setStore(parsed);
        }
      } catch {
        // ignore invalid file
      }
    };
    r.readAsText(f);
    e.target.value = "";
  };

  const nativeSelectStyle: React.CSSProperties = {
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    borderColor: tokens.colorNeutralStroke1,
  };

  return (
    <FluentProvider
      theme={dark ? webDarkTheme : webLightTheme}
      style={{ height: "100%", display: "flex", overflow: "hidden" }}
    >
      <div
        className="h-full w-full flex overflow-hidden select-none"
        style={{ backgroundColor: tokens.colorNeutralBackground3 }}
      >
        {/* LEFT NAVIGATION */}
        <aside
          className="w-44 shrink-0 flex flex-col justify-between p-2.5"
          style={{
            backgroundColor: tokens.colorNeutralBackground2,
            borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
          }}
        >
          <div className="space-y-3">
            <div className="px-2.5 pt-1 pb-1 font-semibold text-sm">SolderBox</div>

            <nav className="space-y-1">
              {(
                [
                  { id: "gear", label: "焊接装备", icon: Wrench },
                  { id: "components", label: "已购元件", icon: Cpu },
                  { id: "guide", label: "选型指南", icon: BookOpen },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    style={{
                      backgroundColor: active ? tokens.colorNeutralBackground1 : "transparent",
                      color: active ? tokens.colorNeutralForeground1 : tokens.colorNeutralForeground2,
                      boxShadow: active ? tokens.shadow2 : "none",
                    }}
                    className="relative w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium cursor-pointer transition"
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full"
                        style={{ backgroundColor: tokens.colorBrandForeground1 }}
                      />
                    )}
                    <Icon
                      className="w-4 h-4"
                      style={{ color: active ? tokens.colorBrandForeground1 : undefined }}
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div
            className="space-y-1.5 pt-2"
            style={{ borderTop: `1px solid ${tokens.colorNeutralStroke2}` }}
          >
            {updateState.status === "available" && pendingUpdate ? (
              <Button
                size="small"
                appearance="primary"
                style={{ width: "100%" }}
                onClick={handleInstallUpdate}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                更新到 v{pendingUpdate.version}
              </Button>
            ) : updateState.status === "downloading" ? (
              <div
                className="px-2 py-1 text-[11px] rounded text-center"
                style={{
                  backgroundColor: tokens.colorBrandBackground2,
                  color: tokens.colorBrandForeground2,
                }}
              >
                下载中 {updateState.progress ?? 0}%
              </div>
            ) : (
              <div className="flex items-center justify-between px-1.5">
                <span
                  className="text-[11px] truncate"
                  style={{
                    color:
                      updateState.status === "error"
                        ? tokens.colorPaletteRedForeground1
                        : tokens.colorNeutralForeground3,
                  }}
                  title={updateState.message}
                >
                  {updateState.status === "checking"
                    ? "检查中..."
                    : updateState.status === "latest"
                    ? "已是最新"
                    : updateState.status === "error"
                    ? "检查失败"
                    : `v${appVersion}`}
                </span>
                <Button
                  size="small"
                  appearance="subtle"
                  title="检查更新"
                  disabled={updateState.status === "checking"}
                  onClick={handleCheckUpdate}
                  icon={
                    <RefreshCw
                      className={`w-3 h-3 ${updateState.status === "checking" ? "animate-spin" : ""}`}
                    />
                  }
                />
              </div>
            )}

            <div className="flex items-center gap-1">
              <Button
                size="small"
                appearance="subtle"
                onClick={cycleTheme}
                style={{ flex: 1, justifyContent: "center" }}
                icon={
                  store.theme === "auto" ? (
                    <Monitor className="w-3.5 h-3.5" />
                  ) : store.theme === "dark" ? (
                    <Moon className="w-3.5 h-3.5" />
                  ) : (
                    <Sun className="w-3.5 h-3.5" />
                  )
                }
              >
                {store.theme === "auto" ? "自动" : store.theme === "dark" ? "深色" : "浅色"}
              </Button>
              <Button
                size="small"
                appearance="subtle"
                title={`导出 (${dataPath})`}
                onClick={handleExport}
                icon={<Download className="w-3.5 h-3.5" />}
              />
              <Button
                size="small"
                appearance="subtle"
                title="导入备份"
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="w-3.5 h-3.5" />}
              />
              <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportJson} />
            </div>
          </div>
        </aside>

        {/* MAIN STAGE */}
        <main className="flex-1 overflow-y-auto p-5 select-text">
          {/* ==================== TAB 1: 焊接装备 ==================== */}
          {activeTab === "gear" && selectedGear && (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <h1 className="text-lg font-semibold">焊接装备</h1>
                  <Badge appearance="tint" color="brand" size="small">
                    已有 {store.gear.filter((g) => g.status === "owned").length} / {store.gear.length}
                  </Badge>
                </div>
                <Button
                  appearance="primary"
                  size="small"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setShowAddGear(true)}
                >
                  添加装备
                </Button>
              </div>

              <Card style={{ padding: 0, overflow: "hidden" }}>
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div
                    className="lg:col-span-7 min-h-[280px]"
                    style={{ borderRight: `1px solid ${tokens.colorNeutralStroke2}` }}
                  >
                    <Gear3DViewer modelType={selectedGear.model3d} dark={dark} />
                  </div>

                  <div className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs" style={{ color: tokens.colorNeutralForeground3 }}>
                            {GEAR_LABELS[selectedGear.category]}
                          </div>
                          <div className="text-base font-semibold mt-0.5">{selectedGear.name}</div>
                          <div className="text-xs font-mono" style={{ color: tokens.colorNeutralForeground2 }}>
                            {selectedGear.model}
                          </div>
                        </div>
                        <Button
                          size="small"
                          appearance={selectedGear.status === "owned" ? "primary" : "outline"}
                          onClick={() =>
                            updateGear(selectedGear.id, {
                              status: selectedGear.status === "owned" ? "wishlist" : "owned",
                            })
                          }
                        >
                          {selectedGear.status === "owned" ? "✓ 有" : "无（点击设为有）"}
                        </Button>
                      </div>

                      <div
                        className="rounded-md overflow-hidden"
                        style={{
                          border: `1px solid ${tokens.colorNeutralStroke2}`,
                          backgroundColor: tokens.colorNeutralBackground2,
                        }}
                      >
                        {selectedGear.keySpecs.map((sp, i) => (
                          <div
                            key={sp.label}
                            className="flex items-center justify-between px-3 py-2 text-xs"
                            style={{
                              borderTop: i > 0 ? `1px solid ${tokens.colorNeutralStroke2}` : "none",
                            }}
                          >
                            <span style={{ color: tokens.colorNeutralForeground3 }}>{sp.label}</span>
                            <span className="font-mono font-semibold">{sp.value}</span>
                          </div>
                        ))}
                      </div>

                      <Input
                        size="small"
                        value={selectedGear.note || ""}
                        onChange={(_, d) => updateGear(selectedGear.id, { note: d.value })}
                        placeholder="添加型号或使用备注..."
                        style={{ width: "100%" }}
                      />
                    </div>

                    {typeof selectedGear.remainingPct === "number" && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span style={{ color: tokens.colorNeutralForeground3 }}>余量</span>
                          <span className="font-mono font-semibold">{selectedGear.remainingPct}%</span>
                        </div>
                        <Slider
                          min={0}
                          max={100}
                          step={5}
                          value={selectedGear.remainingPct}
                          onChange={(_, d) => updateGear(selectedGear.id, { remainingPct: d.value })}
                          style={{ width: "100%" }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {store.gear.map((g) => {
                  const active = g.id === selectedGear.id;
                  const owned = g.status === "owned";
                  return (
                    <Card
                      key={g.id}
                      onClick={() => setSelectedGearId(g.id)}
                      style={{
                        cursor: "pointer",
                        opacity: owned ? 1 : 0.72,
                        borderColor: active ? tokens.colorBrandStroke1 : undefined,
                        boxShadow: active ? `0 0 0 1px ${tokens.colorBrandStroke1}` : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[13px] truncate">{g.name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateGear(g.id, { status: owned ? "wishlist" : "owned" });
                          }}
                          className="cursor-pointer shrink-0"
                          title="点击切换 有 / 无"
                        >
                          <Badge appearance="tint" color={owned ? "success" : "subtle"} size="small">
                            {owned ? "有" : "无"}
                          </Badge>
                        </button>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span style={{ color: tokens.colorNeutralForeground3 }}>{g.keySpecs[0]?.label}</span>
                        <span className="font-mono font-semibold truncate ml-2">{g.keySpecs[0]?.value}</span>
                      </div>
                      {g.note && (
                        <div className="mt-1 text-[11px] truncate" style={{ color: tokens.colorNeutralForeground3 }}>
                          {g.note}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== TAB 2: 已购元件 ==================== */}
          {activeTab === "components" && (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-lg font-semibold">已购元件 ({purchasedComponents.length})</h1>
                <div className="flex items-center gap-2">
                  <Button
                    size="small"
                    icon={<ClipboardPaste className="w-3.5 h-3.5" />}
                    onClick={() => setShowImport(true)}
                  >
                    淘宝导入
                  </Button>
                  <Button
                    appearance="primary"
                    size="small"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setShowAddComp(true)}
                  >
                    新增元件
                  </Button>
                </div>
              </div>

              <Card className="space-y-2.5">
                <Input
                  value={search}
                  onChange={(_, d) => setSearch(d.value)}
                  placeholder="搜型号 / 封装 / 阻容值 / 耐压 / 格位..."
                  contentBefore={<Search className="w-3.5 h-3.5" />}
                  size="small"
                  style={{ width: "100%" }}
                />

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="small"
                    appearance={catFilter === "all" ? "primary" : "subtle"}
                    onClick={() => setCatFilter("all")}
                  >
                    全部
                  </Button>
                  {(Object.keys(CATEGORY_LABELS) as ComponentCategory[]).map((cat) => {
                    const has = store.components.some(
                      (c) => c.category === cat && c.status !== "cart" && c.status !== "wishlist"
                    );
                    if (!has) return null;
                    return (
                      <Button
                        key={cat}
                        size="small"
                        appearance={catFilter === cat ? "primary" : "subtle"}
                        onClick={() => setCatFilter(cat)}
                      >
                        {CATEGORY_LABELS[cat]}
                      </Button>
                    );
                  })}
                </div>
              </Card>

              <Card style={{ padding: 0, overflowX: "auto" }}>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      style={{
                        backgroundColor: tokens.colorNeutralBackground2,
                        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                        color: tokens.colorNeutralForeground3,
                      }}
                    >
                      <th className="py-2.5 px-3 font-medium">名称</th>
                      <th className="py-2.5 px-3 font-medium">封装</th>
                      <th className="py-2.5 px-3 font-medium">参数 / 耐压</th>
                      <th className="py-2.5 px-3 font-medium">注意</th>
                      <th className="py-2.5 px-3 font-medium">格位</th>
                      <th className="py-2.5 px-3 font-medium">状态</th>
                      <th className="py-2.5 px-3 font-medium text-right">库存</th>
                      <th className="py-2.5 px-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchasedComponents.map((c) => (
                      <tr
                        key={c.id}
                        style={{ borderBottom: `1px solid ${tokens.colorNeutralStroke2}` }}
                      >
                        <td className="py-2 px-3 font-medium">{c.name}</td>
                        <td className="py-2 px-3 font-mono">{c.package}</td>
                        <td className="py-2 px-3 font-mono" style={{ color: tokens.colorNeutralForeground2 }}>
                          {[c.value, c.voltageRating, c.dielectricOrSpec].filter(Boolean).join(" · ")}
                        </td>
                        <td className="py-2 px-3">
                          {c.safetyNote ? (
                            <Badge
                              appearance="tint"
                              color={c.safetyLevel === "danger" ? "danger" : "warning"}
                              size="small"
                            >
                              {c.safetyNote}
                            </Badge>
                          ) : (
                            <span style={{ color: tokens.colorNeutralForeground4 }}>—</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            value={c.binLocation || ""}
                            onChange={(e) => updateComponent(c.id, { binLocation: e.target.value })}
                            style={nativeSelectStyle}
                            className="w-14 px-1.5 py-0.5 rounded border font-mono text-center text-[11px] outline-none"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <Badge appearance="tint" color="success" size="small">
                            {STATUS_LABELS[c.status]}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="small"
                              appearance="subtle"
                              icon={<Minus className="w-3 h-3" />}
                              onClick={() => updateComponent(c.id, { quantity: Math.max(0, c.quantity - 1) })}
                            />
                            <span className="font-mono font-semibold min-w-[38px] text-center">
                              {c.quantity}
                              <span className="font-normal" style={{ color: tokens.colorNeutralForeground3 }}>
                                {c.unit}
                              </span>
                            </span>
                            <Button
                              size="small"
                              appearance="subtle"
                              icon={<Plus className="w-3 h-3" />}
                              onClick={() => updateComponent(c.id, { quantity: c.quantity + 1 })}
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right">
                          <Button
                            size="small"
                            appearance="subtle"
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            onClick={() => deleteComponent(c.id)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}

          {/* ==================== TAB 3: 选型指南 ==================== */}
          {activeTab === "guide" && (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-lg font-semibold">选型指南</h1>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="small"
                    appearance={guideTab === "all" ? "primary" : "subtle"}
                    onClick={() => setGuideTab("all")}
                  >
                    全部
                  </Button>
                  {SELECTION_GUIDE.map((sec) => (
                    <Button
                      key={sec.id}
                      size="small"
                      appearance={guideTab === sec.id ? "primary" : "subtle"}
                      onClick={() => setGuideTab(sec.id)}
                    >
                      {sec.title.split("（")[0]}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {SELECTION_GUIDE.filter((s) => guideTab === "all" || s.id === guideTab).map((sec) => (
                  <Card key={sec.id} style={{ padding: 0, overflow: "hidden" }}>
                    <div
                      className="px-4 py-2.5 font-semibold text-[13px]"
                      style={{
                        backgroundColor: tokens.colorNeutralBackground2,
                        borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
                      }}
                    >
                      {sec.title}
                    </div>
                    <div>
                      {sec.entries.map((entry, idx) => (
                        <div
                          key={entry.part}
                          className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-start"
                          style={{
                            borderTop: idx > 0 ? `1px solid ${tokens.colorNeutralStroke2}` : "none",
                          }}
                        >
                          <div className="md:col-span-3 space-y-1.5">
                            <div className="font-semibold text-[13px]">{entry.part}</div>
                            <div className="flex flex-wrap gap-1">
                              <Badge appearance="tint" color="brand" size="small">
                                {entry.package}
                              </Badge>
                              <Badge appearance="outline" size="small">
                                {entry.spec}
                              </Badge>
                            </div>
                          </div>

                          <div className="md:col-span-5 space-y-1">
                            <div className="text-[11px]" style={{ color: tokens.colorNeutralForeground3 }}>
                              选择原因
                            </div>
                            <div className="leading-relaxed">{entry.reason}</div>
                            {entry.caution && (
                              <div className="text-[11px] font-medium" style={{ color: tokens.colorPaletteRedForeground1 }}>
                                ⚠ {entry.caution}
                              </div>
                            )}
                          </div>

                          <div className="md:col-span-4 space-y-1">
                            <div className="text-[11px]" style={{ color: tokens.colorNeutralForeground3 }}>
                              适用场景
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {entry.scenarios.map((sc) => (
                                <Badge key={sc} appearance="outline" size="small">
                                  {sc}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* MODAL: ADD COMPONENT */}
        {showAddComp && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <Card className="w-full max-w-md">
              <form onSubmit={handleAddComponent} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">新增元件</span>
                  <Button appearance="subtle" size="small" icon={<X className="w-4 h-4" />} onClick={() => setShowAddComp(false)} />
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <input
                    required
                    placeholder="名称 *"
                    value={compDraft.name || ""}
                    onChange={(e) => setCompDraft({ ...compDraft, name: e.target.value })}
                    style={nativeSelectStyle}
                    className="col-span-2 px-2.5 py-1.5 rounded border outline-none"
                  />
                  <select
                    value={compDraft.category}
                    onChange={(e) => setCompDraft({ ...compDraft, category: e.target.value as ComponentCategory })}
                    style={nativeSelectStyle}
                    className="px-2.5 py-1.5 rounded border outline-none"
                  >
                    {(Object.keys(CATEGORY_LABELS) as ComponentCategory[]).map((k) => (
                      <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>
                    ))}
                  </select>
                  <input
                    required
                    placeholder="参数值 *"
                    value={compDraft.value || ""}
                    onChange={(e) => setCompDraft({ ...compDraft, value: e.target.value })}
                    style={nativeSelectStyle}
                    className="px-2.5 py-1.5 rounded border outline-none"
                  />
                  <input
                    placeholder="封装"
                    value={compDraft.package || ""}
                    onChange={(e) => setCompDraft({ ...compDraft, package: e.target.value })}
                    style={nativeSelectStyle}
                    className="px-2.5 py-1.5 rounded border outline-none"
                  />
                  <input
                    placeholder="耐压"
                    value={compDraft.voltageRating || ""}
                    onChange={(e) => setCompDraft({ ...compDraft, voltageRating: e.target.value })}
                    style={nativeSelectStyle}
                    className="px-2.5 py-1.5 rounded border outline-none"
                  />
                  <input
                    type="number"
                    placeholder="数量"
                    value={compDraft.quantity ?? 10}
                    onChange={(e) => setCompDraft({ ...compDraft, quantity: Number(e.target.value) })}
                    style={nativeSelectStyle}
                    className="px-2.5 py-1.5 rounded border outline-none"
                  />
                  <input
                    placeholder="格位"
                    value={compDraft.binLocation || ""}
                    onChange={(e) => setCompDraft({ ...compDraft, binLocation: e.target.value })}
                    style={nativeSelectStyle}
                    className="px-2.5 py-1.5 rounded border outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button size="small" onClick={() => setShowAddComp(false)}>取消</Button>
                  <Button size="small" appearance="primary" type="submit">保存</Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* MODAL: ADD GEAR */}
        {showAddGear && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <Card className="w-full max-w-md">
              <form onSubmit={handleAddGear} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">添加装备</span>
                  <Button appearance="subtle" size="small" icon={<X className="w-4 h-4" />} onClick={() => setShowAddGear(false)} />
                </div>
                <div className="space-y-2.5 text-xs">
                  <input
                    required
                    placeholder="装备名称 *"
                    value={gearDraft.name || ""}
                    onChange={(e) => setGearDraft({ ...gearDraft, name: e.target.value })}
                    style={nativeSelectStyle}
                    className="w-full px-2.5 py-1.5 rounded border outline-none"
                  />
                  <input
                    placeholder="型号规格"
                    value={gearDraft.model || ""}
                    onChange={(e) => setGearDraft({ ...gearDraft, model: e.target.value })}
                    style={nativeSelectStyle}
                    className="w-full px-2.5 py-1.5 rounded border outline-none"
                  />
                  <select
                    value={gearDraft.model3d}
                    onChange={(e) => setGearDraft({ ...gearDraft, model3d: e.target.value as GearModelType })}
                    style={nativeSelectStyle}
                    className="w-full px-2.5 py-1.5 rounded border outline-none"
                  >
                    <option value="hotplate">3D 模型：加热台</option>
                    <option value="iron">3D 模型：电烙铁</option>
                    <option value="multimeter">3D 模型：万用表</option>
                    <option value="logic">3D 模型：逻辑分析仪</option>
                    <option value="hotair">3D 模型：热风枪</option>
                    <option value="brasswool">3D 模型：铜丝球</option>
                    <option value="wick">3D 模型：吸锡带</option>
                    <option value="mat">3D 模型：硅胶垫</option>
                    <option value="paste">3D 模型：锡膏</option>
                    <option value="flux">3D 模型：助焊膏</option>
                    <option value="solder">3D 模型：焊锡丝</option>
                    <option value="tweezers">3D 模型：镊子</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button size="small" onClick={() => setShowAddGear(false)}>取消</Button>
                  <Button size="small" appearance="primary" type="submit">保存</Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* MODAL: TAOBAO IMPORT */}
        {showImport && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <Card className="w-full max-w-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">淘宝订单粘贴导入</span>
                <Button appearance="subtle" size="small" icon={<X className="w-4 h-4" />} onClick={() => setShowImport(false)} />
              </div>
              <textarea
                rows={6}
                value={rawTaobao}
                onChange={(e) => setRawTaobao(e.target.value)}
                placeholder="粘贴淘宝订单文本..."
                style={nativeSelectStyle}
                className="w-full rounded border p-2.5 text-xs font-mono outline-none"
              />
              <div className="flex justify-end gap-2">
                <Button
                  size="small"
                  appearance="primary"
                  onClick={() => setParsedList(parseTaobaoText(rawTaobao))}
                >
                  解析 ({parsedList.length})
                </Button>
                {parsedList.length > 0 && (
                  <Button
                    size="small"
                    appearance="primary"
                    onClick={() => {
                      setStore((prev) => ({ ...prev, components: [...parsedList, ...prev.components] }));
                      setParsedList([]);
                      setRawTaobao("");
                      setShowImport(false);
                    }}
                  >
                    确认入库
                  </Button>
                )}
              </div>
              {parsedList.length > 0 && (
                <div
                  className="max-h-44 overflow-y-auto rounded text-xs"
                  style={{ border: `1px solid ${tokens.colorNeutralStroke2}` }}
                >
                  {parsedList.map((it) => (
                    <div
                      key={it.id}
                      className="px-3 py-1.5 flex justify-between"
                      style={{ borderBottom: `1px solid ${tokens.colorNeutralStroke2}` }}
                    >
                      <span>[{it.package}] {it.name}</span>
                      <span className="font-mono">{it.quantity}{it.unit}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </FluentProvider>
  );
}
