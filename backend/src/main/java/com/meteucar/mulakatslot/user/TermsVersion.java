package com.meteucar.mulakatslot.user;

/**
 * Yürürlükteki kullanım koşullarının sürümü: /terms sayfasındaki yürürlük
 * tarihi. Koşullar değişince sayfadaki tarihle birlikte değişir;
 * frontend'deki {@code src/termsSync.test.ts} ikisini karşılaştırır.
 */
public final class TermsVersion {

    public static final String CURRENT = "2026-12-15";

    private TermsVersion() {
    }
}
