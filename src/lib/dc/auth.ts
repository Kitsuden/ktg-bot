/**
 * Signing in, through KTG Bot's own origin (the server forwards these few routes to Kitsuden):
 *
 * - Kitsuden staff: their email or username and password (better-auth `POST /api/auth/sign-in/email`,
 *   or `/sign-in/username` when the core has the username plugin; without it a username is refused
 *   with `noUsername`), and
 *   the second factor when the account has one (`POST /api/auth/two-factor/verify-totp`). The
 *   session cookie lands on KTG Bot's origin, so `/api/dc/*` goes on with it.
 * - Server owners on the hosted KTG Bot (kon-dc-ee installed and licensed): Discord, through
 *   kon-dc-ee's own sign-in (`/api/dc-ee/onboard/login`). `hostedSignIn()` says whether it is there.
 */

export type SignIn = { kind: "done" } | { kind: "second-factor" } | { kind: "refused"; message: string };

/** What the person typed: an email has an @, anything else is a username. */
export const isEmail = (id: string) => id.includes("@");

async function json(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const messageOf = (body: Record<string, unknown>, fallback: string) => {
  const m = body.message ?? (body.error as { message?: string } | undefined)?.message ?? body.error;
  return typeof m === "string" && m ? m : fallback;
};

export function authApi(base: string) {
  const post = (path: string, body: unknown) =>
    fetch(`${base}/api/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });

  return {
    async signIn(id: string, password: string, rememberMe: boolean, refused: string, noUsername: string): Promise<SignIn> {
      const res = isEmail(id) ? await post("sign-in/email", { email: id, password, rememberMe }) : await post("sign-in/username", { username: id, password, rememberMe });
      // A core without the username plugin has no such route.
      if (!isEmail(id) && res.status === 404) return { kind: "refused", message: noUsername };
      const body = await json(res);
      if (res.ok && body.twoFactorRedirect) return { kind: "second-factor" };
      if (res.ok) return { kind: "done" };
      return { kind: "refused", message: res.status === 401 || res.status === 400 ? refused : messageOf(body, refused) };
    },
    async secondFactor(code: string, trustDevice: boolean, refused: string): Promise<SignIn> {
      const res = await post("two-factor/verify-totp", { code, trustDevice });
      if (res.ok) return { kind: "done" };
      return { kind: "refused", message: messageOf(await json(res), refused) };
    },
    async signOut() {
      await post("sign-out", {}).catch(() => undefined);
    },
    /** The hosted service's sign-in with Discord, when kon-dc-ee is installed and licensed here. */
    async hostedSignIn(): Promise<string | null> {
      try {
        const res = await fetch(`${base}/api/dc-ee/onboard/me`, { credentials: "same-origin" });
        return res.ok ? `${base}/api/dc-ee/onboard/login` : null;
      } catch {
        return null;
      }
    },
  };
}
