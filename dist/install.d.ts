import { GeneratedBatchFallbackOutput, GeneratedFallbackOutput, GeneratedInstallGuide, InstallFrameworkTarget, InstallGuideOptions, ParsedFontMetrics } from './types.js';
export declare const INSTALL_TARGETS: readonly InstallFrameworkTarget[];
/**
 * Generates copy-paste 3-step website installation snippets (Step 1: host `.woff2`,
 * Step 2: `<link rel="preload">` + `@font-face` overrides, Step 3: `--font-*` CSS
 * variable usage + CLS verification) for Plain HTML, Tailwind v4, Vite, and Next.js.
 */
export declare function generateInstallSnippets(input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput, options?: InstallGuideOptions): GeneratedInstallGuide;
