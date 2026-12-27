import { useEffect, useRef, useState, type RefObject } from "react";
import { Badge, Button, Card, Tab, TabList, tokens } from "@fluentui/react-components";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Check, Copy, MessageSquareText, RefreshCw, SquareTerminal } from "lucide-react";
import { buildAiPrompt, cliExamples, type PromptMode } from "../utils/aiPrompt";

type CliInfo = { path: string; available: boolean };

function CopyButton({ target, primary = false }: {
  target: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  primary?: boolean;
}) {
  const [result, setResult] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    if (result === "idle") return;
    const timer = setTimeout(() => setResult("idle"), result === "manual" ? 6000 : 2200);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    const field = target.current;
    if (!field) return;
    try {
      await navigator.clipboard.writeText(field.value);
      setResult("copied");
    } catch {
      field.focus();
      field.select();
      setResult("manual");
    }
  }

  return (
    <Button
      appearance={primary ? "primary" : "secondary"}
      size={primary ? "medium" : "small"}
      icon={result === "copied" ? <Check size={16} /> : <Copy size={15} />}
      onClick={copy}
    >
      <span aria-live="polite">
        {result === "copied" ? "已复制" : result === "manual" ? "请手动复制选中文本" : primary ? "复制提示词" : "复制命令"}
      </span>
    </Button>
  );
}

const fieldStyle = {
  backgroundColor: tokens.colorNeutralBackground2,
  color: tokens.colorNeutralForeground1,
  border: `1px solid ${tokens.colorNeutralStroke2}`,
  outlineColor: tokens.colorBrandStroke1,
};

function PromptPanel({ path }: { path: string }) {
  const [mode, setMode] = useState<PromptMode>("write");
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const commandRef = useRef<HTMLInputElement>(null);
  const { query, shell } = cliExamples(path);

  return (
    <>
      <Card style={{ padding: 18, gap: 12 }}>
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold">
            <MessageSquareText size={18} color={tokens.colorBrandForeground1} />
            AI 提示词
          </h2>
          <CopyButton key={mode} target={promptRef} primary />
        </div>
        <p className="text-[13px] leading-5" style={{ color: tokens.colorNeutralForeground2 }}>
          将提示词粘贴给能在这台电脑上运行命令的 AI，再告诉它要查询或修改哪些库存。
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabList
            aria-label="提示词版本"
            size="small"
            selectedValue={mode}
            onTabSelect={(_, data) => setMode(data.value === "read" ? "read" : "write")}
          >
            <Tab value="write">查询与写入</Tab>
            <Tab value="read">仅查询</Tab>
          </TabList>
          <span className="text-xs" style={{ color: tokens.colorNeutralForeground3 }}>
            切换提示词不会更改 CLI 权限
          </span>
        </div>
        <textarea
          key={mode}
          aria-label="AI 提示词预览"
          readOnly
          spellCheck={false}
          ref={promptRef}
          value={buildAiPrompt(path, mode)}
          rows={mode === "write" ? 12 : 6}
          className="w-full min-h-28 rounded-md resize-y px-3.5 py-3 text-[13px] leading-[1.7] select-text"
          style={fieldStyle}
        />
      </Card>

      <Card style={{ padding: 18, gap: 12 }}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <SquareTerminal size={18} color={tokens.colorBrandForeground1} />
            本机命令行
          </h2>
          <Badge color="success" appearance="tint" size="small">已找到 CLI</Badge>
        </div>
        <label htmlFor="cli-example" className="text-[13px]" style={{ color: tokens.colorNeutralForeground2 }}>
          在{shell === "PowerShell" ? " PowerShell " : shell}中试查 0603 元件
        </label>
        <div className="flex flex-wrap gap-2 items-center">
          <input
            id="cli-example"
            readOnly
            spellCheck={false}
            ref={commandRef}
            value={query}
            className="flex-1 min-w-40 font-mono rounded-md px-3 py-2 text-xs select-text"
            style={fieldStyle}
          />
          <CopyButton target={commandRef} />
        </div>
      </Card>
    </>
  );
}

export default function AiSettings() {
  const desktop = isTauri();
  const [cli, setCli] = useState<CliInfo | "checking" | "error">("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    invoke<CliInfo>("cli_info")
      .then((info) => {
        if (active) setCli(info?.path && !/[\r\n]/.test(info.path) ? info : "error");
      })
      .catch(() => { if (active) setCli("error"); });
    return () => { active = false; };
  }, [desktop, attempt]);

  return (
    <>
      {desktop && typeof cli === "object" && cli.available ? (
        <PromptPanel path={cli.path} />
      ) : (
        <Card style={{ padding: 18, gap: 12 }}>
          <h2 className="flex items-center gap-2 font-semibold">
            <MessageSquareText size={18} color={tokens.colorBrandForeground1} />
            AI 提示词
          </h2>
          <div className="text-[13px] leading-6" role="status" style={{ color: tokens.colorNeutralForeground2 }}>
            {!desktop ? (
              <p>网页和 PWA 的库存保存在浏览器内，与本机 CLI 数据分开。请在桌面版的设置中复制提示词，连接能运行本机命令的 AI。</p>
            ) : cli === "checking" ? (
              <p>正在检测本机 CLI…</p>
            ) : cli === "error" ? (
              <p>无法获取 CLI 路径，请重新检测或检查桌面版是否完整。</p>
            ) : (
              <>
                <p>未找到命令行程序。请将同版本的 CLI 放到以下位置，再重新检测。</p>
                <code className="text-xs break-all select-text">{cli.path}</code>
              </>
            )}
          </div>
          {desktop && cli !== "checking" && (
            <Button
              style={{ alignSelf: "flex-start" }}
              icon={<RefreshCw size={14} />}
              onClick={() => { setCli("checking"); setAttempt((n) => n + 1); }}
            >
              重新检测
            </Button>
          )}
        </Card>
      )}
    </>
  );
}
