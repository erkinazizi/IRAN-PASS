import adminEn from "../app/locales/admin.en.json";
import adminFa from "../app/locales/admin.fa.json";
import en from "../app/locales/en.json";
import fa from "../app/locales/fa.json";
import { compareLocales } from "./compare-locales";

const problems = [
  ...compareLocales({ "fa.json": fa, "en.json": en }),
  ...compareLocales({ "admin.fa.json": adminFa, "admin.en.json": adminEn }),
];

if (problems.length > 0) {
  console.error(`Translation check failed:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}

console.log("Translation check passed: the Persian and English files match.");
