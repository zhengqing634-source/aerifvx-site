# 商家源码隔离构建试点（Node.js）

此目录仅提供**第一阶段安全构建试点**，不是生产自动发卡或自动发布系统。

## 试点边界
- 仅支持含 `package.json`、`package-lock.json` 和 `scripts.build` 的 npm/Node.js 项目。
- ZIP 限制：压缩文件最大 50 MB、最多 500 个条目、解压总量最大 25 MB、单文件最大 2 MB。
- 拒绝目录穿越、绝对路径、反斜杠路径、重复路径、符号链接、加密 ZIP 和 ZIP64。
- 依赖安装使用 `npm ci --ignore-scripts`。
- 构建脚本在临时 GitHub-hosted runner 的 Docker 容器中执行，容器使用 `--network none`、无密钥、无仓库写权限、只读根文件系统及资源限制。
- 构建产物进入隔离 Artifact，保留 1 天；**不会自动上传到 Supabase、不会替换商品运行文件、不会自动开启购买或发卡**。

## 手动试跑方式
1. 仅将**虚构/公开的测试项目** ZIP 放入仓库的 `incoming-merchant-source/` 目录。仓库为公开仓库，任何文件都可能被公众读取；严禁放入商家真实源码、客户资料、密钥或私有文件。
2. 在 GitHub Actions 手动运行 **Merchant source isolated build pilot**。
3. 输入 ZIP 相对路径，例如 `incoming-merchant-source/sample.zip`。
4. 查看 Build 结果；成功时仅生成隔离 Artifact。

## 生产接入尚未完成
当前商家源码保存在 Supabase 私有存储中；此试点尚未从私有存储安全取件，也没有将构建产物回写到私有存储、更新 `source_build_status` 或完成中央授权 SDK 适配。正式接入前还需：由私有任务队列分配任务；通过 GitHub OIDC 绑定仓库/工作流/运行 ID；Edge Function 校验一次性任务凭证及商家/商品归属；从私有 Storage 取源码；将产物签名、哈希并回写私有 Storage；更新构建状态并执行验证、失败清理。**不能把私有源码放进此公开仓库。**不可将扫描通过当作构建通过。
