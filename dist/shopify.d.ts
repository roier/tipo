import { GeneratedBatchFallbackOutput, GeneratedFallbackOutput, GeneratedShopifyLiquidOutput, ParsedFontMetrics, ShopifyLiquidOptions } from './types.js';
/**
 * Generates a ready-to-render Shopify Liquid font snippet (`snippets/tipo-fonts.liquid`)
 * with `{{ 'file.woff2' | asset_url }}` preloads, inline `<style>` `@font-face` +
 * Tipo fallback overrides (`size-adjust`, `ascent-override`, `descent-override`,
 * `line-gap-override`), and `:root` CSS variables.
 */
export declare function generateShopifyLiquidSnippet(input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput, options?: ShopifyLiquidOptions): GeneratedShopifyLiquidOutput;
