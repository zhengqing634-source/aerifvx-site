// This is source generation only. Never evaluate a customer's program in an Edge Function.
const sdk = "const DEFAULT_ENDPOINT = \"https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway\";\nconst LICENSE_KEY_PATTERN = /^[A-F0-9]{20,80}$/;\n\nasync function validateProductLicense(options = {}) {\n  const productId = String(options.productId || \"\").trim();\n  const licenseKey = String(options.licenseKey || \"\").trim().toUpperCase();\n  const endpoint = String(options.endpoint || DEFAULT_ENDPOINT).trim();\n  const fetchImpl = options.fetchImpl || globalThis.fetch;\n  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.min(Math.max(options.timeoutMs, 1000), 30000) : 8000;\n\n  if (!productId || productId.length > 100) {\n    return { valid: false, code: \"PRODUCT_REQUIRED\", message: \"缺少有效商品编号\" };\n  }\n  if (!LICENSE_KEY_PATTERN.test(licenseKey)) {\n    return { valid: false, code: \"LICENSE_FORMAT_INVALID\", message: \"授权密钥格式无效\" };\n  }\n  if (!/^https:\\/\\//i.test(endpoint) || typeof fetchImpl !== \"function\") {\n    return { valid: false, code: \"SDK_CONFIGURATION_INVALID\", message: \"授权服务配置无效\" };\n  }\n\n  const controller = new AbortController();\n  const timeout = setTimeout(() => controller.abort(), timeoutMs);\n  try {\n    const response = await fetchImpl(endpoint, {\n      method: \"POST\",\n      headers: { \"content-type\": \"application/json\", \"accept\": \"application/json\" },\n      body: JSON.stringify({\n        action: \"validate_product_license\",\n        product_id: productId,\n        license_key: licenseKey\n      }),\n      signal: controller.signal\n    });\n    const payload = await response.json().catch(() => null);\n    if (!payload || typeof payload !== \"object\") {\n      return { valid: false, code: \"INVALID_GATEWAY_RESPONSE\", message: \"授权服务返回了无效响应\" };\n    }\n    const valid = response.ok && payload.valid === true && payload.code === \"LICENSE_VALID\";\n    return {\n      valid,\n      code: String(payload.code || (response.ok ? \"INVALID_GATEWAY_RESPONSE\" : \"GATEWAY_REJECTED\")),\n      message: String(payload.message || (valid ? \"AeRifvX 授权验证通过\" : \"授权验证未通过\")),\n      ...(valid && payload.license ? { license: payload.license } : {})\n    };\n  } catch (error) {\n    return {\n      valid: false,\n      code: controller.signal.aborted ? \"GATEWAY_TIMEOUT\" : \"GATEWAY_UNAVAILABLE\",\n      message: controller.signal.aborted ? \"授权验证超时，请联网后重试\" : \"暂时无法连接 AeRifvX 授权服务\"\n    };\n  } finally {\n    clearTimeout(timeout);\n  }\n}\n\n";

export const runtimeName = /\.(?:mjs|cjs|js|py)$/i;

export function licensedEntry(source:string, productId:string, extension="mjs") {
  if (!/^[\w.-]{1,100}$/.test(productId) || !source.trim() ||
      /\0|AERIFVX_LICENSE_KEY|validateProductLicense|(?:verify|check|validate)_?Licen[cs]e|license_key|activation_key|卡密验证/i.test(source)) return null;
  const shebang = source.match(/^#![^\r\n]*[\r\n]+/)?.[0] || "";
  const body = source.slice(shebang.length);
  if (extension==="py") {
    if ((shebang && !/python3?\b/.test(shebang)) || /from\s+__future__\s+import|coding[:=]/.test(source)) return null;
    return shebang + `# AeRifvX SDK
def _aerifvx_verify():
    import http.client, os, json, re
    key = os.environ.pop("AERIFVX_LICENSE_KEY", "").strip().upper()
    if not re.fullmatch("[A-F0-9]{20,80}", key):
        return False
    request = json.dumps({"action":"validate_product_license", "product_id":${JSON.stringify(productId)}, "license_key":key})
    connection = http.client.HTTPSConnection("pgcveuohlpvygipzbqio.supabase.co", timeout=8)
    try:
        connection.request("POST", "/functions/v1/activation-gateway", request, {"Content-Type":"application/json"})
        response = connection.getresponse()
        if response.status != 200:
            return False
        data = json.loads(response.read(65536))
        return data.get("valid") is True and data.get("code") == "LICENSE_VALID" and data["license"]["product_id"] == ${JSON.stringify(productId)}
    except Exception:
        return False
    finally:
        connection.close()

if not _aerifvx_verify():
    raise SystemExit("AeRifvX: license verification failed")
del _aerifvx_verify
` + body;
  }
  if (!["mjs","js","cjs"].includes(extension) || (shebang && !/\bnode\b/.test(shebang)) ||
      /\b(?:import|export|exports|window|document)\b/.test(source)) return null;
  if (extension==="js" && !shebang && !/\b(?:require\s*\(|process\.)/.test(body)) return null;
  const check = `// AeRifvX SDK
{
${sdk}
const key = globalThis.process.env.AERIFVX_LICENSE_KEY;
delete globalThis.process.env.AERIFVX_LICENSE_KEY;
const result = await validateProductLicense({productId:${JSON.stringify(productId)},licenseKey:key});
if (!result.valid || result.license?.product_id !== ${JSON.stringify(productId)}) throw new Error("AeRifvX: license verification failed");
}
`;
  if (extension==="mjs") return shebang + check + body;
  return shebang + "(async () => {\n" + check + "return (async () => {\n" + body +
    "\n})();\n})().catch(error => { console.error(error); process.exitCode = 1; });\n";
}

export async function prepareRuntime(db:any, productId:string, path:string, name:string, size:number, sources?:{name:string;text:string}[]) {
  const pending = {storage_path:path, file_size:size, status:"pending_sdk"};
  if (!runtimeName.test(name) || !Number.isSafeInteger(size) || size<1 || size>1048576) return pending;
  const bucket=db.storage.from("store-project-files");
  const {data,error}=await bucket.download(path);
  if(error || !data || data.size!==size) throw new Error("无法核实运行文件内容");
  let source:string;
  try { source=new TextDecoder("utf-8",{fatal:true}).decode(await data.arrayBuffer()); }
  catch { return pending; }
  if (sources && !sources.some(f=>f.name.split("/").pop()===name && f.text===source)) return pending;
  const extension=name.slice(name.lastIndexOf(".")+1).toLowerCase();
  const output=licensedEntry(source,productId,extension);
  if(!output) return pending;
  const bytes=new TextEncoder().encode(output);
  const target="licensed-runtime/"+crypto.randomUUID()+"."+extension;
  const upload=await bucket.upload(target,bytes,{contentType:"application/octet-stream",upsert:false});
  if(upload.error) throw new Error("授权版保存失败，未开放下载");
  return {storage_path:target,file_size:bytes.length,status:"active"};
}
