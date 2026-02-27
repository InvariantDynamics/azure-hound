import type { FastifyReply, FastifyRequest } from "fastify";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AppRole } from "@azure-inventory/contracts";

export type AuthMode = "entra" | "header";

export type EntraAuthConfig = {
  tenantId: string;
  audiences: string[];
  issuers: string[];
  jwksUri: string;
  groupRoleMap: Partial<Record<AppRole, string>>;
};

export type AuthConfig = {
  mode: AuthMode;
  allowHeaderBypass: boolean;
  openPaths: string[];
  entra?: EntraAuthConfig;
};

type EntraClaims = JWTPayload & {
  oid?: string;
  preferred_username?: string;
  upn?: string;
  email?: string;
  roles?: string[];
  groups?: string[];
};

declare module "fastify" {
  interface FastifyRequest {
    user: {
      id: string;
      email: string;
      roles: AppRole[];
    };
  }
}

const rolePriority: Record<AppRole, number> = {
  viewer: 1,
  analyst: 2,
  admin: 3,
};

class EntraTokenVerifier {
  private readonly jwks;

  constructor(private readonly config: EntraAuthConfig) {
    this.jwks = createRemoteJWKSet(new URL(config.jwksUri));
  }

  async verify(token: string): Promise<EntraClaims> {
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: this.config.issuers,
      audience: this.config.audiences,
      algorithms: ["RS256"],
    });

    return payload as EntraClaims;
  }
}

export function createAuthHook(config: AuthConfig) {
  const entraConfig = config.mode === "entra" ? requireEntraConfig(config) : undefined;
  const verifier = entraConfig ? new EntraTokenVerifier(entraConfig) : null;

  return async function authHook(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const path = normalizePath(request.raw.url ?? request.url);

    if (isOpenPath(path, config.openPaths)) {
      request.user = {
        id: "system",
        email: "system@local",
        roles: ["viewer", "analyst", "admin"],
      };
      return;
    }

    if (config.mode === "header" || config.allowHeaderBypass) {
      const headerUser = getHeaderUser(request);
      if (headerUser) {
        request.user = headerUser;
        return;
      }
    }

    if (!verifier) {
      reply.code(401).send({ message: "Authentication is not configured" });
      return;
    }

    const token = parseBearerToken(request.headers.authorization);
    if (!token) {
      reply.code(401).send({ message: "Missing bearer token" });
      return;
    }

    try {
      const claims = await verifier.verify(token);
      const id = claims.oid ?? claims.sub;
      if (!id) {
        reply.code(401).send({ message: "Token missing user identifier" });
        return;
      }

      const roles = extractRoles(claims, entraConfig?.groupRoleMap ?? {});
      if (roles.length === 0) {
        reply.code(403).send({ message: "User is authenticated but has no authorized app role" });
        return;
      }

      request.user = {
        id,
        email: claims.preferred_username ?? claims.upn ?? claims.email ?? `${id}@unknown`,
        roles,
      };
    } catch (error) {
      request.log.warn({ error }, "token verification failed");
      reply.code(401).send({ message: "Invalid or expired bearer token" });
    }
  };
}

export function requireRole(request: FastifyRequest, role: AppRole): void {
  const current = request.user.roles.reduce((max, r) => Math.max(max, rolePriority[r]), 0);
  if (current < rolePriority[role]) {
    const error = new Error(`Missing required role: ${role}`) as Error & { statusCode?: number };
    error.statusCode = 403;
    throw error;
  }
}

function requireEntraConfig(config: AuthConfig): EntraAuthConfig {
  if (!config.entra) {
    throw new Error("Entra auth mode is enabled but Entra config is missing");
  }
  return config.entra;
}

function normalizePath(url: string): string {
  return url.split("?")[0] ?? url;
}

function isOpenPath(path: string, openPaths: string[]): boolean {
  return openPaths.some((candidate) => path === candidate);
}

function parseBearerToken(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  const [scheme, token] = value.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return null;
  }

  return token;
}

function parseHeaderRoles(value: string | undefined): AppRole[] {
  if (!value) {
    return ["viewer"];
  }

  const requested = value
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item): item is AppRole => item === "viewer" || item === "analyst" || item === "admin");

  return requested.length > 0 ? requested : ["viewer"];
}

function getHeaderUser(request: FastifyRequest): { id: string; email: string; roles: AppRole[] } | null {
  const userId = request.headers["x-user-id"]?.toString();
  const email = request.headers["x-user-email"]?.toString();

  if (!userId || !email) {
    return null;
  }

  return {
    id: userId,
    email,
    roles: parseHeaderRoles(request.headers["x-user-roles"]?.toString()),
  };
}

function extractRoles(
  claims: EntraClaims,
  groupRoleMap: Partial<Record<AppRole, string>>,
): AppRole[] {
  const roles = new Set<AppRole>();

  for (const role of claims.roles ?? []) {
    const normalized = role.trim().toLowerCase();
    if (normalized === "viewer" || normalized === "analyst" || normalized === "admin") {
      roles.add(normalized);
    }
  }

  const groups = new Set((claims.groups ?? []).map((group) => group.toLowerCase()));
  for (const [role, groupId] of Object.entries(groupRoleMap) as Array<[AppRole, string | undefined]>) {
    if (groupId && groups.has(groupId.toLowerCase())) {
      roles.add(role);
    }
  }

  if (roles.has("admin")) {
    roles.add("analyst");
    roles.add("viewer");
  } else if (roles.has("analyst")) {
    roles.add("viewer");
  }

  return [...roles];
}
