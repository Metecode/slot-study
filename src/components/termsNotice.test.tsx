import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { TermsNotice } from "./TermsNotice";

/* ------------------------------------------------------------------ */
/* Kabul notu — metin, bağlantılar ve onay kutusunun olmaması           */
/* ------------------------------------------------------------------ */

const flags = vi.hoisted(() => ({ native: false }));

vi.mock("../platform", () => ({
  platformFeatures: {
    get sameOriginPages() {
      return !flags.native;
    },
  },
}));

function render(locale: "tr" | "en", native: boolean) {
  flags.native = native;
  const html = renderToStaticMarkup(<TermsNotice locale={locale} />);
  return {
    html,
    text: html.replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'"),
    links: [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
  };
}

describe("TermsNotice", () => {
  it("Türkçe metin ve sitedeki Türkçe sayfalar", () => {
    const { text, links } = render("tr", false);
    expect(text).toBe(
      "Devam ederek Kullanım Koşulları'nı kabul etmiş olursun. Verilerinin nasıl işlendiği Gizlilik Politikası'nda.",
    );
    expect(links).toEqual(["/terms", "/privacy"]);
  });

  it("İngilizce metin ve sitedeki İngilizce sayfalar", () => {
    const { text, links } = render("en", false);
    expect(text).toBe(
      "By continuing you agree to the Terms of Use. See the Privacy Policy for how your data is processed.",
    );
    expect(links).toEqual(["/terms/en", "/privacy/en"]);
  });

  it("native'de canlı siteye, yeni pencerede (Capacitor sistem tarayıcısına verir)", () => {
    const { html, links } = render("tr", true);
    expect(links).toEqual(["https://slot.meteucar.com/terms", "https://slot.meteucar.com/privacy"]);
    expect(html.split('target="_blank"')).toHaveLength(3);
  });

  it("onay kutusu yok", () => {
    expect(render("tr", false).html).not.toContain("<input");
  });
});
