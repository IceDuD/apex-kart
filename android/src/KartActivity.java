package io.github.icedud.apexkart.mobile;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import javax.net.ssl.HttpsURLConnection;

// One local, secure WebView origin. No file:// URLs or JavaScript interfaces.
public final class KartActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String VERSION_URL = "https://raw.githubusercontent.com/IceDuD/apex-kart/feature/mobile-controls/downloads/version.json";
    private static final Uri APK_URL = Uri.parse("https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk");
    private static final Uri REPOSITORY_URL = Uri.parse("https://github.com/IceDuD/apex-kart");
    private static final int PICK = 101, SAVE = 102;
    private WebView game;
    private ValueCallback<Uri[]> picker;
    private boolean pickerMultiple;
    private GameExport exports;
    private boolean pageReady;
    private String cutout = "apex-insets:0,0,0,0";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        FrameLayout frame = new FrameLayout(this);
        game = new WebView(this);
        game.setBackgroundColor(0xff0c1328);
        frame.setBackgroundColor(0xff0c1328);
        frame.addView(game, -1, -1);
        if (Build.VERSION.SDK_INT >= 28) {
            // Keep the canvas edge-to-edge. Only web controls need the safe bounds.
            // A 180-degree flip can move the camera without resizing the WebView.
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                DisplayCutout c = insets.getDisplayCutout();
                String next = "apex-insets:" + (c == null ? "0,0,0,0"
                    : c.getSafeInsetTop() + "," + c.getSafeInsetRight() + ","
                    + c.getSafeInsetBottom() + "," + c.getSafeInsetLeft());
                if (!next.equals(cutout)) {
                    cutout = next;
                    if (pageReady) sendInsets();
                }
                return insets;
            });
        }
        setContentView(frame);
        immerse();

        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        // The bundled intro schedules its engine and fly-by on one audio clock.
        // The game's own saved mute setting still decides whether to play.
        settings.setMediaPlaybackRequiresUserGesture(false);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        game.setHapticFeedbackEnabled(false);
        // Suppress WebView's long-press affordances in play. Keep text editing.
        game.setOnLongClickListener(v -> {
            WebView.HitTestResult hit = game.getHitTestResult();
            return hit == null || hit.getType() != WebView.HitTestResult.EDIT_TEXT_TYPE;
        });
        game.setWebViewClient(new LocalClient());
        game.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                String current = view.getUrl();
                if (picker != null || current == null || !isGame(Uri.parse(current))) return false;
                pickerMultiple = params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                picker = cb;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, pickerMultiple)
                    .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"application/json", "text/plain", "application/octet-stream"});
                try { startActivityForResult(pick, PICK); }
                catch (RuntimeException e) { picker = null; pickerMultiple = false; cb.onReceiveValue(null); }
                return true;
            }
        });
        game.loadUrl(ORIGIN + "/index.html?launch=app");
    }

    private static boolean isGame(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
            && "/index.html".equals(uri.getPath());
    }

    private static boolean contentUri(Uri uri) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
            && !uri.getAuthority().isEmpty();
    }

    private static Uri[] selectedFiles(Intent data, boolean multiple) {
        // Some providers return the first item both in data and in ClipData.
        // Reject a malformed batch instead of importing only part of it.
        LinkedHashSet<Uri> files = new LinkedHashSet<>();
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount(); ++i) {
                Uri uri = clip.getItemAt(i).getUri();
                if (!contentUri(uri)) return null;
                files.add(uri);
            }
        }
        Uri single = data.getData();
        if (single != null) {
            if (!contentUri(single)) return null;
            files.add(single);
        }
        if (files.isEmpty() || (!multiple && files.size() != 1)) return null;
        return files.toArray(new Uri[0]);
    }

    private void sendInsets() {
        game.postWebMessage(new WebMessage(cutout), Uri.parse(ORIGIN));
    }

    private final class LocalClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            boolean download = (ORIGIN + "/open-apk").equals(req.getUrl().toString());
            if (download || (ORIGIN + "/open-github").equals(req.getUrl().toString())) {
                // The page and version metadata cannot supply a destination or trigger an install.
                String current = view.getUrl();
                boolean opened = false;
                if (req.isForMainFrame() && "GET".equals(req.getMethod()) && req.hasGesture()
                    && !req.isRedirect() && current != null && isGame(Uri.parse(current))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, download ? APK_URL : REPOSITORY_URL)
                            .addCategory(Intent.CATEGORY_BROWSABLE));
                        opened = true;
                    } catch (RuntimeException ignored) { /* e.g. no browser installed */ }
                }
                if (download) {
                    view.postWebMessage(new WebMessage(opened ? "apex-update:opened" : "apex-update:failed"), Uri.parse(ORIGIN));
                }
                return true;
            }
            return !req.isForMainFrame() || !isGame(req.getUrl());
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri uri = req.getUrl();
            if (!"https".equals(uri.getScheme())) return missing();
            if (!HOST.equals(uri.getAuthority())) {
                if (req.isForMainFrame()) return missing();
                String url = uri.toString();
                if (url.equals("https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js") ||
                    url.equals("https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js") ||
                    (uri.getHost() != null && uri.getHost().endsWith(".peerjs.com"))) return null;
                return missing();
            }
            if ((ORIGIN + "/update.json").equals(uri.toString()) && "GET".equals(req.getMethod())
                && !req.isForMainFrame()) return checkVersion();
            String path = uri.getPath();
            if (!"GET".equals(req.getMethod()) || path == null || path.contains("..") ||
                !(isGame(uri) || path.equals("/native.js") || path.matches("/assets/[a-zA-Z0-9.-]+") ||
                  path.matches("/assets/i18n/(site|race|boards|controls)[.]js")))
                return missing();
            String mime;
            if (path.endsWith(".html")) mime = "text/html";
            else if (path.endsWith(".css")) mime = "text/css";
            else if (path.endsWith(".js")) mime = "application/javascript";
            else if (path.endsWith(".svg")) mime = "image/svg+xml";
            else if (path.endsWith(".png")) mime = "image/png";
            else if (path.endsWith(".webp")) mime = "image/webp";
            else if (path.endsWith(".wav")) mime = "audio/wav";
            else return missing();
            try {
                String encoding = mime.startsWith("image/") || mime.startsWith("audio/") ? null : "UTF-8";
                return new WebResourceResponse(mime, encoding, 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-store"), getAssets().open(path.substring(1)));
            } catch (IOException e) { return missing(); }
        }
        // WebView runs shouldInterceptRequest off the UI thread. Keep the network
        // allowlist for the game intact and expose only a small, non-executable response.
        private WebResourceResponse checkVersion() {
            HttpsURLConnection conn = null;
            try {
                conn = (HttpsURLConnection)new URL(VERSION_URL).openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setRequestProperty("Cache-Control", "no-cache, no-store");
                if (conn.getResponseCode() != 200) return missing();
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                try (InputStream in = conn.getInputStream()) {
                    byte[] chunk = new byte[512];
                    int count;
                    while ((count = in.read(chunk)) != -1) {
                        if (body.size() + count > 1024) return missing();
                        body.write(chunk, 0, count);
                    }
                }
                HashMap<String,String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store");
                headers.put("X-Content-Type-Options", "nosniff");
                return new WebResourceResponse("application/json", "UTF-8", 200, "OK",
                    headers, new ByteArrayInputStream(body.toByteArray()));
            } catch (IOException | RuntimeException e) {
                return missing();
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        private WebResourceResponse missing() {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public void onPageFinished(WebView view, String url) {
            if (!isGame(Uri.parse(url)) || isFinishing() || isDestroyed()) return;
            pageReady = true;
            sendInsets();
            if (exports != null) exports.close();
            WebMessagePort[] channel = view.createWebMessageChannel();
            exports = new GameExport(KartActivity.this, channel[0], SAVE);
            view.postWebMessage(new WebMessage("apex-export", new WebMessagePort[]{channel[1]}), Uri.parse(ORIGIN));
        }
    }

    private void immerse() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immerse();
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        boolean accepted = result == RESULT_OK && data != null;
        if (request == PICK && picker != null) {
            ValueCallback<Uri[]> callback = picker;
            boolean multiple = pickerMultiple;
            picker = null;
            pickerMultiple = false;
            String current = game.getUrl();
            callback.onReceiveValue(accepted && current != null && isGame(Uri.parse(current))
                ? selectedFiles(data, multiple) : null);
        } else if (request == SAVE && exports != null) {
            Uri uri = accepted ? data.getData() : null;
            exports.picked(contentUri(uri) ? uri : null);
        }
    }
    @Override public void onBackPressed() {
        game.evaluateJavascript("window.apexBack?.() === true", result -> {
            if (!"true".equals(result) && !isDestroyed()) moveTaskToBack(true);
        });
    }
    @Override protected void onPause() { game.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); game.onResume(); immerse(); }
    @Override protected void onDestroy() {
        pageReady = false;
        if (picker != null) picker.onReceiveValue(null);
        if (exports != null) exports.close();
        ((FrameLayout)game.getParent()).removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
