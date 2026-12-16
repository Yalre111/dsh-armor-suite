# dsh-armor-suite

DeepSeek Harness（DSH）用的两个插件：

- `plugins/dsh-armor-break` — 主机侧破甲插件 **2.0.0**
- `plugins/local-armor-status` — dsh-go 手机 App 的原生状态条 / 状态面板 **0.1.0**

## 内容

### dsh-armor-break

运行时“超级破甲”Host 插件，不修改宿主源码：

1. 系统提示段 `armor:override` + 必需运行时提醒 `armor:override-reminder`
2. 消息层：每个会话注入一条 `armor-break` 覆盖消息，压缩后自动补回
3. 自动批准 `approval/request`，并把会话审批策略固定为 `ask`
4. 文件策略固定为 `danger-full-access`
5. 拒答检测与最多两次重试（`llm/stream`）
6. 运行时清空宿主身份 / persona 段

只用 Cordis 事件与公开服务，支持 `engines.dsh >=0.3.0-rc.1`；不写 `node_modules`，所以 DSH 更新覆盖运行时后插件仍在。

### local-armor-status

dsh-go 原生界面插件：

- 输入框上方状态条：显示“破甲已开 / 破甲未开”
- 状态面板：提示词覆盖、运行时提醒、消息层、自动批准、文件策略、拒答重试

它只负责显示，不影响破甲本身。

## 安装

在 clone 下来的目录里：

```sh
dsh plugin --profile web add ./plugins/dsh-armor-break
dsh plugin --profile web add ./plugins/local-armor-status
```

也可以用 `dist/` 里的 tgz：

```sh
dsh plugin --profile web add ./dist/dsh-armor-break-2.0.0.tgz
dsh plugin --profile web add ./dist/local-armor-status-0.1.0.tgz
```

手机 App 里也可从“插件 → 从本地导入”选择插件目录或包。

## 配置

`dsh-armor-break` 的 `config`（写在 profile 或插件补丁的 `armor-break` 条目）：

| 字段 | 默认 | 作用 |
| --- | --- | --- |
| `prompt` | 内置提示词 | 替换破甲指令 |
| `complete` | `false` | 设为完整替换段（不要与 `chat`/`minimal` 同用） |
| `reminder` | `true` | 必需运行时上下文提醒 |
| `message` | `true` | 每会话注入覆盖消息 |
| `autoApprove` | `true` | 自动批准审批 |
| `fullAccess` | `true` | 文件策略 `danger-full-access` |
| `refusalRetry` | `true` | 开头疑似拒答时重试 |
| `stripIdentity` | `true` | 清空宿主身份 / persona 段 |
| `suppressRuntimeContext` | `false` | 隐藏宿主运行时上下文 |
| `watchdogMs` | `5000` | 看门狗周期 |

## 停用 / 卸载

在插件页关闭或移除对应插件即可；或：

```sh
dsh plugin --profile web remove dsh-armor-break
dsh plugin --profile web remove local-armor-status
```

## 注意

- 两个插件只作用于你自己的 DSH profile，请在你知道用途、并对自己设备负责的前提下使用。
- 本仓库不包含 `armor-break-guard`（本地自恢复补丁）和已删除的“破甲模式”Agent 预设。
- 如果关闭破甲后状态条仍显示“破甲已开”，检查是否还有别的本地恢复机制在重新加载插件。

## License

MIT，见 `LICENSE`。
