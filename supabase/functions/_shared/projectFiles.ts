// The private APK is delivered unchanged. This checks the container, not publisher trust.
export const apkMime = "application/vnd.android.package-archive";
export const isApk = (name: string) => /\.apk$/i.test(name);
type ReadPart = (start: number, end: number) => Promise<Uint8Array>;

export async function apkContainer(size: number, read: ReadPart) {
  if (!Number.isSafeInteger(size) || size < 100 || size > 209715200) return false;
  const view = (part: Uint8Array) => new DataView(part.buffer, part.byteOffset, part.byteLength);
  const tailOffset = Math.max(0, size - 65557);
  const tail = await read(tailOffset, size);
  const eocd = view(tail);
  let pos = tail.length - 22;
  while (pos >= 0 && (eocd.getUint32(pos, true) !== 0x06054b50 ||
    pos + 22 + eocd.getUint16(pos + 20, true) !== tail.length)) pos--;
  if (pos < 0 || eocd.getUint32(pos + 4, true) !== 0) return false;
  const count = eocd.getUint16(pos + 10, true);
  const length = eocd.getUint32(pos + 12, true);
  const offset = eocd.getUint32(pos + 16, true);
  if (!count || count !== eocd.getUint16(pos + 8, true) || length > 12 * 1024 * 1024 ||
    offset < 30 || offset + length !== tailOffset + pos) return false;
  const part = (start: number, end: number) => start >= tailOffset
    ? tail.subarray(start - tailOffset, end - tailOffset) : read(start, end);
  const bytes = await part(offset - 24, offset + length);
  const dir = view(bytes), decoder = new TextDecoder();
  const signingBlock = decoder.decode(bytes.subarray(8, 24)) === "APK Sig Block 42";
  let v1 = false, manifest = -1, cursor = 24;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > bytes.length || dir.getUint32(cursor, true) !== 0x02014b50) return false;
    const nameLength = dir.getUint16(cursor + 28, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    const local = dir.getUint32(cursor + 42, true);
    if (local + 30 + dir.getUint32(cursor + 20, true) > offset) return false;
    if (name === "AndroidManifest.xml") {
      if (manifest !== -1 || !dir.getUint32(cursor + 24, true) || (dir.getUint16(cursor + 8, true) & 1)) return false;
      manifest = local;
    }
    if (/^META-INF\/[^/]+\.(RSA|DSA|EC)$/i.test(name) && dir.getUint32(cursor + 24, true)) v1 = true;
    cursor += 46 + nameLength + dir.getUint16(cursor + 30, true) + dir.getUint16(cursor + 32, true);
  }
  if (manifest < 0 || (!v1 && !signingBlock) || cursor !== bytes.length || manifest + 49 > offset) return false;
  const header = await part(manifest, manifest + 49);
  return view(header).getUint32(0, true) === 0x04034b50 && view(header).getUint16(26, true) === 19 &&
    decoder.decode(header.subarray(30)) === "AndroidManifest.xml";
}

export async function verifyApk(path: string, size: number) {
  // Call only after ownership, storage path and actual object size have been checked.
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const url = Deno.env.get("SUPABASE_URL") + "/storage/v1/object/authenticated/store-project-files/" + path;
  return apkContainer(size, async (start, end) => {
    const range = start + "-" + (end - 1);
    const res = await fetch(url, { headers: { apikey: key, Authorization: "Bearer " + key, Range: "bytes=" + range },
      redirect: "error", signal: AbortSignal.timeout(20000) });
    const partial = res.status === 206 && res.headers.get("content-range") === "bytes " + range + "/" + size;
    if (!partial && !(res.status === 200 && size <= 12582912)) {
      await res.body?.cancel();
      throw new Error("暂时无法读取 APK 目录，请稍后重试。");
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    const slice = partial ? bytes : bytes.subarray(start, end);
    if (slice.length !== end - start) throw new Error("APK 读取不完整。");
    return slice;
  });
}

// Only service_role can enqueue paths, transactionally with a hard delete.
// Keep a job on API errors, drop it on success (including already absent objects).
export async function flushFileCleanup(db: any): Promise<boolean> {
  try {
    const queue = "store_file_cleanup_queue";
    const {data, error} = await db.from(queue).select("storage_path").order("queued_at").limit(50);
    if (error) return false;
    if (!data?.length) return true;
    const paths = data.map((item: {storage_path: string}) => item.storage_path);
    const removed = await db.storage.from("store-project-files").remove(paths);
    if (removed.error) return false;
    const cleared = await db.from(queue).delete().in("storage_path", paths);
    return !cleared.error && paths.length < 50;
  } catch { return false; }
}

export async function deleteProjectFile(db: any, fileId: string, merchantId: string | null) {
  const {data, error} = await db.rpc("purge_store_project_file", {p_file_id: fileId, p_merchant_id: merchantId});
  if (error) throw error;
  if (!data?.removed) return null;
  const pending = !(await flushFileCleanup(db));
  return {success: true, file_id: fileId, source_removed: data.source_removed, cleanup_pending: pending,
    message: pending ? "文件记录已删除，私有存储清理将在后台重试。" : "文件已删除并下架。"};
}
