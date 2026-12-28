/** Display-only normalization of legacy names, verbose fund titles, and Latin tickers; IDs and stored data stay intact. */
export function displayAccountName(name: string): string {
  if (!name) return "";
  return name
    .replace(
      /(?:گلوبال[\s‌]+دلار|دلار[\s‌]+گلوبال|global[\s_-]+dollar|dollar[\s_-]+global)(?:\s*\(\s*USDG\s*\))?|\bUSDG\b|\bGlobal\s+Dollar\b|\bDollar\s+Global\b|یو[\s‌]*اس[\s‌]*دی[\s‌]*جی/gi,
      "دلار جهانی",
    )
    .replace(
      /\bUSD\s+Coin\b|\bUSDC\b|یو[\s‌]*اس[\s‌]*دی[\s‌]*سی/gi,
      "یو اس دی کوین",
    )
    .replace(
      /(?:تتر[\s‌]*گلد|tether[\s_-]+gold)\s*\(\s*XAUT\s*\)|\s*\(\s*XAUT\s*\)/gi,
      (match) => (match.trim().startsWith("(") ? "" : "تتر گلد"),
    )
    .replace(
      /(?:پکس[\s‌]*گلد|pax[\s_-]+gold)\s*\(\s*PAXG\s*\)|\s*\(\s*PAXG\s*\)/gi,
      (match) => (match.trim().startsWith("(") ? "" : "پکس گلد"),
    )
    .replace(/\b(?:tether[\s_-]+gold|XAUT)\b/gi, "تتر گلد")
    .replace(/\b(?:pax[\s_-]+gold|PAXG)\b/gi, "پکس گلد")
    // Shorten verbose supplementary retirement fund names everywhere (e.g. transfers & pickers).
    .replace(/صندوق\s+بازنشستگی\s+تکمیلی\s+آتیه\s+مفید(?:\s*\(\s*آتیه\s+مفید\s*\))?/g, "صندوق آتیه مفید")
    .replace(/صندوق\s+بازنشستگی\s+تکمیلی\s+/g, "صندوق ")
    // Strip trailing ASCII/Latin ticker codes in parentheses (e.g. «انویدیا اندو (NVDAON)» → «انویدیا اندو»).
    .replace(/\s*\(\s*[A-Za-z][A-Za-z0-9.\-]{0,14}\s*\)(?=\s*(?:[-–—]|$))/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
