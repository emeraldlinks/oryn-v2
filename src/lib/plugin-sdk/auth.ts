import type { AuthProvider } from "./types";

export const builtinAuthProviders: Record<string, AuthProvider> = {
  oauth2: {
    type: "oauth2",
    label: "OAuth 2.0",
    validate: async (creds) => {
      return !!(creds.accessToken);
    },
    authenticate: async (creds) => {
      return {
        accessToken: creds.accessToken as string,
        refreshToken: creds.refreshToken as string,
        expiresAt: creds.expiresAt as string,
        metadata: creds.metadata as Record<string, unknown>,
        ...creds,
      };
    },
  },

  apikey: {
    type: "apikey",
    label: "API Key",
    validate: async (creds) => {
      return !!(creds.apiKey);
    },
    authenticate: async (creds) => {
      return { ...creds };
    },
  },

  basic_auth: {
    type: "basic_auth",
    label: "Basic Auth",
    validate: async (creds) => {
      return !!(creds.username && creds.password);
    },
    authenticate: async (creds) => {
      return { ...creds };
    },
  },

  bearer_token: {
    type: "bearer_token",
    label: "Bearer Token",
    validate: async (creds) => {
      return !!(creds.token);
    },
    authenticate: async (creds) => {
      return { accessToken: creds.token as string, ...creds };
    },
  },

  digest_auth: {
    type: "digest_auth",
    label: "Digest Auth",
    validate: async (creds) => {
      return !!(creds.username && creds.password);
    },
    authenticate: async (creds) => {
      return { ...creds };
    },
  },
};

export function getAuthProvider(type: string): AuthProvider | undefined {
  return builtinAuthProviders[type];
}
