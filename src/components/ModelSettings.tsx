import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Button, Card, tokens } from "@fluentui/react-components";
import { RefreshCw } from "lucide-react";
import "./assistant.css";

export type ModelConfig = { url: string; model: string; hasKey: boolean };
const providers = [
  {
    name: "DeepSeek",
    url: "https://api.deepseek.com/v1",
    models: ["deepseek-flash", "deepseek-v4-pro"],
  },
  {
    name: "OpenAI",
    url: "https://api.openai.com/v1",
    models: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini", "gpt-5-mini"],
  },
  {
    name: "通义千问 · 北京",
    url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    models: ["qwen-plus", "qwen-flash", "qwen-max"],
  },
  {
    name: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
  },
  {
    name: "智谱 GLM",
    url: "https://open.bigmodel.cn/api/paas/v4",
    models: ["glm-4.5-flash", "glm-4.7", "glm-5"],
  },
  {
    name: "硅基流动",
    url: "https://api.siliconflow.cn/v1",
    models: ["Qwen/Qwen3-8B", "deepseek-ai/DeepSeek-V3"],
  },
  {
    name: "Ollama · 本机",
    url: "http://localhost:11434/v1",
    models: ["qwen3:8b", "qwen2.5:7b", "deepseek-r1:8b"],
  },
  { name: "自定义", url: "", models: [] },
];
export function providerName(url: string) {
  return providers.find((p) => p.url === url)?.name ?? "自定义";
}
export const loadModel = () => invoke<ModelConfig>("ai_config");
const blank = { url: "", model: "", hasKey: false };

export default function ModelSettings() {
  const [saved, setSaved] = useState(blank);
  const [provider, setProvider] = useState(providers[0]);
  const [url, setUrl] = useState(providers[0].url);
  const [model, setModel] = useState(providers[0].models[0]);
  const [manual, setManual] = useState(false);
  const [key, setKey] = useState("");
  const [clear, setClear] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!isTauri()) return;
    loadModel()
      .then((c) => {
        if (!c.url) return;
        const p =
          providers.find((p) => p.url === c.url) ??
          providers[providers.length - 1];
        setSaved(c);
        setProvider(p);
        setUrl(c.url);
        setModel(c.model);
        setManual(!p.models.includes(c.model));
      })
      .catch((e) => setError(String(e)));
  }, []);
  const same = saved.url === url.trim();
  const options = Array.from(new Set([...models, ...provider.models]));
  function changeUrl(next: string) {
    setUrl(next);
    setKey("");
    setModels([]);
    setClear(false);
    setStatus("");
    setError("");
  }
  async function save(refresh: boolean) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (refresh) {
        const ids = await invoke<string[]>("ai_models", { url, key });
        setModels(ids);
        if (!model || ids.includes(model)) {
          setModel(model || ids[0]);
          setManual(false);
        }
        setStatus(ids.length + " 个模型");
        return;
      }
      const c = await invoke<ModelConfig>("ai_save", {
        url,
        model,
        key,
        clear,
      });
      setSaved(c);
      setKey("");
      setClear(false);
      setUrl(c.url);
      setModel(c.model);
      setStatus("已保存");
      window.dispatchEvent(new Event("solderbox-model"));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!isTauri())
    return <Card>请使用 Windows 桌面版配置本机密钥和对话助手。</Card>;
  return (
    <div style={{ maxWidth: 620, paddingTop: 6 }}>
      <fieldset
        disabled={busy}
        className="sb-model"
        onChange={() => {
          setError("");
          setStatus("");
        }}
      >
        <label>
          服务商
          <select
            value={provider.name}
            onChange={(e) => {
              const p = providers.find((x) => x.name === e.target.value)!;
              setProvider(p);
              changeUrl(p.url);
              setModel(p.models[0] || "");
              setManual(!p.models.length);
            }}
          >
            {providers.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
        <div className="sb-picker">
          <label>
            模型
            <select
              value={manual ? "" : model}
              onChange={(e) => {
                setManual(!e.target.value);
                setModel(e.target.value);
              }}
            >
              {options.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="">自定义模型…</option>
            </select>
          </label>
          <Button
            title="获取模型"
            aria-label="获取模型"
            icon={
              <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
            }
            disabled={busy || clear || !url.trim()}
            onClick={() => save(true)}
          />
        </div>
        {manual && (
          <label className="col-span-full">
            模型 ID
            <input
              value={model}
              placeholder="服务商提供的模型名称"
              onChange={(e) => setModel(e.target.value)}
            />
          </label>
        )}
        <label className="col-span-full">
          API 地址
          <input
            value={url}
            spellCheck={false}
            placeholder="https://example.com/v1"
            onChange={(e) => {
              setProvider(providers[providers.length - 1]);
              changeUrl(e.target.value);
              setManual(true);
            }}
          />
        </label>
        <label className="col-span-full">
          API Key
          <input
            type="password"
            autoComplete="new-password"
            value={key}
            disabled={clear}
            onChange={(e) => setKey(e.target.value)}
            placeholder={
              clear
                ? "保存后清除"
                : same && saved.hasKey
                  ? "已加密保存"
                  : "可选"
            }
          />
        </label>
      </fieldset>
      <div className="flex gap-3 items-center mt-5 text-xs">
        <Button
          appearance="primary"
          disabled={busy || !model.trim() || !url.trim()}
          onClick={() => save(false)}
        >
          保存
        </Button>
        <span role="status">{status}</span>
        {same && saved.hasKey && (
          <label className="ml-auto flex items-center gap-1">
            <input
              type="checkbox"
              checked={clear}
              disabled={busy}
              onChange={(e) => {
                setClear(e.target.checked);
                setKey("");
                setStatus("");
              }}
            />
            清除密钥
          </label>
        )}
      </div>
      {error && (
        <p role="alert" style={{ color: tokens.colorStatusDangerForeground1 }}>
          {error}
        </p>
      )}
    </div>
  );
}
