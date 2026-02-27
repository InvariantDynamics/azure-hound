const GRAPHQL_ENDPOINT = `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/graphql`;

export async function graphQL<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };

  const authMode = (process.env.API_AUTH_MODE ?? "entra").toLowerCase();
  if (authMode === "header") {
    headers["x-user-id"] = "ui-user";
    headers["x-user-email"] = "ops@example.com";
    headers["x-user-roles"] = "admin,analyst,viewer";
  } else if (process.env.API_BEARER_TOKEN) {
    headers.authorization = `Bearer ${process.env.API_BEARER_TOKEN}`;
  }

  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`GraphQL request failed: ${response.status}`);
  }

  const payload = (await response.json()) as {
    data?: T;
    errors?: Array<{ message: string }>;
  };

  if (payload.errors?.length) {
    throw new Error(payload.errors.map((error) => error.message).join("; "));
  }

  if (!payload.data) {
    throw new Error("GraphQL response missing data");
  }

  return payload.data;
}
