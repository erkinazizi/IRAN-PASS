interface ImportMetaEnv {
  /** Origin of the API, without a trailing slash. */
  readonly VITE_API_URL?: string;
  /** The site's public origin. Until it is set, robots.txt keeps search engines out. */
  readonly VITE_SITE_URL?: string;
}
