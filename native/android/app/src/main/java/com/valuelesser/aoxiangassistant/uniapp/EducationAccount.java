package com.valuelesser.aoxiangassistant.uniapp;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebStorage;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.HttpsURLConnection;

public final class EducationAccount {
    private static final String TOKEN = "https://token.nwpu.edu.cn";
    private static final String ATTEST = "https://uis.nwpu.edu.cn/attest";
    private static final String PORTAL = "https://jwxt.nwpu.edu.cn/student/sso-login";
    private static final String AGENT = "Mozilla/5.0 (Linux; Android 13; M2012K11AC) AppleWebKit/537.36 "
            + "(KHTML, like Gecko) Chrome/108.0.5359.128 Mobile Safari/537.36";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();
    private static final AtomicInteger ATTEMPT = new AtomicInteger();
    private static long lockedUntil;
    private static Challenge challenge;

    private EducationAccount() {}

    public static String status(Context context) {
        JSONObject saved = EducationVault.read(context);
        if (saved == null) return "";
        return json("username", saved.optString("username"), "active", usableToken(saved.optString("token"))).toString();
    }

    public static String entry(Context context, String service) {
        JSONObject saved = EducationVault.read(context);
        String token = saved == null ? "" : saved.optString("token");
        if (!usableToken(token)) return "";
        if ("electricity".equals(service)) return "&idToken=" + Uri.encode(token);
        return "https://uis.nwpu.edu.cn/cas/login?service=" + Uri.encode(PORTAL) + "&idToken=" + Uri.encode(token);
    }

    public static boolean begin(Context context, String username, String password, String installation,
                                ValueCallback<String> callback) {
        return submit(callback, (attempt) -> {
            challenge = null;
            JSONObject saved = EducationVault.read(context);
            if (saved != null && !saved.optString("username").equals(username)) {
                throw new AuthException("请先退出当前教务账号，再登录其他账号。");
            }
            return start(context, username, password, installation, attempt);
        });
    }

    public static boolean renew(Context context, String installation, ValueCallback<String> callback) {
        return submit(callback, (attempt) -> {
            challenge = null;
            JSONObject saved = EducationVault.read(context);
            if (saved == null) throw new AuthException("没有已保存的教务账号，请重新登录。");
            return start(context, saved.optString("username"), saved.optString("password"), installation, attempt);
        });
    }

    public static boolean confirm(Context context, String code, ValueCallback<String> callback) {
        int attempt = ATTEMPT.get();
        WORKER.execute(() -> respond(callback, () -> {
            Challenge current = challenge;
            if (current == null || current.attempt != attempt || attempt != ATTEMPT.get()
                    || System.currentTimeMillis() >= current.expiresAt) {
                challenge = null;
                return json("stage", "expired", "message", "短信验证已超时，请重新登录。");
            }
            if (!code.matches("[0-9]{4,10}")) throw new AuthException("请输入短信验证码。");
            JSONObject verified = request(ATTEST + "/api/guard/securephone/valid", "POST",
                    json("gid", current.gid, "code", code), null, attempt);
            if (!"ok".equalsIgnoreCase(data(verified).optString("result"))) {
                throw new AuthException("短信验证码错误或已失效。");
            }
            challenge = null;
            return complete(context, current.username, current.password, current.installation, current.state, attempt);
        }));
        return true;
    }

    public static boolean cancel() {
        ATTEMPT.incrementAndGet();
        WORKER.execute(() -> challenge = null);
        return true;
    }

    public static boolean clear(Context context, ValueCallback<String> callback) {
        cancel();
        WORKER.execute(() -> {
            if (!EducationVault.clear(context)) {
                deliver(callback, json("stage", "error", "message", "无法清除加密的教务账号。"));
                return;
            }
            MAIN.post(() -> clearBrowser(() -> deliver(callback, json("stage", "cleared"))));
        });
        return true;
    }

    private static JSONObject start(Context context, String username, String password, String installation,
                                    int attempt) throws Exception {
        if (username.isEmpty() || password.isEmpty() || !installation.matches("[a-f0-9]{32}")) {
            throw new AuthException("请输入学号和翱翔门户密码。");
        }
        JSONObject preflight = data(request(TOKEN + "/mfa/detect?username=" + Uri.encode(username)
                + "&deviceId=" + installation + "&password=" + Uri.encode(password), "POST", null, null, attempt));
        String state = preflight.optString("state");
        if (state.isEmpty()) throw new AuthException("账号或密码验证未通过。");
        if (!preflight.optBoolean("need")) return complete(context, username, password, installation, state, attempt);

        JSONObject init = data(request(TOKEN + "/mfa/initByType/securephone?state=" + Uri.encode(state),
                "GET", null, null, attempt));
        String gid = init.optString("gid");
        if (gid.isEmpty()) throw new AuthException("无法初始化短信验证，请使用校方网页登录。");
        JSONObject sent = request(ATTEST + "/api/guard/securephone/send", "POST", json("gid", gid), null, attempt);
        if (!sent.optBoolean("success", true) || sent.optInt("code") == 401 || sent.optInt("code") == 403) {
            throw new AuthException("短信发送失败，请使用校方网页登录。");
        }
        ensureActive(attempt);
        challenge = new Challenge(attempt, username, password, installation, state, gid);
        String phone = init.optString("securePhone");
        String masked = phone.matches("[0-9*+\\s-]{3,30}") && phone.contains("*") ? phone : "";
        return json("stage", "sms", "phone", masked);
    }

    private static JSONObject complete(Context context, String username, String password, String installation,
                                       String state, int attempt) throws Exception {
        JSONObject session = data(request(TOKEN + "/password/passwordLogin?username=" + Uri.encode(username)
                + "&password=" + Uri.encode(password) + "&appId=com.lantu.MobileCampus.nwpu&geo="
                + "&deviceId=" + installation + "&osType=android&clientId=aoxiang-assistant&mfaState=" + Uri.encode(state),
                "POST", null, null, attempt));
        String token = session.optString("idToken");
        if (token.isEmpty()) token = session.optString("userToken");
        if (!usableToken(token) || !request("https://axxt.nwpu.edu.cn/third-api/v1/learn-space/semester/list",
                "GET", null, token, attempt).optBoolean("success")) {
            throw new AuthException("未取得有效统一会话，请使用校方网页登录。");
        }
        ensureActive(attempt);
        boolean saved = EducationVault.save(context, json("username", username, "password", password, "token", token));
        return json("stage", "verified", "saved", saved);
    }

    public static boolean resetBrowser(ValueCallback<String> callback) {
        return MAIN.post(() -> clearBrowser(() -> deliver(callback, json("stage", "cleared"))));
    }

    private static void clearBrowser(Runnable done) {
        try {
            CookieManager cookies = CookieManager.getInstance();
            for (String origin : new String[] {"https://jwxt.nwpu.edu.cn", "https://uis.nwpu.edu.cn",
                    "https://yktapp.nwpu.edu.cn", "https://zizhu.nwpu.edu.cn:8900", "https://hq-bus.nwpu.edu.cn"}) {
                WebStorage.getInstance().deleteOrigin(origin);
            }
            cookies.removeAllCookies(removed -> {
                cookies.flush();
                done.run();
            });
        } catch (RuntimeException error) {
            done.run();
        }
    }

    private static JSONObject request(String url, String method, JSONObject body, String token, int attempt)
            throws Exception {
        ensureActive(attempt);
        if (System.currentTimeMillis() < lockedUntil) throw new AuthException("账号已被锁定，请在校方页面解锁后重试。");
        HttpsURLConnection connection = (HttpsURLConnection) new URL(url).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(15000);
            connection.setRequestMethod(method);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", AGENT);
            if (token != null) connection.setRequestProperty("x-cas-token", token);
            if (body != null) {
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream out = connection.getOutputStream()) { out.write(bytes); }
            }
            int status = connection.getResponseCode();
            if ((status < 200 || status >= 300) && status != 401 && status != 403) {
                throw new AuthException("统一认证请求失败，请使用校方网页登录。");
            }
            JSONObject reply;
            try (InputStream in = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                if (in == null && status >= 400) return json("code", status);
                try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] bytes = new byte[4096];
                    for (int read; (read = in.read(bytes)) != -1; ) {
                        if (out.size() + read > 1000000) throw new AuthException("统一认证响应超出限制。");
                        out.write(bytes, 0, read);
                    }
                    reply = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
                }
            }
            ensureActive(attempt);
            String message = reply.optString("message", reply.optString("msg", reply.optString("error")));
            if (message.matches("(?is).*(用户账号锁定|(?:账号|账户)(?:已被|已)锁定|account has been locked|too many failed login attempts).*")) {
                lockedUntil = System.currentTimeMillis() + 600000;
                throw new AuthException("账号已被锁定，请在校方页面解锁后重试。");
            }
            return status >= 400 ? json("code", status) : reply;
        } finally {
            connection.disconnect();
        }
    }

    private static boolean usableToken(String token) {
        if (token.length() > 4096 || !token.matches("[\\w-]+\\.[\\w-]+\\.[\\w-]+")) return false;
        try {
            byte[] decoded = Base64.decode(token.split("\\.")[1], Base64.URL_SAFE);
            return new JSONObject(new String(decoded, StandardCharsets.UTF_8)).optLong("exp")
                    > System.currentTimeMillis() / 1000 + 60;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void ensureActive(int attempt) throws AuthException {
        if (attempt != ATTEMPT.get()) throw new AuthException("已取消登录。");
    }

    private static JSONObject data(JSONObject reply) {
        JSONObject data = reply.optJSONObject("data");
        return data == null ? new JSONObject() : data;
    }

    private static JSONObject json(Object... values) {
        JSONObject result = new JSONObject();
        try {
            for (int i = 0; i < values.length; i += 2) result.put((String) values[i], values[i + 1]);
            return result;
        } catch (JSONException impossible) {
            throw new IllegalArgumentException(impossible);
        }
    }

    private interface AuthRequest { JSONObject run(int attempt) throws Exception; }
    private interface Request { JSONObject run() throws Exception; }

    private static boolean submit(ValueCallback<String> callback, AuthRequest request) {
        int attempt = ATTEMPT.incrementAndGet();
        WORKER.execute(() -> respond(callback, () -> request.run(attempt)));
        return true;
    }

    private static void respond(ValueCallback<String> callback, Request request) {
        try {
            deliver(callback, request.run());
        } catch (AuthException error) {
            deliver(callback, json("stage", "error", "message", error.getMessage()));
        } catch (Exception ignored) {
            deliver(callback, json("stage", "error", "message", "统一认证请求失败，请使用校方网页登录。"));
        }
    }

    private static void deliver(ValueCallback<String> callback, JSONObject reply) {
        MAIN.post(() -> callback.onReceiveValue(reply.toString()));
    }

    private static final class AuthException extends Exception {
        AuthException(String message) { super(message); }
    }

    private static final class Challenge {
        final int attempt;
        final String username;
        final String password;
        final String installation;
        final String state;
        final String gid;
        final long expiresAt = System.currentTimeMillis() + 300000;

        Challenge(int attempt, String username, String password, String installation, String state, String gid) {
            this.attempt = attempt;
            this.username = username;
            this.password = password;
            this.installation = installation;
            this.state = state;
            this.gid = gid;
        }
    }
}
