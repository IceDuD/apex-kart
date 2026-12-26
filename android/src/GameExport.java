package io.github.icedud.apexkart.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import java.io.IOException;
import java.io.OutputStream;

// Only write to a destination chosen by the player. Keep bytes off the UI
// thread and apply backpressure: at most one 96 KiB chunk is in flight.
final class GameExport {
    private final Activity owner;
    private final WebMessagePort port;
    private final HandlerThread io = new HandlerThread("save-replay");
    private final Handler worker;
    private volatile boolean closed;
    private boolean waiting;
    private OutputStream stream;
    private long remaining;
    GameExport(Activity activity, WebMessagePort channel, int request) {
        owner = activity;
        port = channel;
        io.start();
        worker = new Handler(io.getLooper());
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort p, WebMessage message) {
                String data = message.getData();
                if (closed || data == null || waiting) return;
                if (data.startsWith("file:") && stream == null) {
                    String[] spec = data.split(":", 3);
                    if (spec.length != 3 || !spec[1].matches("[0-9]{1,9}") ||
                        !spec[2].matches("[^\\\\/\\p{Cntrl}]{1,180}\\.(json|mp4|webm)")) {
                        reply("error"); return;
                    }
                    remaining = Long.parseLong(spec[1]);
                    String mime = data.endsWith(".json") ? "application/json" :
                                  data.endsWith(".mp4") ? "video/mp4" : "video/webm";
                    waiting = true;
                    owner.runOnUiThread(() -> {
                        if (closed) return;
                        try {
                            owner.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
                            .putExtra(Intent.EXTRA_TITLE, spec[2]), request);
                        } catch (RuntimeException e) {
                            worker.post(() -> { waiting = false; reply("error"); });
                        }
                    });
                } else if (stream != null) {
                    try {
                        if (data.equals("end") && remaining == 0) {
                            stream.close();
                            stream = null;
                            reply("done");
                            return;
                        }
                        if (!data.startsWith("data:") || data.length() > 131077) throw new IOException();
                        byte[] bytes = Base64.decode(data.substring(5), Base64.NO_WRAP);
                        if (bytes.length == 0 || bytes.length > remaining) throw new IOException();
                        stream.write(bytes);
                        remaining -= bytes.length;
                        reply("next");
                    } catch (IOException | RuntimeException e) { abort(); reply("error"); }
                }
            }
        }, worker);
    }
    void picked(Uri uri) {
        worker.post(() -> {
            if (!waiting || closed) return;
            waiting = false;
            if (uri == null) { reply("cancel"); return; }
            try {
                stream = owner.getContentResolver().openOutputStream(uri, "w");
                reply(stream != null ? "next" : "error");
            } catch (IOException | RuntimeException e) { reply("error"); }
        });
    }
    private void reply(String text) {
        owner.runOnUiThread(() -> { if (!closed) port.postMessage(new WebMessage(text)); });
    }
    private void abort() {
        if (stream != null) {
            try { stream.close(); } catch (IOException ignored) {}
            stream = null;
        }
    }
    void close() {
        closed = true;
        port.close();
        worker.post(this::abort);
        io.quitSafely();
    }
}
