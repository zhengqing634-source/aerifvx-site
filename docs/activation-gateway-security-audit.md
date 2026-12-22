# AeRifvX 授权网关与密钥存储安全审查（2026-12-22）

## 当前部署状态

- `activation-gateway v6` 为 ACTIVE，公开调用（`verify_jwt=false`），这是无登录商品客户端进行中央授权校验的既定接口设计。
- `validate_product_license` 要求授权密钥与 `product_id` 同时匹配；现在通过数据库 HMAC-SHA-256 摘要 RPC 查询，不再直接查询明文密钥列。
- 旧 `validate_project` 路径仍通过同一摘要 RPC 查找授权，并校验项目凭证与游戏匹配。
- 网关检查授权状态、开始时间、到期时间；撤销、未生效、过期或非 active 状态均拒绝。
- 网关响应不包含授权密钥，也不会声称已经执行第三方程序激活；当前只验证 AeRifvX 授权。
- `store_licenses` 与 `store_activation_projects` 启用 RLS 且无客户端策略；表访问由服务端 service role 执行。

## 原子速率限制与 HTTP 实测

- 商品授权验证与旧项目验证路径在读取授权前调用 `consume_activation_rate_limit`。
- 每个来源 IP 每分钟最多 60 次；每个授权密钥+商品组合（旧项目路径为项目编号+项目凭证）每分钟最多 10 次。
- 超限返回 HTTP 429、`RATE_LIMITED` 和 `Retry-After: 60`。
- 限流通过数据库分钟窗口原子 UPSERT 计数；只存带服务端 pepper 的 SHA-256 指纹，不存原始 IP 或明文授权密钥。
- 请求体最大 8 KB；超限返回 413；非 JSON 请求拒绝。
- IP 来源优先使用 `cf-connecting-ip`，其次使用 `x-forwarded-for` 链末端。Supabase v5/v6 Edge Logs 已观察到 `cf_connecting_ip` 可用，`x_forwarded_for` 为空。
- GitHub Actions 安全 HTTP smoke test 使用随机虚构密钥：商品授权与旧项目两条路径各自 10 次请求返回预期未命中/未配置响应，第 11 次返回 429 且 Retry-After 为 60；超 8 KB 请求返回 413。测试不触碰真实客户密钥或订单。
- SQL 回归脚本 `supabase/tests/activation_gateway_rate_limits.sql` 现已覆盖每密钥/项目凭证 10 次阈值，以及每 IP 60 次阈值；两组测试均在事务中回滚，执行通过。真实 HTTP 的每 IP 60 次压力测试未执行，以避免共享 GitHub runner 出口 IP 带来误伤/假失败。
- 最近一次确认通过的记录：[GitHub Actions run 51043372487](https://github.com/zhengqing634-source/aerifvx-site/actions/runs/51043372487)。该运行覆盖商品授权与旧项目两条 HTTP 路径的每密钥限流阈值。

## Vault 授权密钥存储

- Supabase Vault 保存两个独立随机 secret：`aerifvx_license_key_encryption_v1` 和 `aerifvx_license_key_hmac_v1`。密钥值不进入 GitHub、前端或 SQL 输出。
- `store_licenses` 存储 HMAC-SHA-256 摘要、AES-256 PGP 对称加密密文和版本号。
- 历史授权已完成密文/摘要回填；数据库中的历史明文 `license_key` 值已通过 migration `20261222111140_license_key_plaintext_cutover` 清空。
- 新签发授权写入密文与 HMAC 摘要，明文列写 NULL；数据库 CHECK 约束进一步禁止任何后续写入明文；原始密钥只在受管理员认证的签发响应中返回。
- `lookup_store_license`、`get_store_license_key`、`get_store_license_keys` 只使用摘要或密文，不再回退到明文列。
- 三个密钥 RPC 的执行权限仅授予 `service_role`；anon/authenticated 无执行权限。
- 买家订单查询只有在 guest token 校验成功后，且订单已付款/审核通过/交付完成时才调用解密 RPC。
- 新试点管理员页面通过 `secure_keys=true` 请求不含密钥的授权列表；点击查看后才解密并写入 `store_license_key_access_audit`。旧生产管理员前端尚未部署该交互，API 暂时保留旧列表兼容，待 Pages 升级后关闭。
- SQL 回归测试使用虚构订单验证新签发密钥只写密文/摘要、摘要查询与解密成功；测试订单/授权已清理。

## 尚需补齐的生产安全项

1. **真实授权状态 HTTP 覆盖。** 商品授权和旧项目路径的虚构密钥限流 smoke test 已覆盖；使用受控测试授权记录验证真实有效、撤销、未开始和过期状态仍需独立端到端测试。
2. **每 IP 60 次/分钟的真实 HTTP 压力测试。** 数据库原子限流 RPC 已通过 60/61 次 SQL 回归；尚未用专属固定出口 IP 做真实 HTTP 压测。
3. **管理员/买家完整会话 HTTP 回归。** SQL RPC 和源代码路径已核对，但需要真实管理员 JWT 与 guest-token 测试订单完成端到端验证。不能使用真实客户密钥做测试。
4. **异常尝试告警/封禁。** 当前有原子限流和指纹记录，尚未建立管理员可视化异常趋势、告警与动态封禁工作流。
5. **Supabase Auth 泄露密码保护。** Security Advisor 仍报告此项 Disabled；当前可用连接器没有 Auth 项目设置写入能力，尚未开启。
6. **中央授权 SDK 适配。** SDK 仍是参考实现；没有自动注入商家程序，也不能证明应用级授权门禁已完成。隔离构建产物仍必须经过真实运行验证和应用级验收。

## Security Advisor 提示

- 多张内部表启用 RLS 但没有客户端策略。这种配置默认拒绝 anon/authenticated 访问，适用于仅由 service_role/安全函数访问的内部表；不要为了消除 INFO 提示而增加宽泛客户端策略。
- 新增的授权密钥查看审计表同样无客户端策略，仅服务端写入。
- 性能 Advisor 报告的部分未使用索引/其他未覆盖外键属于历史项目整体优化事项；新建审计表已对 license_id 与 accessed_by 建立索引。

## 安全边界

- 已实现每 IP/每密钥限流，但不能将其表述为全面抗 DDoS；上游平台级防护和异常告警仍需完善。
- ClamAV 只能识别已知特征，不能证明源码或构建产物没有恶意行为。
- 未经真实源码运行验证，不得将商品 `source_adapter_status` 标记为 integrated。
- 未完成管理员/买家端到端会话验收前，不得删除空的兼容列或关闭旧生产管理员 API 兼容分支。
