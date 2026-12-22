# AeRifvX 官网与独立商城部署总记录

记录时间：2026-12-22（UTC）
仓库：`zhengqing634-source/aerifvx-site`
生产分支：`main`
隔离构建分支：`worker/merchant-source-build`
Supabase 项目：`pgcveuohlpvygipzbqio`

> 本文区分“当前生产站已部署内容”和“尚在 Draft PR 的试点内容”。分支代码不等于生产站代码；只有合并到 main 并通过 Pages Deploy，才会更新生产网址。

## 1. 当前访问地址

### 生产站（main 分支）

- AeRifvX 官方网站首页： https://zhengqing634-source.github.io/aerifvx-site/
- 加密生态： https://zhengqing634-source.github.io/aerifvx-site/#/crypto
- LIT 项目页： https://zhengqing634-source.github.io/aerifvx-site/#/crypto/lit
- Web4： https://zhengqing634-source.github.io/aerifvx-site/#/web4
- 游戏工具商城： https://zhengqing634-source.github.io/aerifvx-site/#/game-store
- 下载中心： https://zhengqing634-source.github.io/aerifvx-site/#/game-store-downloads
- 商家入驻/工作台入口： https://zhengqing634-source.github.io/aerifvx-site/#/game-store-merchant
- 管理员/商家管理入口： https://zhengqing634-source.github.io/aerifvx-site/#/game-store-admin
- 商家独立登录入口： https://zhengqing634-source.github.io/aerifvx-site/#/merchant-admin
- 商家店铺地址模板： https://zhengqing634-source.github.io/aerifvx-site/#/merchant/{merchant_slug}

商家店铺地址中的 `{merchant_slug}` 必须替换成注册后系统生成的真实店铺标识。当前没有足够信息确认具体商家 slug，因此不伪造某一家商户的专属网址。

### 后端服务

- Supabase API 根地址： https://pgcveuohlpvygipzbqio.supabase.co
- 授权验证网关： https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway
- 商家工作台 API： https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/merchant-portal
- 商家公共店铺 API： https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/merchant-storefront
- 商城订单创建 API： https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/create-store-order
- 开发商管理 API： https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/store-admin
- 私有源码构建桥接 API： https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/merchant-build-bridge

后端 API 是程序接口，不是普通网页，不应在浏览器地址栏直接打开后期待出现管理界面。

## 2. 生产部署记录

### GitHub Pages

- 生产来源：`main`
- 工作流：`.github/workflows/deploy.yml`
- 触发条件：push 到 `main`，或在 Actions 手动运行。
- 构建：Node.js 20 → `npm ci` → `npm run build` → 生成 `dist/` → 上传 Pages artifact。
- 发布：仅当 ref 为 `refs/heads/main` 时运行 Deploy to GitHub Pages。
- 最新可核实生产 Pages 工作流：run `51029268185`，结论 `success`。
- 该次部署提交：`d101949f0e0523783a514d6191e0cc81dde36d39`。
- 工作流记录：https://github.com/zhengqing634-source/aerifvx-site/actions/runs/51029268185

注意：该记录证明这次 Pages workflow 成功，不代表之后 Draft PR 的分支内容已经上线。

### Supabase Edge Functions 当前 ACTIVE 版本

| 函数 | 版本 | 用途 |
|---|---:|---|
| merchant-portal | v37 | 商家工作台、商品/文件/收款码、商家订单及维护状态 |
| merchant-storefront | v11 | 公共店铺、商品目录、下单状态、下载门禁及加密授权密钥按订单凭证解密 |
| store-admin | v20 | 开发商管理员、商家审核、付款核实、按需解密与查看审计；兼容旧版管理员前端 |
| create-store-order | v9 | 商城订单创建、订单凭证核验与加密密钥按需交付 |
| merchant-build-bridge | v10 | GitHub OIDC 私有源码任务领取、产物上传回写、服务端 SHA-256 复核 |
| activation-gateway | v6 | 中央授权验证通过 HMAC 摘要查询、旧项目验证、请求体限制与数据库原子限流 |

函数版本来自 2026-12-22 的 Supabase 项目实时清单。各函数真实调用仍需结合有效会话、订单和测试商品验证。

### 数据库迁移记录

当前 Supabase 已登记的迁移版本：

- 20261220184032 initialize_aerifvx_game_store
- 20261220184124 fix_license_key_extension_search_path
- 20261220190933 add_private_store_payment_proofs
- 20261220192101 payment_reference_review_states
- 20261220192130 store_payment_method_field
- 20261221084235 game_specific_pricing_and_variable_expiry
- 20261221085006 prepare_server_side_activation_project_registry
- 20261221125921 create_store_merchant_onboarding
- 20261221130856 merchant_storefront_catalog_pricing_qr_storage
- 20261221130926 enforce_merchant_minimum_product_price
- 20261221131852 merchant_server_maintenance_billing
- 20261221132017 merchant_maintenance_payment_approval_rpc
- 20261222010550 merchant_custom_products_and_private_project_files
- 20261222010936 support_merchant_custom_product_licenses
- 20261222011026 fix_custom_product_order_expiry_match
- 20261222090045 developer_source_files_and_scan_metadata
- 20261222095820 respect_merchant_product_authorization_mode
- 20261222100228 separate_payment_confirmation_from_delivery
- 20261222101123 merchant_private_build_task_queue
- 20261222102112 add_private_merchant_build_artifact_metadata
- 20261222103742 activation_gateway_atomic_rate_limits
- 20261222110446 license_key_encryption_dual_read
- 20261222110514 license_key_batch_decryption_rpc
- 20261222110825 license_key_access_audit
- 20261222110923 license_key_access_audit_actor_index
- 20261222111140 license_key_plaintext_cutover
- 20261222111906 license_key_plaintext_write_guard

数据库迁移登记清单不包含任何密码、service-role key、JWT secret 或真实授权密钥。

## 3. GitHub Actions 工作流方式

### A. 官网自动部署：Deploy site to GitHub Pages

文件：`.github/workflows/deploy.yml`

1. 修改网站源代码并提交到 `main`。
2. GitHub Actions 自动触发工作流。
3. 安装 Node.js 20 和依赖。
4. 执行 `npm run build`。
5. 将 `dist/` 上传为 Pages artifact。
6. Deploy job 仅在 main 分支运行并发布。
7. 检查 Actions 结论为 success 后，再访问生产站验证页面。

也可在 GitHub 仓库 → Actions → Deploy site to GitHub Pages → Run workflow 手动触发。

### B. 商家私有源码隔离构建：Merchant source isolated build pilot

文件：`.github/workflows/merchant-source-build.yml`
当前分支：`worker/merchant-source-build`
工作流入口：https://github.com/zhengqing634-source/aerifvx-site/actions/workflows/merchant-source-build.yml

自动 push 到隔离构建分支时，执行：
- ZIP 安全回归测试；
- AeRifvX license SDK 单元测试；
- 网站生产构建检查（不部署）；
- ClamAV 特征库更新与 EICAR 无害测试签名自检；
- 对生产 activation-gateway 执行安全 HTTP smoke test：10 次随机虚构密钥请求应返回 404，第 11 次应返回 429 / Retry-After: 60，超过 8 KB 的请求应返回 413。测试会在 UTC 分钟窗口边界后开始，避免跨分钟窗口造成假失败。

push 触发的 CI 使用同一分支并发组，新的 push 会取消旧的 push CI，避免多个 smoke test 共用 runner 出口 IP 时互相影响限流测试；手动构建任务按 task UUID 独立串行，不会被 push CI 取消。

真正的私有源码构建只能通过 workflow_dispatch 手动触发：
1. 商家先在工作台创建符合条件的 Node.js 隔离构建任务。
2. 从商家工作台取得任务 UUID。
3. 打开上述 GitHub Actions 工作流，选择 `worker/merchant-source-build` 分支。
4. 点击 Run workflow，只填写 task_id UUID。
5. 不要上传 ZIP、源码内容、密码或 API key。
6. claim job 使用 GitHub OIDC 向 `merchant-build-bridge` 领取任务和短时私有下载/上传 URL。
7. 独立构建 job 下载私有 ZIP，执行严格 ZIP 校验；依赖安装禁用 lifecycle scripts；构建容器禁网、只读根文件系统、无 Linux capabilities，并限制 CPU/内存/进程数。
8. 构建输出扫描 ClamAV，检查符号链接、普通文件、数量与总体积，再上传 Supabase 私有隔离桶。
9. 独立 report job 使用 GitHub OIDC 回写结果。
10. 服务端重新从私有 Storage 流式读取产物，重新计算 SHA-256 并核对字节数。
11. 结果只进入 quarantined 隔离状态，不自动发布、不自动替换商品运行文件、不开放购买、不发卡。

当前只支持符合约束的 Node.js/npm 项目。真实商家商品和构建任务当前为 0，因此完整的真实商家端到端流程尚未验收。不要用开发商的空任务或伪造 UUID 代替真实验收。

### C. 最近隔离构建 CI 记录

- 最近完整 CI：Run 51044328019，Commit `26207614859582c0d89e2527abf2ec93a8d6e9df`，结论 success。
- 通过：activation-gateway-http-smoke、frontend-build-check、validator-tests、clamav-validator。
- 跳过：claim-private-source、build-private-source、report-build-result（本次为 push 触发，不是 workflow_dispatch）。
- 记录：https://github.com/zhengqing634-source/aerifvx-site/actions/runs/51044328019
- 真实 HTTP 验证：商品授权与旧项目两条路径分别 10 次返回预期未命中/未配置响应，第 11 次返回 429 / Retry-After: 60；超过 8 KB 的 POST 返回 413。
- Supabase Edge Logs 确认 `cf_connecting_ip` 可用，`x_forwarded_for` 为空。
- SQL 回归脚本另验证每个密钥/项目凭证 10 次阈值及单 IP 60 次阈值，事务回滚无测试数据残留。
- 首次 smoke test 曾因请求跨过 UTC 分钟边界而出现假失败；工作流已改为在下一 UTC 分钟窗口后执行，并将 push CI 串行化。

该结果证明两条授权验证路径的 per-key HTTP 限流与请求体限制、以及 per-IP 数据库原子限流回归均已通过；固定出口 IP 的真实 HTTP 压测和真实授权有效/撤销/过期场景仍需单独覆盖。该结果不是商家源码构建完成的证据。


## 3A. 授权密钥 Vault 加密迁移与明文切换

### 数据库迁移
- `20261222110446_license_key_encryption_dual_read`：新增 `license_key_digest`、`license_key_ciphertext`、`license_key_version`；Vault 自动生成独立的 AES 加密密钥与 HMAC 摘要密钥；历史密钥回填为密文和 HMAC 摘要。
- `20261222110514_license_key_batch_decryption_rpc`：新增受限批量解密 RPC。
- 新签发密钥由 `admin_confirm_store_order` 生成后，数据库只保存密文和 HMAC 摘要，明文仅在签发响应中一次性返回。
- 兼容阶段保留旧 `license_key` 字段，历史记录尚未清除明文；查询接口已改为优先按 HMAC 摘要匹配，并保留旧字段回退。
- Vault secrets 名称：`aerifvx_license_key_encryption_v1` 与 `aerifvx_license_key_hmac_v1`。密钥值不会写入代码仓库或前端。

### 已更新并部署的 Edge Functions

- 授权密钥存储迁移记录：[license-key-storage-migration-plan.md](license-key-storage-migration-plan.md)。
- 历史密钥已在 Vault 中回填密文和 HMAC 摘要；新签发只写密文/摘要，明文列写 NULL。
- 新试点前端通过 secure_keys=true 请求不含密钥的列表，按需查看会记录审计；旧生产前端暂时保留兼容返回。买家订单查询必须先通过 guest token 校验后才解密。
- 历史明文值已清空；尚未删除空的旧列。管理员/买家完整 HTTP 会话回归及生产 Pages 升级仍待完成。
- `activation-gateway v6`：通过 `lookup_store_license` 在数据库端计算 HMAC 摘要查找，不再直接用明文列筛选。
- `store-admin v18`：管理员授权列表只在后端通过受限 RPC 解密，前端仍保持原有密钥显示和吊销交互。
- `merchant-storefront v11`：先校验订单 ID 与 guest token，再按已付款且已交付订单解密密钥；普通未付款订单不会触发密钥解密。
- `create-store-order v9`：先校验订单凭证，再按已付款订单解密密钥，兼容开发商商城订单查询。
- 前端仍通过原有 Edge Function 返回格式显示密钥，没有把 Vault 密钥或 service-role 凭证暴露给浏览器。

### 验证结果
- 现有历史授权记录全部完成密文、HMAC 摘要回填。
- 数据库内逐条核验：密文解密结果与原有授权值一致，HMAC 摘要一致，HMAC 查询能命中正确授权。
- 新签发流程使用虚构测试订单在 SQL 中完成事务式回归：新记录的明文列为空、密文与摘要存在、单条/批量解密和 HMAC 查询均通过；测试订单和测试授权已删除。
- `lookup_store_license`、`get_store_license_key`、`get_store_license_keys` 和 `admin_confirm_store_order` 的执行权限均仅授予 `service_role`；anon 与 authenticated 均无执行权限。

### 仍需完成的最后切换
- 先完成真实 HTTP 的旧密钥查询、管理员授权列表和订单密钥交付回归。
- 确认无旧版本 Edge Function 仍依赖明文列后，单独执行 cutover：清空历史 `license_key` 明文列，并移除 HMAC lookup 的明文回退。
- 再观察生产流量和日志后，才考虑删除旧列。不会在没有兼容验证前直接删除列。

## 4. 当前代码分支与生产边界

- 生产分支：`main`。
- 试点分支：`worker/merchant-source-build`。
- Draft PR #2：https://github.com/zhengqing634-source/aerifvx-site/pull/2
- 当前 PR head：`9c2fd0564f7f0e33a9db8a1dfe78f8bc691d02a9`。
- PR 状态：open、Draft、未合并。
- PR 内包含隔离构建工作流、构建脚本、SDK 参考实现、授权网关安全测试与相关审计文档。
- 因 PR 未合并，以上分支的前端/工作流变更不会自动部署到生产 Pages。

## 5. 目前未达到“最终生产完成”的阻断项

1. 真实商家私有源码任务尚未完成端到端验证；目前商家自有商品和构建任务均为 0。
2. 中央授权 SDK 仍是参考实现，没有自动注入真实商家项目；实际应用级授权门禁、运行验证、签名发布、回滚与买家端验收尚未完成。
3. 授权密钥 Vault 加密、HMAC 摘要、历史回填和受限解密接口已部署；试点前端默认隐藏密钥并按需查看审计。历史 license_key 明文值已清空，查询和解密 RPC 已移除明文回退；CHECK 约束禁止未来写入明文，旧列暂时保留为 NULL。生产前端尚未部署按需查看交互，因此管理员 API 对旧版管理员页面暂时兼容返回解密密钥，待 Pages 升级后关闭兼容。
4. activation-gateway v6 的商品授权与旧项目两条路径已通过真实 HTTP smoke test：各自 10 次虚构凭证请求返回预期未命中/未配置响应，第 11 次返回 429/Retry-After:60；超 8 KB 请求返回 413。SQL 回归另验证每 IP 60 次阈值。固定出口 IP 的 HTTP 压测及真实有效/撤销/过期授权场景仍需独立测试。
5. Supabase Auth 的泄露密码保护当前仍为 Disabled；现有连接工具未提供该 Auth 设置写入能力。
6. 生产 Pages 最近一次可核实部署对应 main commit `d101949f...`，不是隔离构建 PR 的最新 commit。

以上事项必须完成验证后，才能把试点标记为生产就绪。不得为了显示“全部完成”而跳过真实商品测试、降低权限或将 quarantined 产物设为可交付。

## 6. 发布前后检查清单

- [ ] PR review 通过，安全测试与网站构建通过。
- [ ] 真实商家账号完成审核与维护服务有效性验证。
- [ ] 真实 Node.js 商品源码上传、私有任务领取、隔离构建、产物上传、服务端 SHA-256 复核全链路成功。
- [ ] 对构建产物做授权适配、运行时门禁和回归测试。
- [ ] 真实订单付款审核、待交付队列、交付与下载权限验证。
- [ ] 旧密钥兼容、新密钥签发、验证、订单重读、管理员按需查看和撤销回归通过。
- [ ] 网关 HTTP 限流、429、Retry-After、body size 与代理 IP 真实请求验证通过。
- [ ] PR 合并 main 后，Pages Deploy workflow 成功。
- [ ] 生产官网、商城、商家登录、下载中心和管理员工作台用实际账号在移动端复核。

## 7. 安全注意

- 不要将 Supabase service-role key、JWT secret、数据库密码、GitHub token、真实商家源码或授权密钥提交到 GitHub。
- 商家源码与构建产物都必须保存在私有 Storage；公开仓库不得包含真实源码 ZIP。
- ClamAV 只能检测已知病毒特征，不代表代码绝对安全。
- 用户付款截图/订单号只用于管理员人工核实，不应仅凭用户提交的交易号自动认定到账。
- 不要把“CI 成功”“源码扫描完成”或“构建产物隔离成功”误称为“授权适配完成”或“商品已上线”。
