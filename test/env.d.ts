/** Vite's import.meta.glob, used to collect every feature's schema.ts (vite/client is not a direct dependency). */
interface ImportMeta {
  glob<T = unknown>(pattern: string | string[], options: { eager: true; import?: string }): Record<string, T>;
}
