package com.aerifvx.admin.cloud;

import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Only verified HTML and static assets are ever served. No executable Android code is downloaded. */
final class AdminRelease {
    static final int SHELL = 2;
    static final String ORIGIN = "https://aerifvx-site.pages.dev";
    static final String CHANNEL = ORIGIN + "/updates/admin/";
    static final int MAX_BYTES = 4 * 1024 * 1024;
    final int version;
    final int minShell;
    final int size;
    final String hash;
    final String json;

    AdminRelease(String text, PublicKey key) throws Exception {
        JSONObject doc = new JSONObject(text);
        json = text;
        version = doc.getInt("version");
        minShell = doc.getInt("minShell");
        size = doc.getInt("size");
        hash = doc.getString("sha256");
        if (version <= 0 || minShell <= 0 || size <= 0 || size > MAX_BYTES || !hash.matches("[0-9a-f]{64}"))
            throw new IOException("Invalid release metadata");
        String payload = "aerifvx-admin-cloud-v1\n" + version + "\n" + minShell + "\n" + hash + "\n" + size + "\n";
        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(key);
        verifier.update(payload.getBytes(StandardCharsets.UTF_8));
        if (!verifier.verify(Base64.getDecoder().decode(doc.getString("signature"))))
            throw new SignatureException("Invalid release signature");
    }

    static PublicKey publicKey(byte[] pem) throws Exception {
        String body = new String(pem, StandardCharsets.US_ASCII)
            .replace("-----BEGIN PUBLIC KEY-----","").replace("-----END PUBLIC KEY-----","").replaceAll("\\s","");
        return KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(body)));
    }

    static byte[] read(InputStream stream, int limit) throws IOException {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        int n;
        while ((n = stream.read(buffer)) != -1) {
            if (data.size() + n > limit) throw new IOException("Size limit exceeded");
            data.write(buffer,0,n);
        }
        return data.toByteArray();
    }

    static byte[] get(String resource, int limit) throws IOException {
        if (!resource.equals("stable.json") && !resource.matches("[0-9a-f]{64}\\.zip"))
            throw new IOException("Unknown release file");
        HttpsURLConnection conn = (HttpsURLConnection) new URL(CHANNEL + resource).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(6000);
        conn.setReadTimeout(10000);
        conn.setUseCaches(false);
        conn.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (conn.getResponseCode() != 200 || conn.getContentLengthLong() > limit)
                throw new IOException("Release unavailable");
            try (InputStream in = conn.getInputStream()) { return read(in, limit); }
        } finally { conn.disconnect(); }
    }

    static Map<String,byte[]> assets(byte[] binary) throws IOException {
        Map<String,byte[]> files = new HashMap<>();
        boolean hasScript = false;
        int remaining = 12 * 1024 * 1024;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(binary))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                String name = entry.getName();
                if (entry.isDirectory() || files.containsKey(name) || files.size() >= 40 ||
                    (!name.equals("index.html") && !name.matches("assets/[A-Za-z0-9_-]+\\.(js|css|svg|png|woff2?)")))
                    throw new IOException("Unexpected asset");
                byte[] content = read(zip, remaining);
                if (content.length == 0) throw new IOException("Empty asset");
                remaining -= content.length;
                files.put(name,content);
                if (name.endsWith(".js")) hasScript = true;
            }
        }
        if (!hasScript || !files.containsKey("index.html")) throw new IOException("Incomplete admin page");
        return files;
    }

    Map<String,byte[]> verify(byte[] bytes) throws Exception {
        if (minShell > SHELL || bytes.length != size) throw new IOException("Incompatible bundle");
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder actual = new StringBuilder(64);
        for (byte b : digest) actual.append(Integer.toHexString((b & 255) | 256).substring(1));
        if (!hash.equals(actual.toString())) throw new SignatureException("Release checksum mismatch");
        return assets(bytes);
    }
}
