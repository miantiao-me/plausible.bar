[English](README.md) | 简体中文

# Plausible 看板（Metrix.Bar）

在 [Metrix.Bar](https://metrix.bar/) 菜单栏、刘海屏与桌面小组件中随时查看 [Plausible Cloud](https://plausible.io) 或自托管 Plausible 实例的网站实时流量、核心指标与热门页面。

|                                                                                                                           看板                                                                                                                            |                                                                                                                          大号小组件                                                                                                                           |                         刘海                          |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-zh-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-zh-light.webp" /><img alt="Plausible 看板" src="docs/overview-zh-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-zh-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-zh-light.webp" /><img alt="Plausible 大号桌面小组件" src="docs/widget-zh-light.webp" /></picture> | <img alt="Plausible 刘海" src="docs/notch-zh.webp" /> |

## 可以帮你做什么

- **菜单栏与刘海屏常驻实时访客**：随时查看过去 5 分钟的在线访客数（菜单栏可选显示 24 小时迷你趋势图），在 macOS/Windows 展开刘海屏即可浏览核心指标与访客趋势图（Linux 自动隐藏刘海屏）。
- **无需切标签即可分析网站流量，支持宽窗口双栏**：支持在 `24H`、`7D`、`30D`、`90D` 之间快速切换（`Cmd/Ctrl+1`–`4`），对比访客、访问、浏览量、每次访问浏览量、跳出率与访问时长的环比变化，并浏览热门页面、来源和国家/地区；在独立窗口或全屏模式下自动切换为双栏布局。
- **流量激增静默提醒与刘海提示**：点击工具栏设置图标打开看板设置，开启实时访客提醒与可选刘海流量激增提醒（支持可选自动展开），在线访客超过阈值时发送一次静默通知与刘海活动提示；点击可直接打开看板总览。
- **桌面小组件**：在 macOS、Windows 与 Linux 上添加小、中、大尺寸系统小组件，复用面板的统计周期、实时在线数、趋势图和热门页面排行。

## 安装与连接

1. 需要 **Metrix.Bar 0.4.7+**。下载 [plausible.bar](dist/plausible.bar?raw=1) 并导入 [Metrix.Bar](https://metrix.bar/)。
2. 打开 Metrix.Bar 中的看板设置并填写：
   - **API 基础 URL**：Plausible Cloud 填写 `https://plausible.io`，自托管 / CE 实例填写你的源地址（例如 `https://stats.example.com`）。
   - **站点 ID**：在 Plausible 中注册的域名（例如 `example.com`）。
   - **API 密钥**：在 [plausible.io/settings](https://plausible.io/settings) → API keys 中创建的 Stats API 密钥（安全保存在系统钥匙串中）。

## 设置项

| 设置项           | 默认值                 | 说明                                              |
| ---------------- | ---------------------- | ------------------------------------------------- |
| **API 基础 URL** | `https://plausible.io` | Plausible Cloud 或自托管实例的源地址              |
| **站点 ID**      | _必填_                 | 在 Plausible 中注册的网站域名（如 `example.com`） |
| **API 密钥**     | _必填_                 | Stats API 密钥，安全保存在系统钥匙串              |

## 隐私与权限

- **密钥仅存本地**：Stats API 密钥保存在系统钥匙串中，仅发送给已配置的 API 基础 URL，并在展示服务端错误时自动脱敏。
- **网络范围**：仅连接你配置的 **API 基础 URL**，并从 `https://esm.sh` 加载固定版本的运行时依赖。
- **通知**：仅在你手动开启后，于实时访客超过设定阈值时发送静默系统通知。
- **偏好与外部链接**：在本地记住你选择的时间范围与通知阈值，并在点击时使用默认浏览器打开 Plausible 网页端。

## 许可证

[Apache-2.0](LICENSE)。
