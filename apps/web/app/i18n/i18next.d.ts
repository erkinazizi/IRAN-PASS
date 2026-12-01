import "i18next";

import type admin from "../locales/admin.fa.json";
import type fa from "../locales/fa.json";

// Makes t() reject unknown keys at typecheck time.
declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof fa; admin: typeof admin };
  }
}
