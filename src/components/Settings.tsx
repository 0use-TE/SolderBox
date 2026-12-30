import { useRef, useState, type ChangeEvent } from "react";
import { Button, Card, ProgressBar, Tab, TabList, tokens } from "@fluentui/react-components";
import { isTauri } from "@tauri-apps/api/core";
import { Check, Database, Download, Palette, RefreshCw, Upload } from "lucide-react";
import type { SolderBoxStore, ThemeMode } from "../types";
import { migrateStore } from "../utils/storage";
import type { UpdateState } from "../utils/updater";
import AiSettings from "./AiSettings";
import ModelSettings from "./ModelSettings";

interface SettingsProps {
  modelsFirst: boolean;
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  dataPath: string;
  onExport: () => void;
  onImport: (data: SolderBoxStore) => void;
  appVersion: string;
  updateState: UpdateState;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
}

const modes = [
  { mode: "auto", label: "跟随系统" },
  { mode: "light", label: "浅色" },
  { mode: "dark", label: "深色" },
] as const;

const cardStyle = { padding: 20, gap: 16 };
const secondary = { color: tokens.colorNeutralForeground2 };

function ThemePreview({ mode }: { mode: ThemeMode }) {
  return (
    <span aria-hidden="true" className="relative block w-16 h-10 shrink-0 rounded overflow-hidden">
      {[false, true].map((dark) => (
        <span
          key={String(dark)}
          className="absolute inset-0 flex"
          style={{
            display: mode === (dark ? "light" : "dark") ? "none" : "flex",
            backgroundColor: dark ? "#16191e" : "#e7ebf1",
            clipPath: mode === "auto" && dark ? "polygon(62% 0, 100% 0, 100% 100%, 38% 100%)" : undefined,
          }}
        >
          <span className="w-4 h-full px-1 pt-2" style={{ backgroundColor: dark ? "#30343c" : "#cad2de" }}>
            <span className="block h-1 rounded-sm" style={{ backgroundColor: dark ? "#69b5ff" : "#1476bf" }} />
          </span>
          <span className="grow m-1.5 space-y-1">
            <span className="block w-5 h-1 rounded-sm" style={{ backgroundColor: dark ? "#9ba8b8" : "#79889c" }} />
            <span className="block h-5 rounded-sm" style={{ backgroundColor: dark ? "#343a44" : "#fff" }} />
          </span>
        </span>
      ))}
      <span className="absolute inset-0 rounded border" style={{ borderColor: tokens.colorNeutralStroke2 }} />
    </span>
  );
}

function Appearance({ theme, onThemeChange }: Pick<SettingsProps, "theme" | "onThemeChange">) {
  return (
    <Card style={cardStyle}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Palette size={18} color={tokens.colorBrandForeground1} />外观
      </h2>
      <div role="group" aria-label="主题" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {modes.map(({ mode, label }) => {
          const selected = theme === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={selected}
              onClick={() => { if (!selected) onThemeChange(mode); }}
              className="flex items-center gap-3 p-3 rounded-md border cursor-pointer text-[13px] font-medium hover:brightness-95"
              style={{
                backgroundColor: selected ? tokens.colorBrandBackground2 : tokens.colorNeutralBackground2,
                borderColor: selected ? tokens.colorBrandStroke1 : tokens.colorNeutralStroke2,
                color: selected ? tokens.colorBrandForeground2 : tokens.colorNeutralForeground1,
              }}
            >
              <ThemePreview mode={mode} />
              <span>{label}</span>
              {selected && (
                <span className="ml-auto flex items-center justify-center size-4 rounded-full"
                  style={{ backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand }}>
                  <Check size={11} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function Backups({ dataPath, onExport, onImport }: Pick<SettingsProps, "dataPath" | "onExport" | "onImport">) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState("");

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setImportError("");
    try {
      const backup = migrateStore(JSON.parse(await file.text()));
      onImport(backup);
    } catch {
      setImportError("无法读取这份备份。请选择 SolderBox 导出的 JSON 文件，当前数据已保留。");
    }
  }

  return (
    <Card style={cardStyle}>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="space-y-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <Database size={18} color={tokens.colorBrandForeground1} />数据与备份
          </h2>
          <p className="text-[13px] leading-5" style={secondary}>
            导入会替换当前元件、装备和主题。建议先导出一份备份。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Download size={16} />} onClick={onExport}>导出备份</Button>
          <Button icon={<Upload size={16} />} onClick={() => fileInput.current?.click()}>导入备份</Button>
          <input hidden ref={fileInput} type="file" accept=".json,application/json" onChange={importBackup} />
        </div>
      </div>
      {importError && <p role="alert" className="text-xs" style={{ color: tokens.colorStatusDangerForeground1 }}>{importError}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 rounded-md text-xs"
        style={{ backgroundColor: tokens.colorNeutralBackground2, ...secondary }}>
        <span>{isTauri() ? "库存文件" : "存储位置"}</span>
        {isTauri() ? <code className="break-all select-all">{dataPath}</code> : <span>当前浏览器的本地存储</span>}
      </div>
    </Card>
  );
}

function About({ appVersion, updateState, onCheckUpdate, onInstallUpdate }:
  Pick<SettingsProps, "appVersion" | "updateState" | "onCheckUpdate" | "onInstallUpdate">) {
  const { status, progress = 0, version, message } = updateState;
  const desktop = isTauri();
  const statusText = {
    idle: "启动时自动检查更新",
    checking: "正在检查更新…",
    available: "有新版本可用",
    latest: "已是最新版本",
    downloading: progress === 100 ? "正在安装更新…" : `正在下载更新 ${progress}%`,
    error: "更新检查或安装失败，请稍后重试。",
  }[status];
  return (
    <Card style={cardStyle}>
      <div className="flex flex-wrap items-center gap-4">
        <img className="size-10" alt="" src="./icons/icon-128.png" />
        <div className="flex-1 min-w-40 space-y-1">
          <h2 className="flex flex-wrap items-baseline gap-2 font-semibold">
            SolderBox
            <span className="text-xs font-normal" style={secondary}>v{appVersion}</span>
          </h2>
          <p role="status" title={message} className="text-[13px]"
            style={{ color: status === "error" ? tokens.colorStatusDangerForeground1 : tokens.colorNeutralForeground2 }}>
            {desktop ? statusText : "网页版使用浏览器更新"}
          </p>
        </div>
        {desktop && (status === "available" ? (
          <Button appearance="primary" icon={<Download size={16} />} onClick={onInstallUpdate}>
            更新到 v{version}
          </Button>
        ) : status === "downloading" ? (
          <ProgressBar aria-label="更新下载进度" value={progress / 100} style={{ width: 160 }} />
        ) : (
          <Button disabled={status === "checking"} onClick={onCheckUpdate}
            icon={<RefreshCw size={16} className={status === "checking" ? "animate-spin" : undefined} />}>
            检查更新
          </Button>
        ))}
      </div>
    </Card>
  );
}

export default function Settings(props: SettingsProps) {
  const [section, setSection] = useState(props.modelsFirst ? "models" : "general");
  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <h1 className="text-lg font-semibold">设置</h1>
      <TabList
        aria-label="设置分类"
        selectedValue={section}
        style={{ borderBottom: `1px solid ${tokens.colorNeutralStroke2}` }}
        onTabSelect={(_, data) => setSection(String(data.value))}
      >
        <Tab id="settings-general" value="general" aria-controls="settings-content">常规</Tab>
        {isTauri() && <Tab id="settings-models" value="models" aria-controls="settings-content">模型配置</Tab>}
        <Tab id="settings-ai" value="ai" aria-controls="settings-content">AI 与 CLI</Tab>
      </TabList>
      <div id="settings-content" role="tabpanel" aria-labelledby={`settings-${section}`} className="space-y-4">
        {section === "general" ? (
          <>
            <Appearance theme={props.theme} onThemeChange={props.onThemeChange} />
            <Backups dataPath={props.dataPath} onExport={props.onExport} onImport={props.onImport} />
            <About appVersion={props.appVersion} updateState={props.updateState}
              onCheckUpdate={props.onCheckUpdate} onInstallUpdate={props.onInstallUpdate} />
          </>
        ) : section==="models" ? <ModelSettings/> : <AiSettings />}
      </div>
    </div>
  );
}
