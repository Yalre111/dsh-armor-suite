# local-armor-status

dsh-go 手机 App 的原生状态插件，配合 `dsh-armor-break` 使用。

## 效果

- 输入框上方状态条：`破甲已开` / `破甲未开`
- 状态面板：提示词覆盖、运行时提醒、消息层注入、自动批准、文件策略、拒答重试、注入模式

状态面板里的“重新检测”会立即刷新；数据每 10 秒也会刷新一次。

## 安装

```sh
dsh plugin --profile web add /path/to/local-armor-status
```

安装后如果状态条没有出现，重新打开 App 或重启本机引擎。

## 说明

- 它是纯显示插件：关掉不影响破甲本体。
- 状态以当前主机是否真的提供 `armorBreak` 服务 / 提示词段为准，旧会话残留不会让它误报“已开”。
- 需要 dsh-go 桥（/etc/dsh-app/runtime.json 存在即表示本机已提供）。
