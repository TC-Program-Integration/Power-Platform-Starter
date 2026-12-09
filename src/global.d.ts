/** Publisher prefix of the web resource names, from webresources.config.mjs (set at build time). */
declare const WEB_RESOURCE_PREFIX: string;

/** A component's .css file, imported for its effect: the build bundles it into the page's page.css. */
declare module "*.css";
