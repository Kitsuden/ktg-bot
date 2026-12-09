/**
 * The person's account, through KTG Bot's own origin (hooks.server.ts forwards these few better-auth
 * routes to Kitsuden and nothing else of the core):
 *
 * - Signing in. Kitsuden staff use their email or username and password (`/sign-in/email`, or
 *   `/sign-in/username` when the core has the username plugin; without it a username is refused
 *   with `noUsername`), then the second factor when the account has one (`/two-factor/verify-totp`,
 *   or a backup code with `/two-factor/verify-backup-code`). The session cookie lands on KTG Bot's
 *   origin, so `/api/dc/*` goes on with it. Server owners on the hosted KTG Bot (kon-dc-ee installed
 *   and licensed) use Discord, through kon-dc-ee's own sign-in: `hostedSignIn()` says whether it is
 *   there.
 * - The account page: who is signed in (`/get-session`), how they sign in (`/list-accounts`), their
 *   name (`/update-user`), their password (`/change-password`), and the devices with a session open
 *   (`/list-sessions`, `/revoke-session`, `/revoke-other-sessions`).
 * - Signing out (`/sign-out`, and kon-dc-ee's `/onboard/logout` when it is installed).
 * - The first run: with no administrator yet (`/api/system/init-check`), the sign-in screen creates
 *   one (`/api/system/setup`, with the one-time token the API printed in its log) and signs in.
 *
 * The demo implements the same `AuthApi` in memory: any name and password get in, and the account
 * is remembered in this browser until it signs out.
 */

export type SignIn = { kind: "done" } | { kind: "second-factor" } | { kind: "refused"; message: string };

/** The words a refusal is shown with: the server's own text never says whether an account exists. */
export interface SignInWords {
  refused: string;
  noUsername: string;
  tooMany: string;
}

export interface Account {
  id: string;
  name: string;
  email: string | null;
  username: string | null;
  role: string | null;
  image: string | null;
  twoFactor: boolean;
  createdAt: string | null;
  /** How they signed in: a Kitsuden account, or Discord on the hosted KTG Bot. */
  via: "kitsuden" | "discord";
}

/** A device with a session open. */
export interface DeviceSession {
  id: string;
  /** What `/revoke-session` takes. Never shown. */
  token: string;
  current: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  ip: string | null;
  userAgent: string | null;
}

export interface AuthApi {
  readonly mode: "live" | "demo";
  signIn(id: string, password: string, rememberMe: boolean, words: SignInWords): Promise<SignIn>;
  secondFactor(code: string, trustDevice: boolean, backup: boolean, words: SignInWords): Promise<SignIn>;
  /** Who is signed in, or null. */
  account(): Promise<Account | null>;
  /** Whether the account has a password (a Discord or magic-link account has none). */
  hasPassword(): Promise<boolean>;
  rename(name: string): Promise<void>;
  changePassword(current: string, next: string, signOutOthers: boolean): Promise<void>;
  sessions(): Promise<DeviceSession[]>;
  revokeSession(token: string): Promise<void>;
  revokeOtherSessions(): Promise<void>;
  signOut(): Promise<void>;
  /** The hosted service's sign-in with Discord, when kon-dc-ee is installed and licensed here. */
  hostedSignIn(): Promise<string | null>;
  /** The demo's stand-in for Discord's sign-in: in at once, as a Discord account. */
  demoDiscord?(): Promise<SignIn>;
  /** Whether the deployment still has no administrator. */
  firstRun(): Promise<FirstRun>;
  /** Creates the first administrator, then signs in as them. */
  createAdmin(admin: NewAdmin, words: FirstRunWords): Promise<SignIn>;
}

/** The core's first run: no administrator yet, and whether creating one needs the log's token. */
export interface FirstRun {
  needed: boolean;
  tokenRequired: boolean;
}

export interface NewAdmin {
  name: string;
  email: string;
  password: string;
  /** The one-time token from the API's log; empty where the core does not ask for it. */
  setupToken: string;
}

/** The words the first run's refusals are shown with. */
export interface FirstRunWords extends SignInWords {
  /** The token is wrong or missing. */
  badToken: string;
  /** An administrator already exists. */
  taken: string;
  badEmail: string;
  badPassword: string;
  emailTaken: string;
}

/** What the person typed: an email has an @, anything else is a username. */
export const isEmail = (id: string) => id.includes("@");

/** A refusal from the account routes: the server's message, and its status. */
export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function json(res: Response): Promise<Record<string, unknown>> {
  try {
    return ((await res.json()) ?? {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const messageOf = (body: Record<string, unknown>, fallback: string) => {
  const m = body.message ?? (body.error as { message?: string } | undefined)?.message ?? body.error;
  return typeof m === "string" && m ? m : fallback;
};

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** better-auth's `/get-session` user, as KTG Bot shows it. */
function accountOf(user: Record<string, unknown>): Account {
  return {
    id: String(user.id ?? ""),
    name: str(user.name) ?? str(user.displayUsername) ?? str(user.username) ?? str(user.email) ?? "",
    email: str(user.email),
    username: str(user.displayUsername) ?? str(user.username),
    role: str(user.role),
    image: str(user.image),
    twoFactor: user.twoFactorEnabled === true,
    createdAt: str(user.createdAt),
    via: "kitsuden",
  };
}

export function authApi(base: string): AuthApi {
  const url = (path: string) => `${base}/api/auth/${path}`;
  const post = (path: string, body: unknown) =>
    fetch(url(path), { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  const get = (path: string) => fetch(url(path), { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });

  /** A POST that must succeed: throws the server's reason. */
  async function must(path: string, body: unknown) {
    const res = await post(path, body);
    if (!res.ok) throw new AuthError(messageOf(await json(res), `HTTP ${res.status}`), res.status);
  }

  /** A sign-in step's answer, in the words the screen shows. */
  async function answer(res: Response, words: SignInWords): Promise<SignIn> {
    const body = await json(res);
    if (res.ok && body.twoFactorRedirect) return { kind: "second-factor" };
    if (res.ok) return { kind: "done" };
    if (res.status === 429) return { kind: "refused", message: words.tooMany };
    // 400 and 401 say nothing about which half was wrong; anything else is the server's own reason.
    return { kind: "refused", message: res.status === 401 || res.status === 400 ? words.refused : messageOf(body, words.refused) };
  }

  /** The Discord session on the hosted KTG Bot, when kon-dc-ee is installed and has one. */
  async function discordAccount(): Promise<Account | null> {
    try {
      const res = await fetch(`${base}/api/dc-ee/onboard/me`, { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) return null;
      const me = await json(res);
      if (me.signedIn === false) return null;
      const user = (me.user ?? me.owner ?? me) as Record<string, unknown>;
      const name = str(user.name) ?? str(user.username);
      if (!name) return null;
      return { id: String(user.id ?? user.uid ?? ""), name, email: null, username: str(user.username), role: null, image: str(user.avatar), twoFactor: false, createdAt: null, via: "discord" };
    } catch {
      return null;
    }
  }

  return {
    mode: "live",
    async signIn(id, password, rememberMe, words) {
      const res = isEmail(id) ? await post("sign-in/email", { email: id, password, rememberMe }) : await post("sign-in/username", { username: id, password, rememberMe });
      // A core without the username plugin has no such route.
      if (!isEmail(id) && res.status === 404) return { kind: "refused", message: words.noUsername };
      return answer(res, words);
    },
    async secondFactor(code, trustDevice, backup, words) {
      return answer(await post(backup ? "two-factor/verify-backup-code" : "two-factor/verify-totp", { code, trustDevice }), words);
    },
    async account() {
      const res = await get("get-session");
      if (res.ok) {
        const body = await json(res);
        if (body.user && typeof body.user === "object") return accountOf(body.user as Record<string, unknown>);
      } else if (res.status !== 401 && res.status !== 403) {
        throw new AuthError(messageOf(await json(res), `HTTP ${res.status}`), res.status);
      }
      return discordAccount();
    },
    async hasPassword() {
      const res = await get("list-accounts");
      if (!res.ok) return true;
      const rows = (await res.json().catch(() => [])) as { providerId?: string; provider?: string }[];
      return Array.isArray(rows) && rows.some((r) => (r.providerId ?? r.provider) === "credential");
    },
    rename: (name) => must("update-user", { name }),
    changePassword: (currentPassword, newPassword, revokeOtherSessions) => must("change-password", { currentPassword, newPassword, revokeOtherSessions }),
    async sessions() {
      const [list, mine] = await Promise.all([get("list-sessions"), get("get-session")]);
      if (!list.ok) throw new AuthError(messageOf(await json(list), `HTTP ${list.status}`), list.status);
      const rows = (await list.json().catch(() => [])) as Record<string, unknown>[];
      const current = mine.ok ? str(((await json(mine)).session as Record<string, unknown> | undefined)?.id) : null;
      return (Array.isArray(rows) ? rows : [])
        .map((s) => ({
          id: String(s.id ?? ""),
          token: String(s.token ?? ""),
          current: s.id === current,
          createdAt: String(s.createdAt ?? ""),
          updatedAt: String(s.updatedAt ?? s.createdAt ?? ""),
          expiresAt: String(s.expiresAt ?? ""),
          ip: str(s.ipAddress),
          userAgent: str(s.userAgent),
        }))
        .sort((a, b) => Number(b.current) - Number(a.current) || b.updatedAt.localeCompare(a.updatedAt));
    },
    revokeSession: (token) => must("revoke-session", { token }),
    revokeOtherSessions: () => must("revoke-other-sessions", {}),
    async signOut() {
      // Both doors close: the Kitsuden session and, when kon-dc-ee is here, the Discord one.
      await Promise.all([post("sign-out", {}).catch(() => undefined), fetch(`${base}/api/dc-ee/onboard/logout`, { method: "POST", credentials: "same-origin" }).catch(() => undefined)]);
    },
    async hostedSignIn() {
      try {
        const res = await fetch(`${base}/api/dc-ee/onboard/me`, { credentials: "same-origin" });
        return res.ok ? `${base}/api/dc-ee/onboard/login` : null;
      } catch {
        return null;
      }
    },
    async firstRun() {
      try {
        const res = await fetch(`${base}/api/system/init-check`, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
        if (!res.ok) return { needed: false, tokenRequired: false };
        const body = await json(res);
        // Only an explicit `false` opens the first run: anything unclear keeps the plain sign-in.
        return { needed: body.initialized === false, tokenRequired: body.setupTokenRequired !== false };
      } catch {
        return { needed: false, tokenRequired: false };
      }
    },
    async createAdmin(admin, words) {
      const res = await fetch(`${base}/api/system/setup`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ name: admin.name, email: admin.email, password: admin.password, ...(admin.setupToken ? { setupToken: admin.setupToken } : {}) }),
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = await json(res);
        if (res.status === 429) return { kind: "refused", message: words.tooMany };
        // The core's codes (lib/first-run.ts), in the screen's own words.
        const byCode: Record<string, string> = {
          ALREADY_INITIALIZED: words.taken,
          INVALID_SETUP_TOKEN: words.badToken,
          SETUP_REQUEST_REFUSED: words.badToken,
          INVALID_EMAIL: words.badEmail,
          INVALID_PASSWORD: words.badPassword,
          EMAIL_TAKEN: words.emailTaken,
        };
        // The core's error envelope puts its own code in `legacy_code` (`code` is the generic class).
        const code = String(body.legacy_code ?? body.code);
        return { kind: "refused", message: byCode[code] ?? messageOf(body, words.refused) };
      }
      // The administrator exists: in with the same email and password.
      return answer(await post("sign-in/email", { email: admin.email, password: admin.password, rememberMe: true }), words);
    },
  };
}

/** The demo's account, in this browser only. */
const DEMO_KEY = "ktg-demo-account";

export function demoAuthApi(): AuthApi {
  const now = () => new Date().toISOString();
  const read = (): Account | null => {
    try {
      return JSON.parse(localStorage.getItem(DEMO_KEY) ?? "null") as Account | null;
    } catch {
      return null;
    }
  };
  const write = (a: Account | null) => {
    try {
      if (a) localStorage.setItem(DEMO_KEY, JSON.stringify(a));
      else localStorage.removeItem(DEMO_KEY);
    } catch {
      /* private mode: the demo forgets on reload */
    }
  };
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const week = () => new Date(Date.now() + 7 * 86_400_000).toISOString();
  let others: DeviceSession[] = [
    { id: "demo-phone", token: "demo-phone", current: false, createdAt: ago(60 * 26), updatedAt: ago(95), expiresAt: week(), ip: "190.218.44.12", userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" },
    { id: "demo-laptop", token: "demo-laptop", current: false, createdAt: ago(60 * 24 * 4), updatedAt: ago(60 * 30), expiresAt: week(), ip: "201.218.7.90", userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15" },
  ];

  return {
    mode: "demo",
    async signIn(id) {
      const name = id.trim();
      write({
        id: "demo-user",
        name: isEmail(name) ? name.split("@")[0]! : name,
        email: isEmail(name) ? name : `${name.toLowerCase().replace(/[^a-z0-9._-]/g, "") || "demo"}@demo.ktg.bot`,
        username: isEmail(name) ? null : name,
        role: "admin",
        image: null,
        twoFactor: false,
        createdAt: now(),
        via: "kitsuden",
      });
      return { kind: "done" };
    },
    secondFactor: async () => ({ kind: "done" }),
    account: async () => read(),
    hasPassword: async () => read()?.via !== "discord",
    async rename(name) {
      const a = read();
      if (a) write({ ...a, name });
    },
    async changePassword(_current, _next, signOutOthers) {
      if (signOutOthers) others = [];
    },
    async sessions() {
      const mine: DeviceSession = { id: "demo-this", token: "demo-this", current: true, createdAt: read()?.createdAt ?? now(), updatedAt: now(), expiresAt: week(), ip: "127.0.0.1", userAgent: typeof navigator === "undefined" ? null : navigator.userAgent };
      return [mine, ...others];
    },
    async revokeSession(token) {
      others = others.filter((s) => s.token !== token);
    },
    async revokeOtherSessions() {
      others = [];
    },
    async signOut() {
      write(null);
    },
    hostedSignIn: async () => null,
    firstRun: async () => ({ needed: false, tokenRequired: false }),
    async createAdmin(admin) {
      return this.signIn(admin.email, admin.password, true, { refused: "", noUsername: "", tooMany: "" });
    },
    async demoDiscord() {
      write({ id: "demo-user", name: "nova", email: null, username: "nova", role: "admin", image: null, twoFactor: false, createdAt: now(), via: "discord" });
      return { kind: "done" };
    },
  };
}

/** "Chrome en Windows" from a user agent: enough to recognise a device, nothing more. */
export function deviceOf(userAgent: string | null, on: (browser: string, os: string) => string, unknown: string): { label: string; mobile: boolean } {
  if (!userAgent) return { label: unknown, mobile: false };
  const ua = userAgent;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iOS" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : null;
  const mobile = /Mobile|Android|iPhone|iPad/.test(ua);
  if (browser && os) return { label: on(browser, os), mobile };
  return { label: browser ?? os ?? unknown, mobile };
}
