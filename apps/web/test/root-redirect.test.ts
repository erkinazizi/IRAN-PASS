import { describe, expect, it } from "vitest";

import { loader } from "~/routes/root-redirect";

function visit(url: string, headers: Record<string, string> = {}) {
  const request = new Request(url, { headers });
  return loader({ request } as Parameters<typeof loader>[0]);
}

describe("root redirect", () => {
  it("redirects to the resolved language and keeps the query string", () => {
    const response = visit("http://localhost/?utm_source=x", { "Accept-Language": "en" });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/en?utm_source=x");
  });

  it("is never stored by shared caches", () => {
    const response = visit("http://localhost/");
    expect(response.headers.get("Location")).toBe("/fa");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Vary")).toBe("Cookie, Accept-Language");
  });
});
