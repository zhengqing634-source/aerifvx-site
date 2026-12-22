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

## v5 真实 HTTP 验证结果（2026-12-22）

GitHub Actions run [51040171671](https://github.com/zhengqing634-source/aerifvx-site/actions/runs/51040171671) 对公开网关执行了安全 smoke test，使用每次随机生成的虚构授权密钥和唯一商品编号：

- 同一虚构密钥前 10 次请求均返回 `404 LICENSE_NOT_FOUND`，证明请求通过来源识别与限流计数后进入正常授权查询路径。
- 第 11 次请求返回 HTTP `429`，响应代码 `RATE_LIMITED`，且 `Retry-After: 60`。
- 超过 8 KB 的 POST 请求返回 HTTP `413`。
- Supabase v5 Edge Logs 记录了 POST 429 和 POST 413；请求日志有 `cf_connecting_ip`，`x_forwarded_for` 为空。
- 工作流在 UTC 分钟窗口开始后运行，避免固定分钟窗口边界造成测试请求被分到两个窗口。

首次测试 run 51039923021 曾在第 11 次返回 404，排查确认请求跨越了数据库分钟窗口边界；已修正工作流等待逻辑，最新 run 51040171671 全部通过。

## 尚未覆盖

- 旧 `validate_project` 项目凭证路径的独立 HTTP 测试。
- 每 IP 60 次/分钟上限的独立压力测试。
- 使用受控测试授权记录覆盖真实有效、撤销、未开始和过期状态；本次没有使用或读取任何真实用户授权密钥。
- 限流记录的自然过期清理行为（当前 RPC 每次调用清理两天前窗口）。

本轮测试使用随机虚构密钥，不修改真实授权、订单或商品数据。
