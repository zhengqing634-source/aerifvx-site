# AeRifvX 授权网关安全审查（2026-12-22）

## 当前已确认的行为
- activation-gateway v2 为 ACTIVE，公开调用（verify_jwt=false），这是当前无登录用户进行商品授权校验的接口设计。
- validate_product_license 要求同时提交授权密钥和 product_id，数据库查询同时匹配二者；存在唯一授权密钥索引，防止重复密钥。
- 会检查授权状态、开始时间、到期时间；已撤销、未生效、过期或状态非 active 均拒绝。
- 网关不会把授权密钥写入响应，也不会声称已经执行第三方程序激活；当前只验证 AeRifvX 授权。
- store_licenses 和 store_activation_projects 的 RLS 已启用且无客户端策略，表的读取由服务端 service role 执行。

## 本轮新增：原子速率限制
- `activation-gateway` 已升级到 v5 ACTIVE。公开 `validate_product_license` 和旧版 `validate_project` 两条校验路径均在查询授权记录前调用数据库 `consume_activation_rate_limit`。
- 每个来源 IP 每分钟最多 60 次，每个授权密钥+商品组合（旧项目路径则为项目编号+项目凭证）每分钟最多 10 次；超限返回 HTTP 429 和 `Retry-After: 60`。
- 数据库使用分钟窗口的原子 UPSERT，处理并发请求时计数不会因并发读改写而丢失；只存 SHA-256 指纹，不存原始 IP 或明文授权密钥。
- 限流表启用 RLS，anon/authenticated 无表权限；RPC 仅授予 service_role。SQL 回归测试验证第 11 次相同密钥请求被拒绝，测试记录已清理。
- 请求体限制为 8 KB，并拒绝非 JSON 请求；超限返回 413，格式错误返回 400。IP 来源优先采用 `cf-connecting-ip`，否则采用 `x-forwarded-for` 链末端（由最外层代理追加的地址）。上线后仍需结合真实流量日志确认代理链格式，避免错误识别客户端地址。SQL 回归脚本位于 `supabase/tests/activation_gateway_rate_limits.sql`。

## 仍需补齐的生产安全项
1. **没有分布式请求速率限制。** 当前函数对公开 validate_product_license 请求没有可验证的 IP/设备级限流。不能把 Supabase 内部 Edge-to-Edge 调用预算当成入站 API 的限流。
2. **授权密钥目前以可直接比较的文本字段查询。** 需要规划 HMAC/哈希存储与密钥迁移方案，不能贸然改表，否则会影响现有已售授权。
3. **没有设备绑定或激活次数策略。** 当前是密钥+商品绑定，不等于设备绑定；是否允许多设备、重装、换机和并发使用尚未定义。
4. **没有完整的异常尝试审计。** 尚未建立可供管理员查看的失败验证趋势、异常来源和封禁机制。

## Supabase 项目级安全顾问发现
- Supabase Security Advisor 另报告 Auth 的“Leaked Password Protection Disabled”警告：当前项目未启用泄露密码检测。此项属于 Supabase Auth 项目级配置，不属于 Edge Function 或数据库迁移；当前可用的 Supabase 连接器未提供该 Auth 安全设置的写入操作，因此本轮没有假称已开启。
- Advisor 还报告多张内部表启用 RLS 但没有客户端策略。这种配置默认拒绝 anon/authenticated 访问，适用于仅由 service_role/安全函数访问的内部表；不要为了消除 INFO 提示而给这些表增加宽泛的客户端策略。

## 当前安全边界
- 在没有可信的共享限流存储（例如已配置并验证的 Redis）或可靠平台级限流之前，不应宣称公开授权接口具备抗暴力破解能力。
- 不应仅依赖 Edge Function 单实例内存计数器；跨区域/跨实例无法提供可靠的全局限流。
- 不应直接对现有授权密钥字段做破坏性迁移；先设计双读/双写、历史密钥兼容和回滚方案。
- 这些缺口不影响本轮服务端构建产物 SHA-256 复核，但在向大量外部商家推广中央授权 SDK 前必须处理。
- 当前 SDK 仍只是参考实现；没有自动注入商家程序，也不能证明应用级授权门禁已完成。
