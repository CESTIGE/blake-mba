# GA4 ＆ GTM 一键导入与设定指南 (blake.mba 专享)

这篇指南帮助你在 **3 分钟内** 完成 Google Tag Manager (GTM) 与 Google Analytics 4 (GA4) 的关键设定，确保全站流量、LINE 咨询、PDF 下载与顾问表单转化 100% 准确追踪。

---

## 一、 核心追踪资产清单
* **网站域名**：`https://blake.mba`
* **GTM 容器 ID**：`GTM-KLVS6KVH`
* **GA4 衡量 ID**：`G-NF57DT2BFW`
* **前端推送的自定义事件**：
  * `generate_lead`（表单送出）
  * `click_line`（点击加入官方 LINE 账号 `@512snprg`）
  * `file_download`（下载 75 万企业专班申请须知 PDF）
  * `select_content`（点击核心行动 CTA）

---

## 二、 GTM (Google 代签管理工具) 设定

当前网站的前端代码已经配置好向 `dataLayer` 推送这 4 个事件。请在 GTM 后台确认以下 2 组新事件已配置转送至 GA4：

### 设定 1：LINE 官方账号点击（click_line）
1. 登录 [tagmanager.google.com](https://tagmanager.google.com/)，进入容器 `GTM-KLVS6KVH`。
2. **新增触发条件 (Trigger)**：
   * 触发条件类型：**自订事件 (Custom Event)**
   * 事件名称：`click_line`
   * 触发条件名称：`Event - click_line`
3. **新增代代码 (Tag)**：
   * 代码类型：**Google Analytics: GA4 事件**
   * 评测 ID：`G-NF57DT2BFW`
   * 事件名称：`click_line`
   * 事件参数：
     * 参数名称：`link_text`，值：`{{Event - click_url}}` 或留空由 GA4 自动接收
     * 参数名称：`click_url`，值：`https://line.me/R/ti/p/@512snprg`
   * 触发条件：选择刚刚建立的 `Event - click_line`
   * 存储代码名称：`GA4 Event - click_line`

### 设定 2：PDF 申请须知下载（file_download）
1. **新增触发条件 (Trigger)**：
   * 触发条件类型：**自订事件 (Custom Event)**
   * 事件名称：`file_download`
   * 触发条件名称：`Event - file_download`
2. **新增代码 (Tag)**：
   * 代码类型：**Google Analytics: GA4 事件**
   * 评测 ID：`G-NF57DT2BFW`
   * 事件名称：`file_download`
   * 事件参数：
     * 参数名称：`file_name`，值：建立资料层变数 `file_name`
   * 触发条件：选择 `Event - file_download`
   * 存储代码名称：`GA4 Event - file_download`

3. 点击右上角 **提交 (Submit) → 发布 (Publish)**！

---

## 三、 GA4 (Google Analytics 4) 设定

GTM 设定完成后，前往 [analytics.google.com](https://analytics.google.com/) 进入 `G-NF57DT2BFW` 媒体资源：

### 1. 标记关键事件（重要转化 Key Events）
1. 点击左下角 **管理 (齿轮图示) → 媒体资源显示 → 重要事件 (Key Events)**。
2. 确认或点击 **新增重要事件**，将以下 3 个事件开启为转化：
   * ✅ `generate_lead`（表单提交）
   * ✅ `click_line`（点击 LINE 加好友）
   * ✅ `file_download`（PDF 简章下载）

### 2. 注册自定义维度（Custom Dimensions）
让你的报表能清楚看出咨询者的「意向类型」与「来自哪个页面」：
1. 点击左下角 **管理 → 媒体资源显示 → 自订定义 (Custom definitions)**。
2. 点击 **建立自订維度**：
   * **维度 1：需求类型**
     * 维度名称：`inquiry_type`
     * 范围：`事件 (Event)`
     * 事件参数：`inquiry_type`
   * **维度 2：名单来源**
     * 维度名称：`lead_source`
     * 范围：`事件 (Event)`
     * 事件参数：`lead_source`
   * **维度 3：CTA 目标与链接**
     * 维度名称：`item_id`
     * 范围：`事件 (Event)`
     * 事件参数：`item_id`

---

## 四、 本地代码同步至线上

我们在本地 `/Users/blake/Documents/gemini` 已经把所有代码与自动化测试做完并完成了 commit `cd98a79`。

请在你的 Mac 终端中运行以下指令，即可完成 GitHub 推送并由 Cloudflare 自动完成线上发布：

```bash
cd /Users/blake/Documents/gemini && git push origin main
```
