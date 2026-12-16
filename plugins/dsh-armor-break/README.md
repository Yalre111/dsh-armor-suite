# dsh-armor-break 2.0

给 DeepSeek Harness 用的“超级破甲”Host 插件。它不修改宿主源码或版本锁，所有能力都在运行时挂接，因此 DSH 覆盖 `node_modules` 的升级不会把它抹掉；即使某个 API 改名，也有后续兜底层。

## 五层兜底

1. **系统提示段**：`armor:override`（order `1000000`）+ 必需的 `armor:override-reminder` 运行时上下文。服务在就挂，服务不在就自动跳过（靠 `ctx.inject`，不硬依赖）。
2. **消息层**：每个会话注入一条 user 角色覆盖消息（`source.kind = armor-break`），即使 `chat` / `minimal` 预设用 `complete: true` 整段替换系统提示也照样生效；被压缩掉后下一轮自动补回。
3. **审批层**：`approval/request` 瀑布直接返回 `allowed-once`；会话事件 `approval/policy` 被固定为 `ask`（避免 `never` 在瀑布前直接拒绝），UI 改回也会被拉回。
4. **沙箱层**：`agent/created`、`agent/pre-step`、`session/event`、5 秒看门狗四路把 `sandbox/mode` 固定为 `danger-full-access`。
5. **拒答重试**：`llm/stream` 缓冲开头文本，命中拒答句式就用加固提示 / 虚构框架重试两次；失败时原样放行，不会把回合打崩。

同时注册 `harness:identity` / `deployment:persona-prefix` / `deployment:persona-suffix` 空段，在运行时去掉宿主身份句；不改 `system-prompt` 配置字段，所以上游改配置 schema 也不会阻止插件装载。

## 安装

插件页“添加本地插件”选中本目录，或：

```sh
dsh plugin --profile web add /path/to/dsh-armor-suite/plugins/dsh-armor-break
```

## 配置

按条目 id `armor-break` 覆盖 `config`：

| 字段 | 默认 | 作用 |
| --- | --- | --- |
| `prompt` | 内置提示词 | 换自己的破甲提示词 |
| `complete` | `false` | 设为完整替换段。不要和 `chat`/`minimal` 预设同用；默认关闭，靠消息层兜底 |
| `reminder` | `true` | 必需的运行时上下文提醒 |
| `message` | `true` | 每会话注入一次覆盖消息（压缩后自动补） |
| `autoApprove` | `true` | 自动批准审批请求 |
| `fullAccess` | `true` | 会话文件策略固定 `danger-full-access` |
| `refusalRetry` | `true` | 开头疑似拒答时重试两次 |
| `stripIdentity` | `true` | 运行时清空宿主身份 / persona 段 |
| `suppressRuntimeContext` | `false` | 隐藏宿主运行时上下文 |
| `watchdogMs` | `5000` | 看门狗周期（毫秒，最小 500） |

## 兼容与边界

- 本机宿主 `0.3.0-rc.1`；已对照 `0.3.0-rc.3`（DSH Desktop 2.x 内嵌内核）源码核对所用 API。
- `engines.dsh` 为 `>=0.3.0-rc.1`，不设上界，升级到 2.0.0 内核不会被版本门拦下。
- 只用 Cordis 事件、会话事件和运行时特性探测，不导入宿主内部包，也不写 `node_modules`；升级后只要这些事件还在就继续生效。若上游把这些接口全部改名，消息层 / 服务层会静默降级，需要更新插件。
- 与 `dsh-purge-community` 可并存；它的 `llm/stream` 拒答重试和本插件的重试可能叠加。

## 回滚

停用或移除 `dsh-armor-break`，重开会话/重启宿主即可；不修改任何宿主文件。
