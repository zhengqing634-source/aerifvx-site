package com.aerifvx.admin.cloud;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

public final class MainActivity extends Activity {
    private static final String HOME = AdminRelease.ORIGIN + "/admin/";
    private static final int PICK = 31;
    private static final int BG = 0xff090d16;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean checking = new AtomicBoolean();
    private WebView web;
    private FrameLayout content;
    private ReleaseStore releases;
    private ValueCallback<Uri[]> chooser;
    private long checkedAt;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        content = new FrameLayout(this);
        content.setBackgroundColor(BG);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            content.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(edges.left,edges.top,edges.right,edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(content);
        startPage(true);
    }

    private boolean closed() { return isFinishing() || isDestroyed(); }

    private void startPage(boolean trial) {
        worker.execute(() -> {
            try {
                if (releases == null) releases = new ReleaseStore(this);
                Map<String,byte[]> assets = releases.launch(trial);
                runOnUiThread(() -> { if (!closed()) showPage(assets); });
            } catch (Exception problem) {
                runOnUiThread(() -> {
                    if (closed()) return;
                    new AlertDialog.Builder(this).setTitle("管理页面加载失败")
                        .setMessage("请重试或重新安装完整的管理中心。")
                        .setPositiveButton("重试", (d,which) -> startPage(false))
                        .setNegativeButton("退出",(d,which) -> finish()).show();
                });
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void showPage(Map<String,byte[]> assets) {
        if (web != null) {
            content.removeView(web);
            web.stopLoading();
            web.destroy();
        }
        final WebView view = new WebView(this);
        web = view;
        view.setBackgroundColor(BG);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSafeBrowsingEnabled(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!AdminRelease.ORIGIN.equals(uri.getScheme()+"://"+uri.getAuthority())) return null;
                String path = uri.getEncodedPath();
                String file = "/admin/".equals(path) ? "index.html" :
                    path != null && path.startsWith("/admin/assets/") ? path.substring(7) : "";
                byte[] bytes = assets.get(file);
                if (bytes == null || !"GET".equals(request.getMethod()))
                    return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
                String mime = file.endsWith(".js") ? "application/javascript" :
                    file.endsWith(".css") ? "text/css" : file.endsWith(".svg") ? "image/svg+xml" :
                    file.endsWith(".png") ? "image/png" : file.endsWith(".woff2") ? "font/woff2" :
                    file.endsWith(".woff") ? "font/woff" : "text/html";
                Map<String,String> headers = new HashMap<>();
                headers.put("Cache-Control","no-store");
                headers.put("X-Content-Type-Options","nosniff");
                headers.put("X-Frame-Options","DENY");
                return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,new ByteArrayInputStream(bytes));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;
                Uri uri = req.getUrl();
                String url = uri.toString();
                if (url.equals(HOME) || url.startsWith(HOME + "#")) return false;
                if (url.equals(HOME + "check-update")) {
                    if (req.hasGesture()) checkUpdates(true);
                    return true;
                }
                if (req.hasGesture() && "https".equals(uri.getScheme()) && uri.getHost()!=null) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch (ActivityNotFoundException ignored) { toast("未找到可用浏览器"); }
                }
                return true;
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> reply, FileChooserParams params) {
                if (v!=web || v.getUrl()==null || !v.getUrl().startsWith(HOME)) return false;
                sendFiles(null);
                chooser=reply;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                // Some Android providers report an APK as a ZIP or generic binary.
                // Keep those visible. The server verifies the container after upload.
                try { startActivityForResult(pick,PICK); }
                catch (ActivityNotFoundException ignored) { sendFiles(null); toast("未找到系统文件选择器"); }
                return true;
            }
        });
        content.addView(view,new FrameLayout.LayoutParams(-1,-1));
        view.loadUrl(HOME);
        view.postDelayed(() -> awaitPage(view,0),250);
    }

    private void awaitPage(WebView view, int attempt) {
        if (closed() || view != web) return;
        view.evaluateJavascript("document.documentElement.dataset.adminReady==='1' && !!document.querySelector('#root > *')", ok -> {
            if (closed() || view != web) return;
            if ("true".equals(ok)) {
                releases.ready();
                checkUpdates(false);
            } else if (attempt < 48) {
                view.postDelayed(() -> awaitPage(view,attempt+1),250);
            } else if (releases.rollback()) {
                toast("更新启动异常，已恢复原版本");
                startPage(false);
            } else {
                new AlertDialog.Builder(this).setTitle("管理中心未能启动")
                    .setMessage("请更新 Android 系统 WebView 后重试。")
                    .setPositiveButton("重试",(d,n)->startPage(false)).setNegativeButton("关闭",(d,n)->finish()).show();
            }
        });
    }

    private void status(String message) {
        if (web==null || closed()) return;
        web.evaluateJavascript("window.adminReleaseText="+JSONObject.quote(message)+
            ";window.dispatchEvent(new Event('admin-release-status'))",null);
    }

    private void checkUpdates(boolean manual) {
        if (releases==null || web==null || closed()) return;
        if (manual && releases.staged()) { offerRestart(); return; }
        if (!checking.compareAndSet(false,true)) return;
        checkedAt=SystemClock.elapsedRealtime();
        status("正在检查云端版本…");
        worker.execute(() -> {
            String result;
            try { result = releases.check(); }
            catch (Exception failed) { result = "暂时无法检查更新，继续使用当前版本"; }
            final String message=result;
            runOnUiThread(() -> {
                checking.set(false);
                if (closed()) return;
                status(message);
                if (manual && releases.staged()) offerRestart();
            });
        });
    }

    private void offerRestart() {
        new AlertDialog.Builder(this).setTitle("管理页面更新已就绪")
            .setMessage("立即更新将重新打开管理中心，请先完成正在处理的审核。")
            .setPositiveButton("立即更新",(d,n)->startPage(true))
            .setNegativeButton("下次启动",null).show();
    }

    private void toast(String message) { Toast.makeText(this,message,Toast.LENGTH_SHORT).show(); }
    private void sendFiles(Uri[] uris) {
        ValueCallback<Uri[]> reply=chooser;
        chooser=null;
        if (reply!=null) reply.onReceiveValue(uris);
    }

    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if (requestCode!=PICK || chooser==null) return;
        Set<Uri> uris = new LinkedHashSet<>();
        if (data!=null && resultCode==RESULT_OK) {
            if (data.getData()!=null) uris.add(data.getData());
            ClipData items=data.getClipData();
            if (items!=null) for(int i=0;i<items.getItemCount();i++) {
                Uri uri=items.getItemAt(i).getUri();
                if (uri!=null) uris.add(uri);
            }
        }
        uris.removeIf(uri -> !"content".equals(uri.getScheme()));
        sendFiles(uris.isEmpty()?null:uris.toArray(new Uri[0]));
    }

    @Override protected void onResume() {
        super.onResume();
        if (web!=null) web.onResume();
        if (checkedAt>0 && SystemClock.elapsedRealtime()-checkedAt>6*3600000L) checkUpdates(false);
    }
    @Override protected void onPause() {
        if (web!=null) web.onPause();
        super.onPause();
    }
    @Override public void onBackPressed() {
        if (web!=null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        sendFiles(null);
        if (web!=null) { content.removeView(web); web.destroy(); web=null; }
        worker.shutdownNow();
        super.onDestroy();
    }
}
