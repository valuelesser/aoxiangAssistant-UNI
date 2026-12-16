package com.valuelesser.aoxiangassistant.uniapp;

import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;
import java.util.UUID;

public final class PortalWebView {
    private static final Handler MAIN_THREAD = new Handler(Looper.getMainLooper());

    private PortalWebView() {}

    public static boolean evaluate(WebView webView, String script, ValueCallback<String> callback) {
        return MAIN_THREAD.post(() -> {
            try {
                webView.evaluateJavascript(script, callback);
            } catch (RuntimeException error) {
                callback.onReceiveValue(null);
            }
        });
    }

    public static String installationId() {
        return UUID.randomUUID().toString().replace("-", "");
    }

    public static boolean captureBusHandoff(WebView webView, ValueCallback<Boolean> callback) {
        return MAIN_THREAD.post(() -> {
            boolean installed = false;
            try {
                if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                    WebViewCompat.addDocumentStartJavaScript(webView,
                            "if (window.top === window) window.__aoxiangBusEntryHash = location.hash;",
                            Collections.singleton("https://hq-bus.nwpu.edu.cn"));
                    installed = true;
                }
            } catch (RuntimeException ignored) {
                // The live page can still provide its hash on older WebViews.
            } finally {
                callback.onReceiveValue(installed);
            }
        });
    }

    public static boolean saveSession() {
        return MAIN_THREAD.post(() -> CookieManager.getInstance().flush());
    }
}
