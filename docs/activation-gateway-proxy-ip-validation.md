# activation-gateway 代理 IP 日志核查

核查日期：2026-12-22

## 结果

在 Supabase 最近 24 小时的 `function_edge_logs` 中，按 `/functions/v1/activation-gateway` 筛选后只找到 1 条请求：

- 时间：2026-12-22T10:02:11.808Z
- 方法/状态：GET / 405
- 部署标识：`activation-gateway` 旧版本 2
- 日志记录了 `request.headers.cf_connecting_ip` 和 `request.headers.x_real_ip`，两者值一致。
- 该请求的 `x_forwarded_for` 为空。

## 判断

- 观察到 Supabase/Cloudflare 边缘日志确实提供 `cf_connecting_ip`，与当前 v5 优先读取 `cf-connecting-ip` 的实现方向一致。
- 但这条日志属于旧版本 2，且只是 GET 405，不是 v5 的有效 POST 授权验证请求。
- 因此它不能证明 v5 在真实 POST 请求中拿到的 IP 与边缘日志一致，也不能证明 429 限流行为已通过 HTTP 实测。
- 当前没有证据支持把 `x-forwarded-for` 链首当作可信客户端地址；v5 仍只在没有 Cloudflare IP 时使用链尾回退值。

## 下一步验证要求

1. 对 v5 发起正常格式但使用虚构测试密钥的 POST 请求，不使用任何真实授权密钥。
2. 将函数日志中的 `cf_connecting_ip` 与限流记录的带 pepper 指纹关联验证；不记录明文 IP。
3. 用同一虚构密钥+商品组合进行超过每分钟阈值的测试，确认 HTTP 429 与 `Retry-After`。
4. 测试请求体超过 8 KB 时是否返回 413。
5. 确认测试限流记录在窗口过期后按预期清理；不得删除真实用户限流记录。

本核查只读取日志，没有发起请求，也没有改动限流数据。
