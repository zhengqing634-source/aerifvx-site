package com.aerifvx.admin.cloud;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.PublicKey;
import java.util.Map;

final class ReleaseStore {
    private final Context context;
    private final SharedPreferences preferences;
    private final PublicKey key;
    private final int bundled;
    private AdminRelease trial;
    private volatile int current;

    ReleaseStore(Context ctx) throws Exception {
        context = ctx.getApplicationContext();
        preferences = context.getSharedPreferences("admin-web", Context.MODE_PRIVATE);
        key = AdminRelease.publicKey(asset("release-public.pem"));
        bundled = Integer.parseInt(new String(asset("webVersion"),StandardCharsets.UTF_8).trim());
        current = bundled;
    }

    private byte[] asset(String name) throws IOException {
        try (InputStream in = context.getAssets().open(name)) { return AdminRelease.read(in, AdminRelease.MAX_BYTES); }
    }

    private File path(AdminRelease release) {
        return new File(context.getNoBackupFilesDir(), "web-" + release.hash + ".zip");
    }

    private AdminRelease saved(String slot) {
        String text = preferences.getString(slot, null);
        if (text == null) return null;
        try {
            AdminRelease release = new AdminRelease(text,key);
            return release.version > bundled && release.minShell <= AdminRelease.SHELL ? release : null;
        } catch (Exception invalid) { return null; }
    }

    private Map<String,byte[]> open(AdminRelease item) throws Exception {
        try (FileInputStream in = new FileInputStream(path(item))) {
            return item.verify(AdminRelease.read(in, item.size));
        }
    }

    // Install only on a fresh page. A failed trial always retains the previous working release.
    synchronized Map<String,byte[]> launch(boolean allowTrial) throws IOException {
        AdminRelease active = saved("active");
        current = bundled;
        trial = null;
        AdminRelease pending = saved("pending");
        if (allowTrial && pending != null && pending.version > (active == null ? bundled : active.version)) {
            if (!pending.hash.equals(preferences.getString("starting",""))) {
                try {
                    Map<String,byte[]> assets = open(pending);
                    if (preferences.edit().putString("starting",pending.hash).commit()) {
                        trial = pending;
                        current = pending.version;
                        return assets;
                    }
                } catch (Exception invalid) { /* Fall through to the known good release. */ }
            }
            discard(pending);
        }
        if (active != null) {
            try {
                Map<String,byte[]> assets = open(active);
                current = active.version;
                return assets;
            } catch (Exception invalid) { preferences.edit().remove("active").apply(); }
        }
        return AdminRelease.assets(asset("admin.zip"));
    }

    private void discard(AdminRelease item) {
        preferences.edit().remove("pending").remove("starting").putString("rejected",item.hash).commit();
        path(item).delete();
        trial = null;
    }

    synchronized boolean rollback() {
        if (trial == null) return false;
        discard(trial);
        return true;
    }

    synchronized void ready() {
        if (trial == null) return;
        AdminRelease old = saved("active");
        if (preferences.edit().putString("active",trial.json).remove("starting").remove("pending").commit()) {
            if (old != null && !old.hash.equals(trial.hash)) path(old).delete();
            trial = null;
        }
    }

    boolean staged() {
        AdminRelease pending = saved("pending");
        return pending != null && pending.version > current && path(pending).isFile();
    }

    String check() throws Exception {
        if (staged()) return "更新已就绪，下次启动生效";
        String json = new String(AdminRelease.get("stable.json", 16384), StandardCharsets.UTF_8);
        AdminRelease next = new AdminRelease(json,key);
        if (next.version <= current) return "已是最新版本";
        if (next.minShell > AdminRelease.SHELL) return "新功能需要升级安装包";
        if (next.hash.equals(preferences.getString("rejected",""))) return "更新未通过启动检查，保留原版本";
        byte[] zip = AdminRelease.get(next.hash + ".zip",next.size);
        next.verify(zip);
        File tmp = File.createTempFile("update", ".part", context.getNoBackupFilesDir());
        try {
            try (FileOutputStream stream = new FileOutputStream(tmp)) {
                stream.write(zip);
                stream.getFD().sync();
            }
            if (!tmp.renameTo(path(next)) || !preferences.edit().putString("pending",json).commit())
                throw new IOException("Staging failed");
        } finally { tmp.delete(); }
        return "更新已就绪，下次启动生效";
    }
}
