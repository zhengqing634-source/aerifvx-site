# AeRifvX 授权密钥安全存储迁移记录

更新时间：2026-12-22

## 当前结论

授权密钥已完成 Vault-backed 加密切换。新签发记录和历史记录均只保存 HMAC-SHA-256 摘要与 AES-256 对称加密密文；历史 `store_licenses.license_key` 明文值已清空。旧列暂时保留为 NULL，待生产前端升级和观察期结束后再考虑删除。

## 数据库实施

- Vault secret `aerifvx_license_key_encryption_v1`：独立随机生成的加密密钥。
- Vault secret `aerifvx_license_key_hmac_v1`：独立随机生成的 HMAC pepper。
- 两个 secret 只存于 Supabase Vault；密钥值没有输出到 SQL 结果、GitHub 或前端。
- `store_licenses` 新增：
  - `license_key_digest`：HMAC-SHA-256 查询摘要；
  - `license_key_ciphertext`：pgcrypto PGP 对称加密密文；
  - `license_key_version`：密钥版本号。
- 历史记录回填完成；核验确认密文可还原为原密钥、摘要一致、摘要查询命中正确授权。
- Migration `20261222111140_license_key_plaintext_cutover` 已清空历史明文值，并移除 lookup/decrypt RPC 对明文列的回退；Migration `20261222111906_license_key_plaintext_write_guard` 已增加并验证 CHECK 约束，禁止今后写入明文；旧列保留但只能为 NULL。
- 新发卡 RPC `admin_confirm_store_order` 先生成随机密钥，写入密文和摘要，`license_key` 明文列写入 NULL；原始密钥只在经过管理员身份校验的签发响应中返回一次。
- 已建立受限解密 RPC：`get_store_license_key`、`get_store_license_keys`；授权查询 RPC：`lookup_store_license`。
- 所有密钥 RPC 均为 SECURITY DEFINER，search_path 固定；执行权限只授予 service_role，anon/authenticated 均无执行权限。
- 新建 `store_license_key_access_audit`，记录管理员查看授权密钥的 license_id、管理员 user_id 和时间，不记录密钥值。表启用 RLS，客户端无权限。

## 已部署 Edge Functions

| Function | 版本 | 变更 |
|---|---:|---|
| activation-gateway | v6 | 授权验证改用 HMAC 摘要 RPC，不直接按明文列查询 |
| store-admin | v20 | 新试点前端发送 secure_keys=true 时列表不返回密钥；点击“查看密钥”后才通过受限 RPC 解密并写入审计表。旧生产前端暂时兼容原列表返回，待 Pages 更新后移除 |
| merchant-storefront | v11 | 先校验订单 ID 与 guest token，再按已付款且已交付的订单解密密钥 |
| create-store-order | v9 | 先校验订单 guest token，再按已付款订单解密密钥 |

试点分支前端 `GameStoreAdmin.jsx` 已改为默认隐藏授权密钥；管理员查看后可隐藏，查看会写审计。旧生产前端尚未部署该交互，因此 API 暂时兼容旧列表返回；待 Pages 前端升级后关闭兼容。撤销授权只使用 license ID。付款核验签发时仍会将新密钥一次性返回给已登录管理员，保持现有发卡流程。

## 验证结果

- 当前历史授权记录的密文、摘要和版本字段已全部回填。
- SQL 核验：所有历史记录均通过密文解密、HMAC 摘要核对、摘要查询。
- 使用虚构测试订单执行事务式回归：新签发明文列为 NULL；密文和摘要存在；单条解密、批量解密、HMAC 查询均匹配；测试订单和授权已清理。
- RPC 权限检查：anon_execute=false、authenticated_execute=false、service_role_execute=true。
- `supabase/tests/license_key_encryption.sql` 已加入仓库，作为重复回归测试脚本。

## 剩余生产验收

1. 运行最新 GitHub Actions，确认前端构建与安全检查通过。
2. 使用受控测试订单完成真实 Edge Function HTTP 流程：管理员列表不返回密钥、按需查看返回正确值并写审计、买家订单查询在付款交付后返回密钥、未付款订单不返回密钥。当前 SQL 回归和源码核对通过，但这些受 JWT/guest-token 保护的完整 HTTP 场景尚未从真实浏览器会话执行。
3. 对 activation-gateway 新摘要查询路径做真实 HTTP 验证（虚构密钥只验证 404/429；真实有效/撤销状态需使用受控测试授权，不使用真实客户密钥）。
4. 生产前端 Pages 尚未部署试点分支的按需查看 UI；API 继续兼容旧版管理员页面，等生产前端更新后关闭兼容分支。
5. 观察期结束后，才考虑删除空的旧 `license_key` 列和旧唯一索引；保留 digest 唯一索引和密文列。

不会批量重签发用户授权，也不会重置现有密钥。