import "i18next";

import type site from "../../web/app/locales/fa.json";
import type video from "./locales/video.fa.json";

// Makes t() reject unknown keys at typecheck time.
declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof site; video: typeof video };
  }
}
