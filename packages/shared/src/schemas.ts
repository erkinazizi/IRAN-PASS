// Zod lives only in this module so that browser code importing plain constants from the
// package can tree-shake it away.
import { z } from "zod";

import { LOCALES } from "./locale";
import { VisaStatus } from "./visa-status";

export const localeSchema = z.enum(LOCALES);
export const visaStatusSchema = z.enum(VisaStatus);
