# 商家私有源码隔离构建试点（Node.js）

## 已接通的私有任务链路
1. 商家在工作台点击“创建 Node.js 隔离构建任务”。只有入驻已审核、维护服务有效、源码扫描完成、识别为 `javascript_node` 候选且需要中央授权适配的商品可以创建任务。
2. 任务记录写入 Supabase 私有表 `store_merchant_build_tasks`。该表启用 RLS，不向 anon/authenticated 授权，只有 Edge Function 的 service role 可以访问。
3. GitHub Actions 只接收任务 UUID，不接收源码 ZIP、源码内容、Supabase service-role key 或商家密码。
4. Actions 使用 GitHub OIDC 获取身份令牌；Supabase `merchant-build-bridge` 验证签名、issuer、audience、仓库 ID/名称、workflow_ref、workflow_dispatch 事件和 run ID。`supabase/config.toml` 明确关闭该函数的 Supabase JWT 前置验证，因为它使用 GitHub OIDC 自行验签，不接受普通匿名请求。
5. 通过验证后，Edge Function 校验任务仍排队、商品仍属于该商家且源码扫描/工程类型未改变，然后生成 1 小时有效的 Supabase 私有 Storage 签名下载 URL。
6. GitHub Actions 分成三个独立 job：领取任务的 job 有 OIDC 权限但不下载/解析源码；构建 job 没有 OIDC 权限，从短时签名 URL 下载 ZIP 并在临时目录检查/构建；回写 job 有 OIDC 权限但不接触源码。这样不可信 ZIP 解析与构建步骤无法读取或请求 OIDC 凭证。源码不写入公开 GitHub 仓库。
7. npm 锁定依赖在受限容器内安装（禁用生命周期脚本）；构建容器禁用网络、丢弃 Linux capabilities、只读根文件系统并限制进程/内存/CPU。
8. Edge Function 同时为唯一的任务产物路径生成 Supabase 私有 Storage 签名上传 URL；构建 job 将经过文件类型/符号链接/数量/体积检查的 `dist/` 打包为 tar.gz，并上传到 `store-project-files` 私有桶。
9. 独立回写 job 通过 OIDC 回调；服务端核对任务 run ID、attempt、未过期的 90 分钟 claim、固定产物路径和对象大小；随后由 Edge Function 以流式方式重新读取私有 Storage 对象，独立计算 SHA-256，并同时核对实际字节数。只有服务端复核通过才记录 verified 时间和私有对象路径。成功只标记为 `succeeded_quarantined` / 商品 `quarantined`，失败标记 `failed`。

## AeRifvX 中央授权 SDK 参考实现
- 仓库新增 `packages/aerifvx-license-sdk`，对接现有 `activation-gateway` 的 `validate_product_license` 接口。
- SDK 只在网关明确返回 `valid: true` 且 `LICENSE_VALID` 时判定有效；超时、断网、异常响应和拒绝结果一律 fail-closed。
- SDK 不缓存、不持久化、不记录授权密钥；调用方必须在解锁受保护功能前执行验证。
- 该目录目前是参考客户端源码，不是已发布的 npm 包，也没有自动注入任何商家项目。单纯在浏览器端校验无法阻止被修改的客户端绕过，实际商品必须将校验接入真实功能门禁，并进行应用级验收。
- `source_adapter_status` 仍不会因为 SDK 文件存在或构建通过而自动变为 `integrated`。

## 中央授权网关限流
- `activation-gateway` v5 对 `validate_product_license` 与 `validate_project` 两条路径都在查询授权记录前调用数据库原子 RPC，对来源 IP 指纹（60 次/分钟）和授权密钥+商品/项目凭证指纹（10 次/分钟）双重限流；超限返回 429/Retry-After。请求体限制 8 KB，拒绝非 JSON，避免超大请求消耗资源。
- 只存 SHA-256 指纹；限流表 RLS 开启且客户端无权限，RPC 仅授予 service_role。
- 已在 SQL 中验证第 11 次相同密钥请求会被拒绝；真实客户端代理 IP 识别仍需结合上线日志复核。

## 病毒扫描验证
- 每次工作流运行先执行 ClamAV 验证任务：更新病毒特征库，并使用无害 EICAR 测试签名确认扫描器确实能识别测试样本。
- 真正的构建任务在构建输出上传前再次安装/更新 ClamAV，并扫描 dist 目录；扫描器错误或命中均阻止产物上传。
- ClamAV 只拦截已知特征，不能证明产物无恶意行为，也不能替代隔离运行、人工审查和应用级安全验收。

## 安全边界与限制
- 当前只支持 `package.json`、`package-lock.json`、`scripts.build` 的 npm/Node.js 项目；构建输出目录要求为 `dist/`。
- ZIP 限制：压缩文件最大 50 MB、最多 500 个条目、解压总量最大 25 MB、单文件最大 2 MB；拒绝目录穿越、绝对路径、重复路径、符号链接、加密 ZIP 和 ZIP64。
- 安装依赖阶段容器需要网络访问 npm registry，但不挂载任何密钥/宿主凭证，禁用 npm 生命周期脚本并限制容器权限。真正执行 `npm run build` 时容器网络为 none。
- 构建输出在上传前先使用更新后的 ClamAV 病毒特征库进行目录扫描；扫描失败或命中即停止上传。该扫描仅作为已知特征拦截，不代表能证明代码无恶意行为。随后产物才回传到 `store-project-files` 私有桶的 `merchant-build-artifacts/<merchant>/<product>/<task>.tar.gz` 隔离路径。服务端通过 Storage authenticated object API 流式读取对象，不把整个文件载入内存；使用 Node.js `node:crypto` 增量计算 SHA-256，逐块限制最大 200 MB，并将实际字节数、服务端摘要与 Runner 上报值逐项比对。下载失败、大小不符或摘要不符均拒绝回写；只有复核成功才写入 `artifact_verified_at`。产物不在公开仓库，也不发布到商品下载中心。
- 目前没有注入 AeRifvX 授权 SDK，没有对构建产物做运行行为测试、签名发布或买家端验收。
- 即使隔离构建验证成功，也**不会**把 `source_build_status` 设为可购买的 `success`，不会开放购买，不会发卡，不会替换商家原运行文件。
- 商家原有授权模式不会进入中央改造队列。

## 手动试跑
1. 商家先在工作台创建隔离构建任务并复制任务 UUID。
2. 打开 GitHub Actions 的 **Merchant source isolated build pilot** 工作流，选择 `worker/merchant-source-build` 分支，点击 Run workflow。
3. 仅在 `task_id` 输入框填写 UUID。不要上传 ZIP 或任何源码。
4. 查看任务记录及 Actions 运行结果。构建成功后，Supabase 任务会显示“构建验证通过（产物未发布）”。

## 下一步生产化
还需要完成产物恶意内容扫描、完成授权 SDK 注入/适配、建立构建产物与商品版本关联、签名发布和回滚流程，再由服务端明确切换购买状态。不能把扫描通过或单次构建成功当作中央授权适配完成。
