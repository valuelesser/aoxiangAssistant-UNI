package com.valuelesser.aoxiangassistant.uniapp;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class EducationVault {
    private static final String STORE = "education-account";
    private static final String RECORD = "verified-account";
    private static final String ALIAS = "aoxiang.education.account.v1";
    private static JSONObject memory;

    private EducationVault() {}

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    private static KeyStore keyStore() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        return store;
    }

    static synchronized JSONObject read(Context context) {
        if (memory != null) return memory;
        String saved = preferences(context).getString(RECORD, "");
        if (saved.isEmpty()) return null;
        try {
            String[] parts = saved.split("\\.", -1);
            if (parts.length != 3 || !parts[0].equals("1")) return null;
            SecretKey key = (SecretKey) keyStore().getKey(ALIAS, null);
            if (key == null) return null;
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(parts[1], Base64.NO_WRAP)));
            JSONObject account = new JSONObject(new String(cipher.doFinal(Base64.decode(parts[2], Base64.NO_WRAP)),
                    StandardCharsets.UTF_8));
            if (account.optString("username").isEmpty() || account.optString("password").isEmpty()
                    || account.optString("token").isEmpty()) return null;
            memory = account;
            return account;
        } catch (Exception ignored) {
            return null;
        }
    }

    static synchronized boolean save(Context context, JSONObject account) {
        memory = account;
        try {
            SecretKey key = (SecretKey) keyStore().getKey(ALIAS, null);
            if (key == null) {
                KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                        .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
                key = generator.generateKey();
            }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] encrypted = cipher.doFinal(account.toString().getBytes(StandardCharsets.UTF_8));
            String record = "1." + Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + "."
                    + Base64.encodeToString(encrypted, Base64.NO_WRAP);
            return preferences(context).edit().putString(RECORD, record).commit();
        } catch (Exception ignored) {
            return false;
        }
    }

    static synchronized boolean clear(Context context) {
        memory = null;
        if (!preferences(context).edit().remove(RECORD).commit()) return false;
        try {
            keyStore().deleteEntry(ALIAS);
        } catch (Exception ignored) {
            // No ciphertext remains after the preferences commit.
        }
        return true;
    }
}
