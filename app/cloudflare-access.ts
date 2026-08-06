import { env } from "cloudflare:workers";
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
} from "jose";

type AccessEnvironment = {
  TEAM_DOMAIN?: string;
  POLICY_AUD?: string;
};

export type AccessUser = {
  userId: string;
  email: string | null;
  payload: JWTPayload;
};

let cachedJwks:
  | ReturnType<typeof createRemoteJWKSet>
  | undefined;
let cachedTeamDomain: string | undefined;

function getJwks(teamDomain: string) {
  if (!cachedJwks || cachedTeamDomain !== teamDomain) {
    cachedTeamDomain = teamDomain;
    cachedJwks = createRemoteJWKSet(
      new URL(`${teamDomain}/cdn-cgi/access/certs`),
    );
  }

  return cachedJwks;
}

export async function getAccessUser(
  request: Request,
): Promise<AccessUser | null> {
  const hostname = new URL(request.url).hostname;

  // ローカル開発用。本番ホストでは使用されない。
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return {
      userId: "local-development",
      email: null,
      payload: {
        sub: "local-development",
      },
    };
  }

  const accessEnv = env as unknown as AccessEnvironment;
  const teamDomain = accessEnv.TEAM_DOMAIN;
  const policyAud = accessEnv.POLICY_AUD;

  if (!teamDomain || !policyAud) {
    throw new Error(
      "Cloudflare Accessの環境設定が不足しています。",
    );
  }

  const token = request.headers.get(
    "cf-access-jwt-assertion",
  );

  if (!token) {
    return null;
  }

  const { payload } = await jwtVerify(
    token,
    getJwks(teamDomain),
    {
      issuer: teamDomain,
      audience: policyAud,
    },
  );

  if (typeof payload.sub !== "string" || !payload.sub) {
    return null;
  }

  return {
    userId: payload.sub,
    email:
      typeof payload.email === "string"
        ? payload.email
        : null,
    payload,
  };
}