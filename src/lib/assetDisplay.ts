/** Display-only normalization of legacy USDC & USDG names; IDs and stored data stay intact. */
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
    );
}
