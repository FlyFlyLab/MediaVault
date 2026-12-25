![MediaVault](MediaVault/icons/128.png)

# MediaVault · 全站素材下载助手

为设计师、内容创作者准备的浏览器扩展，帮助收集已打开网页中的可访问图片、GIF、SVG 和视频素材。

**全部功能免费 · Manifest V3 · 支持 Chrome / Edge 116+、QQ 浏览器**

### [⬇ 下载安装包](./MediaVault-Universal.zip?raw=true) · [访问官网](https://mediavault-fly.pages.dev)

## 功能一览

> 下方为 Pinterest 真实网页截图及 MediaVault 实际操作录屏画面（裁切以便阅读）。

### 网页悬浮下载

![Pinterest 页面上的实际图片、GIF、视频下载按钮](docs/images/pinterest-real.webp)

在已授权的普通网页中，可识别的素材上显示下载按钮，无需每次进入工作台。

### 多网页扫描与素材预览

![MediaVault 实际素材扫描工作台](docs/images/workbench-real.webp)

- 扫描当前标签页或全部已打开的授权标签页，按类型、网站和关键词筛选。
- 支持图片、GIF、SVG、可访问的 MP4 / WebM 视频及部分非加密 HLS 播放列表。
- 优先使用原网页缩略图、视频封面或已加载画面；普通直连视频可尝试提取首帧，预览失败可重试。
- 保留 Pinterest 专用识别模式。

### 批量下载与 ZIP 打包

![MediaVault 实际全选、分别下载及 ZIP 打包界面](docs/images/batch-real.webp)

支持单项下载、批量下载以及 ZIP 打包（打包总媒体数据上限 250 MB）。

## 安装方法

### 1. 下载并解压

[下载安装包](./MediaVault-Universal.zip?raw=true)（或在[官网](https://mediavault-fly.pages.dev)点击“免费下载插件”）。解压 ZIP 到固定目录，打开其中的 `MediaVault` 文件夹，确认内含 `manifest.json`。不要直接选择 ZIP 文件。

### 2. 打开扩展管理

在 Chrome 地址栏输入 `chrome://extensions/`；Edge 使用 `edge://extensions/`；QQ 浏览器请从浏览器菜单进入扩展管理（具体入口以当前版本界面为准）。

### 3. 开启开发者模式，加载插件

开启右上角“开发者模式”（Developer mode），再点击“加载已解压的扩展程序”（Load unpacked）。在文件选择窗口中选择包含 `manifest.json` 的 `MediaVault` 文件夹。

![Chrome 官方真实扩展管理页面，开发者模式与加载已解压扩展按钮](docs/images/chrome-load.webp)

*Chrome 官方教程截图（局部裁切），不同浏览器版本及语言的按钮位置可能略有差异。*

### 4. 固定扩展到工具栏

点击浏览器工具栏的扩展程序图标（拼图），找到 MediaVault 并点击固定图钉。

<img src="docs/images/chrome-pin.webp" width="440" alt="Chrome 官方真实固定扩展按钮截图">

*此图展示 Chrome 官方示例扩展的固定操作，实际请选择 MediaVault。*

### 5. 打开快捷面板

点击 MediaVault 图标，开启“网页下载按钮”或打开素材工作台。按需授予网站访问权限，并刷新目标网页。

<img src="docs/images/popup-real.webp" width="360" alt="MediaVault 真实快捷控制面板">

*MediaVault 实际录屏截帧。*

Chrome 两张安装图来源：[Chrome for Developers · Hello World extension](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)；进行了局部裁切或格式转换。其余为实际插件画面。

本扩展尚未发布至 Chrome Web Store 或 Edge Add-ons。支持 Chrome、Edge 和 QQ 浏览器；QQ 浏览器兼容性已由用户实际使用确认，其他 Chromium 浏览器尚未逐一验证。

## 快捷控制

- 新增工具栏快捷面板，固定插件后点击即可一键开启或关闭所有授权网页的悬浮下载按钮。
- 开关状态本地保存，关闭后新网页保持关闭，手动工作台依然可使用。
- 关闭状态显示 OFF 角标。

## 预览优化

- 优先尝试读取已加载的原网页缩略图与视频画面。
- 普通视频缺少封面时尝试加载首帧，不自动播放。
- 预览卡片显示来源、加载失败原因与重试按钮。
- 预览与下载地址分离。

## 隐私与使用范围

插件使用网站访问权限来识别已打开网页上的可访问媒体。下载和预览在浏览器端处理，不设用于收集用户浏览记录或素材的远程服务器。对于需要从媒体地址加载的数据，浏览器会向对应资源服务器发出请求。

仅保存你有权下载和使用的素材。插件不破解 DRM、加密、登录或访问限制，不支持浏览器内部页面；部分跨域图片、受保护媒体、特殊分片或懒加载资源可能无法预览或下载。扫描速度取决于网页数量、资源和网络情况。

## 项目状态与源码

已进行 JavaScript 语法检查、网页按钮开关模拟测试和预览回退逻辑模拟测试；真实网站、不同品牌浏览器及媒体格式尚未完整验证。欢迎通过 [Issues](https://github.com/FlyFlyLab/MediaVault/issues) 提供不含私人信息的报错和复现步骤。

[`MediaVault/`](./MediaVault/) 文件夹包含完整扩展代码，安装时直接加载该文件夹即可。

## 自愿捐赠

MediaVault 的所有功能均免费使用，无需注册、会员或付费解锁。若插件对你有帮助，欢迎自愿支持 FlyFlyLab 的持续开发与维护。**是否捐赠不影响任何功能。**

| 微信收款 | 支付宝收款 |
| :---: | :---: |
| <img src="docs/images/wechat-donate.webp" width="90" alt="微信收款码"> | <img src="docs/images/alipay-donate.webp" width="90" alt="支付宝收款码"> |
