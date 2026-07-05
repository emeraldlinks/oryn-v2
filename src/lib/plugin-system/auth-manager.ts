import { db } from "@/lib/db";
import { getAuthProvider } from "@/lib/plugin-sdk/auth";

export class AuthManager {
  async getConnection(workspaceId: number, connectionId: number) {
    return db.PluginConnection.query()
      .where("id", "=", connectionId)
      .where("workspaceId", "=", workspaceId)
      .where("active", "=", true)
      .first();
  }

  async getConnectionsForPlugin(workspaceId: number, pluginId: number) {
    return db.PluginConnection.query()
      .where("workspaceId", "=", workspaceId)
      .where("pluginId", "=", pluginId)
      .where("active", "=", true)
      .get();
  }

  async createConnection(workspaceId: number, pluginId: number, data: {
    name: string;
    authType: string;
    credentials?: Record<string, unknown>;
    apiBaseUrl?: string;
    scopes?: string;
  }) {
    const plugin = await db.Plugin.query().where("id", "=", pluginId).first();
    if (!plugin) throw new Error("Plugin not found");

    const authProvider = getAuthProvider(data.authType);
    if (!authProvider) throw new Error(`Unknown auth type: ${data.authType}`);

    const result = await authProvider.authenticate(data.credentials || {});

    const connection = await db.PluginConnection.insert({
      workspaceId,
      pluginId,
      name: data.name,
      authType: data.authType,
      credentials: data.credentials || {},
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      tokenExpiresAt: result.expiresAt,
      scopes: data.scopes,
      apiBaseUrl: data.apiBaseUrl,
      active: true,
      healthStatus: "unknown",
      metadata: result.metadata,
    });

    return connection;
  }

  async updateConnection(workspaceId: number, id: number, data: Partial<{
    name: string;
    credentials: Record<string, unknown>;
    apiBaseUrl: string;
    scopes: string;
    active: boolean;
  }>) {
    const existing = await this.getConnection(workspaceId, id);
    if (!existing) throw new Error("Connection not found");

    await db.PluginConnection.update({ id, workspaceId }, data);

    if (data.credentials) {
      const authProvider = getAuthProvider(existing.authType);
      if (authProvider) {
        const result = await authProvider.authenticate(data.credentials);
        await db.PluginConnection.update({ id, workspaceId }, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          tokenExpiresAt: result.expiresAt,
          credentials: data.credentials,
        });
      }
    }

    return this.getConnection(workspaceId, id);
  }

  async deleteConnection(workspaceId: number, id: number) {
    return db.PluginConnection.delete({ id, workspaceId });
  }

  async testConnection(workspaceId: number, id: number): Promise<{ success: boolean; error?: string }> {
    const connection = await this.getConnection(workspaceId, id);
    if (!connection) return { success: false, error: "Connection not found" };

    try {
      const res = await fetch(connection.apiBaseUrl || "https://httpbin.org/get", {
        headers: {
          Authorization: `Bearer ${connection.accessToken || ""}`,
          "Content-Type": "application/json",
        },
      });

      const healthy = res.ok || res.status < 500;
      await db.PluginConnection.update({ id, workspaceId }, {
        lastTestedAt: new Date().toISOString(),
        lastTestResult: healthy ? "ok" : `HTTP ${res.status}`,
        healthStatus: healthy ? "healthy" : "degraded",
        lastHealthCheckAt: new Date().toISOString(),
      });

      return { success: healthy, error: healthy ? undefined : `HTTP ${res.status}` };
    } catch (err: any) {
      await db.PluginConnection.update({ id, workspaceId }, {
        lastTestedAt: new Date().toISOString(),
        lastTestResult: err.message,
        healthStatus: "unhealthy",
        lastHealthCheckAt: new Date().toISOString(),
      });
      return { success: false, error: err.message };
    }
  }

  async refreshTokenIfNeeded(workspaceId: number, connectionId: number): Promise<void> {
    const connection = await this.getConnection(workspaceId, connectionId);
    if (!connection || !connection.refreshToken || !connection.tokenExpiresAt) return;

    const expiresAt = new Date(connection.tokenExpiresAt).getTime();
    if (Date.now() < expiresAt - 300000) return;

    const authProvider = getAuthProvider(connection.authType);
    if (authProvider?.refresh) {
      try {
        const newCreds = await authProvider.refresh(connection.credentials || {});
        await db.PluginConnection.update({ id: connectionId, workspaceId }, newCreds);
      } catch (err: any) {
        console.error(`[auth-manager] Failed to refresh token for connection ${connectionId}:`, err.message);
      }
    }
  }
}

export const authManager = new AuthManager();
