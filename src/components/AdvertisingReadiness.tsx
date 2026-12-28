import { useState } from "react";
import { ADSENSE_PUBLISHER_ID, isAdEligible } from "@/lib/advertising";

/** Owner-only preparation. No third-party scripts or ads load from this preview. */
export function AdvertisingReadiness() {
  const [preview, setPreview] = useState(false);
  const [paid, setPaid] = useState(false);
  const eligible = isAdEligible(paid ? {
    plan: "plus", status: "active", mode: "live", current_period_end: null,
  } : null, true);

  return (
    <section className="ev-panel" aria-labelledby="ev-ad-heading">
      <div className="ev-row ev-row-between">
        <h2 id="ev-ad-heading">Free-plan advertising</h2>
        <span className="ev-badge ev-off">Not earning yet</span>
      </div>
      <p className="ev-muted">Ad placement is being prepared for Free users only. Plus, Family and Pro stay ad-free. No live ads or advertising tracking are enabled.</p>
      <p className="ev-notice">Publisher ID saved: {ADSENSE_PUBLISHER_ID}. The AdSense verification tag and ads.txt are prepared. Publish EVENORA before asking Google to verify the site. This does not mean Google has approved it.</p>
      <ol className="ev-ad-checklist">
        <li>Use your existing Google AdSense account and confirm your payout details there.</li>
        <li>Add evenora-life-atlas.lovable.app in AdSense Sites and confirm it is marked Ready.</li>
        <li>In AdSense site setup, choose the Meta tag verification method, verify the published site, and request review if needed.</li>
        <li>Provide a display-ad unit code with data-ad-slot. The account script you supplied does not contain an ad-unit ID.</li>
        <li>Set up AdSense Privacy &amp; messaging and review the privacy policy before enabling ads.</li>
        <li>Test a real ad placement. Actual earnings are reported by AdSense, not Paystack.</li>
      </ol>
      <p className="ev-muted">Your Google AdSense publisher ID is configured for site verification only. EVENORA’s site approval and live ad delivery have not been verified. Approval and earnings are not guaranteed. Private life records must not be supplied as ad-targeting data.</p>
      <div className="ev-row" style={{ marginTop: 14 }}>
        <button className="ev-secondary" aria-expanded={preview} onClick={() => setPreview(!preview)}>
          {preview ? "Hide placement preview" : "Preview ad placement"}
        </button>
        <a className="ev-inline-link" href="https://support.google.com/adsense/answer/7584263?hl=en" target="_blank" rel="noopener noreferrer">AdSense setup guide</a>
      </div>
      {preview && (
        <div className="ev-ad-preview">
          <p className="ev-tiny">Owner preview only — not a live ad and does not earn money.</p>
          <div className="ev-segment" role="group" aria-label="Ad placement preview plan">
            <button className={!paid ? "ev-active" : ""} onClick={() => setPaid(false)}>Free user</button>
            <button className={paid ? "ev-active" : ""} onClick={() => setPaid(true)}>Paid user</button>
          </div>
          {eligible ? (
            <div className="ev-ad-placeholder" role="region" aria-label="Advertisement placement preview">
              <span className="ev-eyebrow">ADVERTISEMENT · PREVIEW</span>
              <p className="ev-muted">A clearly labelled banner would appear below workspace records, away from record controls.</p>
            </div>
          ) : <p className="ev-notice">Paid users see no advertisement placement.</p>}
        </div>
      )}
    </section>
  );
}