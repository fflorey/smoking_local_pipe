import type { AppUser } from "./types.js";

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "user";
}

export function createLegacyUser(displayName: string): AppUser {
  const normalizedDisplayName = displayName.trim();
  const slug = slugify(normalizedDisplayName);

  return {
    id: `legacy-${slug}`,
    username: slug,
    displayName: normalizedDisplayName,
  };
}

export function normalizeUser(candidate: unknown): AppUser | null {
  if (typeof candidate === "string" && candidate.trim().length > 0) {
    return createLegacyUser(candidate);
  }

  if (!candidate || typeof candidate !== "object") {
    return null;
  }

  const value = candidate as Partial<AppUser> & { displayName?: unknown; username?: unknown; id?: unknown; email?: unknown };
  const displayName = typeof value.displayName === "string" && value.displayName.trim().length > 0
    ? value.displayName.trim()
    : typeof value.username === "string" && value.username.trim().length > 0
      ? value.username.trim()
      : null;

  if (!displayName) {
    return null;
  }

  const username = typeof value.username === "string" && value.username.trim().length > 0
    ? value.username.trim()
    : slugify(displayName);
  const id = typeof value.id === "string" && value.id.trim().length > 0
    ? value.id.trim()
    : `legacy-${slugify(displayName)}`;

  return {
    id,
    username,
    displayName,
    email: typeof value.email === "string" && value.email.trim().length > 0 ? value.email.trim() : undefined,
  };
}

export function normalizeUsers(candidates: unknown[]): AppUser[] {
  const byId = new Map<string, AppUser>();

  for (const candidate of candidates) {
    const user = normalizeUser(candidate);
    if (!user) {
      continue;
    }

    byId.set(user.id, user);
  }

  return [...byId.values()].sort((left, right) => left.displayName.localeCompare(right.displayName, "de"));
}

export function findUserById(users: AppUser[], userId: string): AppUser | undefined {
  return users.find((user) => user.id === userId);
}

export function resolveUser(
  users: AppUser[],
  options: { userId?: string | null; username?: string | null; displayName?: string | null },
): AppUser | undefined {
  if (options.userId) {
    const byId = findUserById(users, options.userId);
    if (byId) {
      return byId;
    }
  }

  if (options.username) {
    const normalizedUsername = options.username.trim().toLowerCase();
    const byUsername = users.find((user) => user.username.toLowerCase() === normalizedUsername);
    if (byUsername) {
      return byUsername;
    }
  }

  if (options.displayName) {
    const normalizedDisplayName = options.displayName.trim().toLowerCase();
    const byDisplayName = users.find((user) => user.displayName.toLowerCase() === normalizedDisplayName);
    if (byDisplayName) {
      return byDisplayName;
    }
  }

  return undefined;
}
