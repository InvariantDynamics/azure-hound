import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppRole } from "@azure-inventory/contracts";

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

function parseRoles(value: string | undefined): AppRole[] {
  if (!value) {
    return ["viewer"];
  }

  const requested = value
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item): item is AppRole => item === "viewer" || item === "analyst" || item === "admin");

  return requested.length > 0 ? requested : ["viewer"];
}

export async function authHook(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const userId = request.headers["x-user-id"]?.toString() ?? "system";
  const email = request.headers["x-user-email"]?.toString() ?? "system@local";
  const roles = parseRoles(request.headers["x-user-roles"]?.toString());

  request.user = {
    id: userId,
    email,
    roles,
  };
}

export function requireRole(request: FastifyRequest, role: AppRole): void {
  const current = request.user.roles.reduce((max, r) => Math.max(max, rolePriority[r]), 0);
  if (current < rolePriority[role]) {
    throw new Error(`Missing required role: ${role}`);
  }
}
