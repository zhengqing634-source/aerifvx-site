# AeRifvX 项目

全新重构的 AeRifvX 官方站与商家商城前端。

## 技术
- React 18 + Vite
- Hash 路由，兼容 GitHub Pages 子路径
- Supabase Auth / Edge Functions / Storage
- 商家公开店铺免登录；商家后台和平台审核后台分别鉴权

## 本地开发
\`npm ci\`
\`npm run dev\`

## 构建
\`npm run build\`

## 核心路由
- \`/#/\` 官网首页
- \`/#/game-store\` 商城入口
- \`/#/merchant/:slug\` 商家公开店铺
- \`/#/merchant-admin\` 商家登录/入驻
- \`/#/game-store-merchant\` 商家工作台
- \`/#/game-store-admin\` 平台审核后台
- \`/#/game-store-downloads\` 买家下载中心

Supabase 数据库与 Edge Functions 独立保留，不在前端重构中删除。
