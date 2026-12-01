import { compareLocales } from "../../web/scripts/compare-locales";
import en from "../src/locales/video.en.json";
import fa from "../src/locales/video.fa.json";

const problems = compareLocales({ "video.fa.json": fa, "video.en.json": en });
if (problems.length > 0) {
  console.error(`Translation check failed:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("Translation check passed: the video's Persian and English files match.");
