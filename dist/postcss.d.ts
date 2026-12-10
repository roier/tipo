import { CharsetPreset, FallbackInput, OutputFormat } from './index.js';
import { TipoNodeFontEntry } from './node-entries.js';
export type TipoPostcssFontEntry = TipoNodeFontEntry;
export interface TipoPostcssPluginOptions {
    /**
     * Local font files to analyze at build time. Each entry can be a file path string
     * or a detailed TipoPostcssFontEntry config object. When omitted, scans `fontsDir`.
     */
    fonts?: ReadonlyArray<string | TipoPostcssFontEntry>;
    /**
     * Directory to auto-scan for .woff2/.woff/.ttf/.otf files when `fonts` is omitted.
     * Defaults to 'public/fonts' resolved relative to `root`.
     */
    fontsDir?: string;
    /** Public URL prefix for auto-derived `src` descriptors (defaults to '/fonts') */
    publicBase?: string;
    /** Project root directory for resolving relative font paths (defaults to process.cwd()) */
    root?: string;
    /**
     * CSS at-rule name to expand into zero-CLS `@font-face` + fallback rules.
     * Defaults to `'tipo-fonts'` (matching `@tipo-fonts;`).
     */
    atRuleName?: string;
    /**
     * When true, prepends generated CSS to the stylesheet even if no `@tipo-fonts;`
     * at-rule is present. Defaults to `false` (only transforms stylesheets with `@tipo-fonts;`).
     */
    inject?: boolean;
    /**
     * Group multi-weight/style variants by font family using `generateBatchFallbackCss`
     * so each family shares a single deduplicated fallback `@font-face` and unified theme block.
     * Defaults to `true`.
     */
    groupByFamily?: boolean;
    /** Output CSS format: 'css' | 'tailwind' | 'panda' (defaults to 'css') */
    format?: OutputFormat;
    /** Default character frequency weighting preset (defaults to 'en-es') */
    charset?: CharsetPreset;
    /** Default system fallback profile or cascade when not specified per font */
    fallback?: FallbackInput;
    /** Default CSS font-display descriptor (defaults to 'swap') */
    fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
    /** Include explanatory metric header comments in generated CSS (defaults to true) */
    includeComments?: boolean;
}
export interface PostcssAtRuleLike {
    name: string;
    params: string;
    source?: {
        input?: {
            from?: string;
        };
    };
    replaceWith(node: unknown): unknown;
    remove(): unknown;
}
export interface PostcssRootLike {
    walkAtRules(name: string | RegExp, callback: (atRule: PostcssAtRuleLike) => void): void;
    prepend(node: unknown): unknown;
}
export interface PostcssDependencyMessage {
    type: 'dependency' | 'dir-dependency';
    plugin: string;
    file?: string;
    dir?: string;
    glob?: string;
    parent?: string;
}
export interface PostcssResultLike {
    opts?: {
        from?: string;
    };
    messages: Array<PostcssDependencyMessage | Record<string, unknown>>;
}
export interface PostcssHelpersLike {
    postcss: {
        parse(css: string, opts?: {
            from?: string;
        }): unknown;
    };
    result: PostcssResultLike;
}
export interface TipoPostcssPlugin {
    postcssPlugin: string;
    Once(root: PostcssRootLike, helpers: PostcssHelpersLike): void;
}
export interface TipoPostcssCreator {
    (options?: TipoPostcssPluginOptions): TipoPostcssPlugin;
    postcss: true;
}
export declare const tipoPostcss: TipoPostcssCreator;
export default tipoPostcss;
