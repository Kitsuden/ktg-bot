import { describe, expect, it } from "vitest";

import { email, flag, line, origin, page } from "#lib/env-checks.ts";

describe("an origin (KITSUDEN_API_URL)", () => {
  const check = origin("KITSUDEN_API_URL");

  it("is nothing when not set", () => {
    expect(check(undefined)).toBeUndefined();
    expect(check("")).toBeUndefined();
  });

  it("keeps scheme, host and port, without the trailing slash", () => {
    expect(check("http://kitsuden_api:3000")).toBe("http://kitsuden_api:3000");
    expect(check("https://api.example.test/")).toBe("https://api.example.test");
  });

  it("refuses a path, a query, another scheme and what is not an address", () => {
    for (const value of ["http://api.example.test/v1", "http://api.example.test/?a=1", "ftp://api.example.test", "file:///etc/passwd", "not a url"]) expect(() => check(value), value).toThrow();
  });
});

describe("a page address (KTG_TERMS_URL, KTG_PRIVACY_URL)", () => {
  const check = page("KTG_TERMS_URL");

  it("keeps the whole address, path included", () => {
    expect(check("https://example.test/legal/terms?v=2")).toBe("https://example.test/legal/terms?v=2");
    expect(check(undefined)).toBeUndefined();
  });

  it("refuses an address a link must never carry", () => {
    for (const value of ["javascript:alert(1)", "data:text/html,x", "/legal/terms", "mailto:a@example.test"]) expect(() => check(value), value).toThrow();
  });
});

describe("a switch (KTG_SITE)", () => {
  it("is on only for on, true, 1 and yes", () => {
    for (const value of ["on", "ON", "true", "1", "yes", " on "]) expect(flag(value), value).toBe(true);
  });

  it("is off for anything else, and for nothing", () => {
    for (const value of [undefined, "", "off", "false", "0", "no", "enabled", "2", "on please"]) expect(flag(value), String(value)).toBe(false);
  });
});

describe("one line of text (KTG_OPERATOR_NAME)", () => {
  const check = line(20);

  it("is nothing when empty or only spaces", () => {
    expect(check(undefined)).toBeUndefined();
    expect(check("   \n ")).toBeUndefined();
  });

  it("joins lines and spaces into one line, and cuts at the limit", () => {
    expect(check("  Example\n  Labs   S.A. ")).toBe("Example Labs S.A.");
    expect(check("a".repeat(50))).toHaveLength(20);
  });
});

describe("an email address (KTG_CONTACT_EMAIL)", () => {
  const check = email("KTG_CONTACT_EMAIL");

  it("keeps an address, trimmed; nothing when not set", () => {
    expect(check(" hello@example.test ")).toBe("hello@example.test");
    expect(check(undefined)).toBeUndefined();
    expect(check("  ")).toBeUndefined();
  });

  it("refuses what is not one, and anything that could carry markup", () => {
    for (const value of ["hello", "hello@", "@example.test", "hello@example", "a b@example.test", 'a"b@example.test', "<a@example.test>", "a@b@example.test"]) expect(() => check(value), value).toThrow();
  });
});
