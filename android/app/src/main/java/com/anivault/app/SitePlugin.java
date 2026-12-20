package com.anivault.app;

import android.annotation.SuppressLint;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayDeque;
import org.json.JSONObject;

/**
 * The site's host only answers browsers, so account requests run inside a page of the site, in a web view nobody sees.
 * The Windows app does the same in electron/main.cjs. Everything here runs on the main thread, one request at a time.
 */
@CapacitorPlugin(name = "Site")
public class SitePlugin extends Plugin {

    private static final String PAGE = "https://anivalut.free.nf/bridge.html";
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<PluginCall> waiting = new ArrayDeque<>();
    private WebView view;
    private PluginCall current;
    private int tries, run;
    private final Runnable close = this::drop;

    @PluginMethod
    public void remote(PluginCall call) {
        String action = call.getString("action", ""), body = call.getString("body");
        if (body == null || !action.matches("[a-z]+")) { call.reject("refused"); return; }
        main.post(() -> { waiting.add(call); if (current == null) next(); });
    }

    private void next() {
        current = waiting.poll();
        run++;
        tries = 0;
        main.removeCallbacks(close);
        if (current == null) { main.postDelayed(close, 60000); return; }
        if (view != null) send(run); else open(run);
    }

    private void finish(int status, String text) {
        PluginCall c = current;
        if (text == null) { drop(); c.reject("site unreachable"); }
        else c.resolve(new JSObject().put("status", status).put("text", text));
        next();
    }

    private void drop() { if (view != null) { view.destroy(); view = null; } }

    /** Loads the page afresh. The address is new each time, because a stored error page would hide the real one. */
    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    private void open(int id) {
        drop();
        if (tries++ == 3) { finish(0, null); return; }
        if (tries == 2) CookieManager.getInstance().setCookie(PAGE, "__test=; Max-Age=0; Path=/");
        WebView v = view = new WebView(getContext());
        v.getSettings().setJavaScriptEnabled(true);
        v.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
        v.getSettings().setAllowFileAccess(false);
        v.setWebViewClient(new WebViewClient());
        v.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void done(int request, int status, String text) {
                main.post(() -> {
                    if (request != run || current == null || view != v) return;
                    if (text != null && text.trim().startsWith("{")) finish(status, text); else open(request); // the host wants to check the browser again
                });
            }
        }, "AniVaultApp");
        v.loadUrl(PAGE + "?t=" + System.currentTimeMillis());
        ready(id, v, SystemClock.uptimeMillis() + 20000);
    }

    private void ready(int id, WebView v, long until) {
        main.postDelayed(() -> {
            if (id != run || view != v || current == null) return;
            String at = v.getUrl();
            if (at != null && at.startsWith(PAGE)) {
                v.evaluateJavascript("document.documentElement.dataset.page === 'anivault-bridge'", yes -> {
                    if (id != run || view != v || current == null) return;
                    if ("true".equals(yes)) send(id); else again(id, v, until);
                });
            } else if (at != null && v.getProgress() == 100 && !at.equals("about:blank")) open(id); // sent to the host's error page
            else again(id, v, until);
        }, 250);
    }

    private void again(int id, WebView v, long until) { if (SystemClock.uptimeMillis() > until) open(id); else ready(id, v, until); }

    private void send(int id) {
        WebView v = view;
        v.evaluateJavascript("fetch('/api/index.php?a=" + current.getString("action") + "', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: "
            + JSONObject.quote(current.getString("body")) + " }).then(async r => AniVaultApp.done(" + id + ", r.status, await r.text()), () => AniVaultApp.done(" + id + ", 0, ''))", null);
        main.postDelayed(() -> { if (id == run && view == v && current != null) open(id); }, 25000);
    }

    @Override
    protected void handleOnDestroy() { main.removeCallbacksAndMessages(null); main.post(this::drop); }
}
