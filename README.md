# 🚀 AI对话导出工具 (AI Chat Exporter)

**适用于新版 ChatGPT 网页** · Chrome 扩展 v5.8

本仓库基于 [Marverlises 的原扩展](https://github.com/Marverlises/ChatGPT-To-Markdown-google-plugin)。本 fork 的 v5.8 由 [jassica0715](https://github.com/jassica0715) 与 Codex 协作改进，并在新版 ChatGPT 网页上验证了问答识别。

## v5.8 的改进

- **恢复问答配对**。新版 ChatGPT 网页中即使缺少旧版的消息标记，也可通过读取当前对话数据，在导出预览中分别显示问题和回答。
- **直接读取当前对话的历史**。读取成功后，较早的消息无需逐页向上滚动加载。同一页面内再次打开导出窗口时可复用结果，也可以手动重新读取。
- **按组勾选导出**。预览问题和回答，按需勾选，再将所选内容下载为 Markdown。
- **读取失败时可重试**。扩展会提示读取失败，并提供页面识别结果。页面识别可能只包含已加载的消息。部分附件以文字占位。

<div align="center">
  <h3>轻松将AI对话导出为标准Markdown格式</h3>
  <p>支持 ChatGPT, Grok 和 Gemini 平台</p>
  
  ![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)
  ![Version](https://img.shields.io/badge/Version-5.8-green.svg)
  ![Platform](https://img.shields.io/badge/Platform-Chrome-orange.svg)
</div>

## ✨ 功能特点

- 🔄 **多平台支持**：同时支持 **ChatGPT**, **Grok** 和 **Gemini** 三大AI平台
- 📝 **Markdown 内容**：支持导出文本、代码块、数学公式、链接和其他常见格式
- 🎨 **标准Markdown格式**：输出符合标准的Markdown格式，确保最佳兼容性
- 💾 **双重导出选项**：支持直接下载.md文件或复制到剪贴板
- ☑️ **按问答选择**：导出前可逐组选择要保存的问答
- 🕘 **按需加载历史**：先显示当前已加载的问答；可手动加载较早消息，加载结果在当前页面复用
- **ChatGPT 对话读取**：导出时优先从当前登录的 ChatGPT 读取当前对话的问答，无需向上滚动。读取失败时会提示，并可重试或使用页面识别结果。此方式依赖网站内部接口，可能随网站更新而变化。
- **隐私**：登录令牌仅在读取时保留在内存中，仅用于请求 chatgpt.com，不保存或发送给第三方。
- 🖼️ **Typora完美兼容**：特别优化以确保在Typora等Markdown编辑器中正确显示
- 🔘 **界面控制**：可以通过弹窗开关控制页面上导出按钮的显示

## 🛠️ 安装步骤

### 步骤 1: 下载代码库

在 GitHub 点击 **Code → Download ZIP** 并解压，或克隆本仓库。下方步骤选择包含 `manifest.json` 的文件夹。

### 步骤 2: 加载插件

![image-20240208173306163-1707387378543-1](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/5a371f83-1a2a-422e-99c0-7317074f434f)

1. 打开Chrome浏览器，进入扩展程序页面（chrome://extensions/）
2. 开启右上角的"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择下载的仓库文件夹，点击确认

### 步骤 3: 使用插件

![image-20240208173337825](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/3e75a5bb-4a3d-459c-bfff-7a695a88a431)

当您打开支持的AI平台网站时（ChatGPT, Grok或Gemini），您将在页面上看到绿色的"Export Chat"按钮。

使用方法:
1. 浏览您想要导出的对话
2. 点击绿色的"Export Chat"按钮，选择问答后点击“导出所选”
3. 或者点击插件图标，选择"Copy to Clipboard"将内容复制到剪贴板

## 📋 导出效果

导出的.md文件可以完美在Typora等Markdown编辑器中打开:

![image-20240208173402018](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/f7a8d7fa-2edd-4118-92d8-72e920cdbfbf)

![image-20240208173511856](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/d1b4a046-76e9-4330-803e-6188d1cf91df)

## 🌐 支持的平台

| 平台 | 状态 | 支持的功能 |
|------|------|------------|
| ChatGPT | ✅ 适配新版网页 | 按组导出问答，支持代码块、数学公式、链接、列表和表格 |
| Grok | ✅ 完全支持 | 代码块、数学公式、链接、格式化文本等 |
| Gemini | ✅ 支持 | 代码块、链接、列表、表格等 |

## 📜 许可证

本项目采用 Apache 2.0 许可证。详见 [LICENSE](LICENSE)。

---

# 🚀 AI Chat Exporter

**Compatible with the updated ChatGPT website** · Chrome extension v5.8

This fork of the [original extension](https://github.com/Marverlises/ChatGPT-To-Markdown-google-plugin) reads the open ChatGPT conversation, displays questions and answers separately, and exports selected pairs to Markdown. When direct reading succeeds, older messages are available without manual scrolling. If it fails, you can retry or export messages recognized on the page.

<div align="center">
  <h3>Easily Export AI Conversations to Standard Markdown Format</h3>
  <p>Support for ChatGPT, Grok, and Gemini platforms</p>
  
  ![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)
  ![Version](https://img.shields.io/badge/Version-5.8-green.svg)
  ![Platform](https://img.shields.io/badge/Platform-Chrome-orange.svg)
</div>

## ✨ Features

- 🔄 **Multi-platform Support**: Works with **ChatGPT**, **Grok**, and **Gemini**
- 📝 **Markdown Content**: Exports text, code blocks, math, links, and common formatting
- 🎨 **Standard Markdown Format**: Outputs compliant Markdown format for optimal compatibility
- 💾 **Dual Export Options**: Download .md files directly or copy to clipboard
- ☑️ **Q&A Selection**: Choose which conversation pairs to export
- 🕘 **Optional History Loading**: Start with currently loaded Q&A; older messages can be loaded on demand and reused in the current page
- 🖼️ **Typora Compatibility**: Specially optimized for correct display in Typora and other Markdown editors
- 🔘 **Interface Control**: Toggle the export button visibility through popup settings

## 🛠️ Installation

### Step 1: Download Repository

Clone or download this repository to your local computer.

### Step 2: Load Extension

![image-20240208173306163-1707387378543-1](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/5a371f83-1a2a-422e-99c0-7317074f434f)

1. Open Chrome browser and go to the extensions page (chrome://extensions/)
2. Enable "Developer mode" in the top right corner
3. Click "Load unpacked"
4. Select the downloaded repository folder and confirm

### Step 3: Use Extension

![image-20240208173337825](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/3e75a5bb-4a3d-459c-bfff-7a695a88a431)

When you open a supported AI platform (ChatGPT, Grok, or Gemini), you'll see the green "Export Chat" button on the page.

Usage:
1. Browse the conversation you want to export
2. Click **Export Chat**, select the Q&A pairs to keep, and click **导出所选 (Export selected)**
3. Or click the extension icon and choose "Copy to Clipboard" to copy the content

## 📋 Export Results

The exported .md files can be perfectly opened in Markdown editors like Typora:

![image-20240208173402018](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/f7a8d7fa-2edd-4118-92d8-72e920cdbfbf)

![image-20240208173511856](https://github.com/thisisbaiy/ChatGPT-To-Markdown-google-plugin/assets/96861449/d1b4a046-76e9-4330-803e-6188d1cf91df)

## 🌐 Supported Platforms

| Platform | Status | Supported Features |
|----------|--------|-------------------|
| ChatGPT | ✅ Updated website | Q&A selection, code blocks, math, links, lists, and tables |
| Grok | ✅ Full Support | Code blocks, math formulas, links, formatted text, etc. |
| Gemini | ✅ Supported | Code blocks, links, lists, tables, etc. |

## 📜 License

This project is licensed under Apache 2.0. See [LICENSE](LICENSE) for details.
