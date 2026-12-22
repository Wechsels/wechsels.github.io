# Wechsels · He Yurui

[中文主页](https://wechsels.github.io/) · [English](https://wechsels.github.io/en/) · [文章编写](docs/WRITING.md) · [设计系统](DESIGN.md) · [发布记录](https://github.com/Wechsels/wechsels.github.io/actions)

用 Astro 7、TypeScript、原生 CSS 和 Markdown 构建的个人主页、博客与数字花园。站点使用 GitHub Pages 静态托管，无运行时后端、数据库、付费服务或统计脚本。

## 本地运行

使用 Node.js 24 LTS 和 npm。在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

访问终端显示的本地地址。提交前执行 `npm test`，依次完成类型检查、静态构建和链接校验。使用 `npm run preview` 预览 `dist/`。可选运行 `npm run verify -- --external` 检测去重后的外部链接，需要联网。

## 维护

- `src/config.ts` 集中设置站名、署名、邮箱、导航、项目和论文清单。正式发表后再向 `publications` 添加题名、年份、期刊与 DOI 链接。
- `src/content/entries/` 管理双语文章。首批为示例稿，日期用于演示归档。请按正式发表情况替换。草稿文件即使不进入页面，也会随 Git 推送公开，请勿提交隐私或未公开数据。
- `src/pages/[...lang]/` 输出中英文路由、RSS 和按需获取的全文索引。中文位于根路径，英文位于 `/en/`。搜索支持 Ctrl 或 ⌘ 加 K。
- `src/components/` 与 `src/styles/` 管理组件和排版。研究页模型仅作几何教学。Mermaid 和 KaTeX 在构建时渲染。
- `public/images/` 存放图像及分享预览。雪岭、松林、沙丘、晶体是内置图像生成工具制作的创作配图，不能用作实地拍摄或实验依据。[制作记录](docs/ART.md)
- `package-lock.json` 固定安装结果。升级时检查 `npm audit`，先验证 KaTeX 和 css-what 的兼容覆盖，再复测文章公式、图表与图标。Inter 和 Instrument Serif 由 Fontsource 本地提供。

## 部署与恢复

公开仓库 `Wechsels/wechsels.github.io` 的 Settings → Pages 使用 GitHub Actions。推送到 main 后，[工作流](.github/workflows/pages.yml) 在 Ubuntu 上执行 `npm ci` 和 `npm test`，仅上传 `dist/`。拉取请求仅构建。发布失败时先检查 Actions 日志，修复后再推送。需要回退时通过 `git revert <commit>` 创建撤销提交，推送 main 重新部署。

主站不设自定义域名，不依赖项目站的仓库、构建或路由。发布后抽查首页、文章、语言切换、两种 RSS 和 404 页。
