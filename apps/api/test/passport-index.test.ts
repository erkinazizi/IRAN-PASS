import { describe, expect, it } from "vitest";

import { downloadPassportIndexCsv, parsePassportIndexCsv } from "../src/services/passport-index";
import { buildCsv, HEADER } from "./csv-fixture";

describe("parsePassportIndexCsv", () => {
  it("keeps only the Iranian passport and leaves out Iran", () => {
    const entries = parsePassportIndexCsv(buildCsv({ AM: "90", AL: "e-visa" }));
    expect(entries).toHaveLength(198);
    expect(entries.some(({ countryIso2 }) => countryIso2 === "IR")).toBe(false);
    expect(entries).toContainEqual({
      countryIso2: "AM",
      status: "VISA_FREE",
      maxStayDays: 90,
      raw: "90",
    });
    expect(entries).toContainEqual({
      countryIso2: "AL",
      status: "E_VISA",
      maxStayDays: null,
      raw: "e-visa",
    });
  });

  it("accepts Windows line endings", () => {
    expect(parsePassportIndexCsv(buildCsv().replaceAll("\n", "\r\n"))).toHaveLength(198);
  });

  it("keeps the raw text of values it does not recognize", () => {
    expect(parsePassportIndexCsv(buildCsv({ AL: "covid ban" }))).toContainEqual({
      countryIso2: "AL",
      status: "UNKNOWN",
      maxStayDays: null,
      raw: "covid ban",
    });
  });

  it.each([
    ["an empty file", "", /header/],
    ["an HTML page", "<!doctype html>", /header/],
    ["too few destinations", `${HEADER}\nIR,IR,-1\nIR,AL,e-visa`, /at least 190/],
    ["no own-country row", buildCsv().replace("IR,IR,-1\n", ""), /own-country row/],
    ["two own-country rows", `${buildCsv()}IR,IR,-1`, /own-country row/],
    ["a visa status for Iran", buildCsv().replace("IR,IR,-1", "IR,IR,90"), /not valid/],
    ["-1 for another country", buildCsv({ AL: "-1" }), /not valid/],
    ["a duplicate destination", `${buildCsv()}IR,AL,e-visa`, /duplicate destination AL/],
    ["a missing column", `${buildCsv()}IR,AL`, /Invalid CSV row/],
    ["an extra column", `${buildCsv()}IR,AL,e-visa,x`, /Invalid CSV row/],
    ["a bad country code", `${buildCsv()}IR,Albania,e-visa`, /Invalid CSV row/],
    ["a bad row for another passport", `${buildCsv()}AF,??,e-visa`, /Invalid CSV row/],
    ["markup in a value", buildCsv({ AL: "<script>" }), /Invalid CSV row/],
    ["an overlong value", buildCsv({ AL: "a".repeat(41) }), /Invalid CSV row/],
  ])("rejects %s", (_name, csv, error) => {
    expect(() => parsePassportIndexCsv(csv)).toThrow(error);
  });
});

describe("downloadPassportIndexCsv", () => {
  const respondWith = (response: Response) => async () => response;

  it("returns the body", async () => {
    await expect(
      downloadPassportIndexCsv("https://example.test", respondWith(new Response("a,b"))),
    ).resolves.toBe("a,b");
  });

  it("rejects HTTP errors", async () => {
    const response = new Response("missing", { status: 404 });
    await expect(
      downloadPassportIndexCsv("https://example.test", respondWith(response)),
    ).rejects.toThrow(/HTTP 404/);
  });

  it("rejects files that are too large", async () => {
    const response = new Response(new Uint8Array(5 * 1024 * 1024 + 1));
    await expect(
      downloadPassportIndexCsv("https://example.test", respondWith(response)),
    ).rejects.toThrow(/larger than/);
  });
});
