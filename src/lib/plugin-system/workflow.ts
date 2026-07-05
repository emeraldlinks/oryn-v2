import { db } from "@/lib/db";
import { pluginRegistry } from "./registry";
import { pluginExecutor } from "./executor";
import type { WorkflowStep, WorkflowFilter, WorkflowErrorConfig } from "@/lib/plugin-sdk/types";

interface WorkflowRunContext {
  workspaceId: number;
  workflowId: number;
  triggerPayload: Record<string, unknown>;
  isTest: boolean;
  runId?: number;
}

interface StepResult {
  stepId: string;
  stepType: string;
  stepLabel: string;
  status: "pending" | "running" | "success" | "failed" | "skipped";
  data?: unknown;
  error?: { message: string; code?: string; retryable?: boolean };
  duration: number;
  startedAt: string;
}

interface WorkflowRunResult {
  runId: number;
  status: "success" | "failed" | "partial" | "skipped";
  steps: StepResult[];
  totalDuration: number;
  error?: string;
}

export class WorkflowEngine {
  async execute(workflowId: number, workspaceId: number, payload: Record<string, unknown>, isTest = false): Promise<WorkflowRunResult> {
    const workflow = await db.Workflow.query()
      .where("id", "=", workflowId)
      .where("workspaceId", "=", workspaceId)
      .first();

    if (!workflow) throw new Error(`Workflow #${workflowId} not found`);
    if (!workflow.active && !isTest) throw new Error(`Workflow "${workflow.name}" is inactive`);

    const steps: WorkflowStep[] = (workflow.steps as any[]) || [];
    if (steps.length === 0) throw new Error("Workflow has no steps");

    const errorConfig = (workflow.errorConfig as WorkflowErrorConfig) || {
      retryOnFailure: false,
      maxRetries: 0,
      retryDelayMs: 1000,
      notifyOnFailure: false,
    };

    // Create run record
    const run = await db.AutomationRun.insert({
      workspaceId,
      workflowId,
      runType: workflow.triggerType === "scheduled" ? "scheduled" : "trigger",
      triggerType: workflow.triggerType,
      input: payload,
      status: "running",
      startedAt: new Date().toISOString(),
      isTest,
      maxAttempts: errorConfig.maxRetries || 1,
    });

    const runId = run.id!;
    const stepResults: StepResult[] = [];
    const context: WorkflowRunContext = { workspaceId, workflowId, triggerPayload: payload, isTest, runId };

    let currentData: Record<string, unknown> = { ...payload };
    let hasError = false;
    let overallStatus: "success" | "failed" | "partial" = "success";

    try {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        const sStart = Date.now();

        const stepResult: StepResult = {
          stepId: step.id,
          stepType: step.type,
          stepLabel: step.label || `${step.type} ${i + 1}`,
          status: "running",
          duration: 0,
          startedAt: new Date().toISOString(),
        };

        // Create step record
        const stepRecord = await db.AutomationStep.insert({
          runId,
          stepOrder: i,
          stepType: step.type,
          stepLabel: step.label,
          actionType: step.actionType,
          pluginId: step.pluginId,
          config: step as any,
          input: { ...currentData },
          status: "running",
          startedAt: new Date().toISOString(),
        });

        try {
          switch (step.type) {
            case "filter": {
              const passed = this.evaluateFilters(currentData, step.filters || []);
              if (!passed) {
                stepResult.status = "skipped";
                stepResult.data = { passed: false, reason: "Filter did not match" };
                await db.AutomationStep.update(
                  { id: stepRecord.id!, runId },
                  { status: "skipped", output: { passed: false }, completedAt: new Date().toISOString(), duration: Date.now() - sStart }
                );
                hasError = true;
                overallStatus = "partial";
                break;
              }
              stepResult.status = "success";
              stepResult.data = { passed: true };
              break;
            }

            case "delay": {
              const delayMs = (step.delayMinutes || 1) * 60000;
              await new Promise((r) => setTimeout(r, delayMs));
              stepResult.status = "success";
              stepResult.data = { delayedMs: delayMs };
              break;
            }

            case "action": {
              if (!step.pluginId || !step.actionType) {
                throw new Error(`Action step "${step.label}" is missing pluginId or actionType`);
              }

              const resolvedParams = this.resolveParams(step.params || {}, currentData);

              const execResult = await pluginExecutor.execute({
                workspaceId,
                pluginId: step.pluginId,
                actionType: step.actionType,
                params: resolvedParams,
                connectionId: step.connectionId,
                maxRetries: errorConfig.retryOnFailure ? errorConfig.maxRetries : 0,
                retryDelayMs: errorConfig.retryDelayMs,
                isTest,
                workflowId,
                runId,
              });

              if (execResult.success) {
                stepResult.status = "success";
                stepResult.data = execResult.data;
                if (execResult.data && typeof execResult.data === "object") {
                  currentData = { ...currentData, ...execResult.data as Record<string, unknown> };
                  currentData[`step_${step.id}_output`] = execResult.data;
                }
              } else {
                if (step.continueOnError) {
                  stepResult.status = "skipped";
                  stepResult.error = execResult.error;
                  overallStatus = "partial";
                } else {
                  throw new Error(execResult.error?.message || "Action failed");
                }
              }
              break;
            }

            default:
              stepResult.status = "skipped";
              stepResult.data = { reason: `Unknown step type: ${step.type}` };
          }

          stepResult.duration = Date.now() - sStart;
          if (stepResult.status === "running") stepResult.status = "success";

          await db.AutomationStep.update(
            { id: stepRecord.id!, runId },
            {
              status: stepResult.status,
              output: stepResult.data as any,
              error: stepResult.error as any,
              duration: stepResult.duration,
              completedAt: new Date().toISOString(),
            }
          );

        } catch (err: any) {
          stepResult.status = "failed";
          stepResult.error = { message: err.message };
          stepResult.duration = Date.now() - sStart;
          hasError = true;

          await db.AutomationStep.update(
            { id: stepRecord.id!, runId },
            {
              status: "failed",
              error: { message: err.message },
              duration: stepResult.duration,
              completedAt: new Date().toISOString(),
            }
          );

          if (!step.continueOnError) {
            overallStatus = "failed";
            break;
          }
          overallStatus = "partial";
        }

        stepResults.push(stepResult);
      }

      if (!hasError) overallStatus = "success";
    } catch (err: any) {
      overallStatus = "failed";
      await db.AutomationRun.update({ id: runId, workspaceId }, {
        status: "failed",
        error: { message: err.message },
        completedAt: new Date().toISOString(),
      });
    }

    const totalDuration = stepResults.reduce((s, r) => s + r.duration, 0);
    const completedAt = new Date().toISOString();

    await db.AutomationRun.update({ id: runId, workspaceId }, {
      status: overallStatus,
      output: { steps: stepResults, data: currentData },
      completedAt,
    });

    await db.Workflow.update({ id: workflowId, workspaceId }, {
      runCount: (workflow.runCount || 0) + 1,
      lastRunAt: completedAt,
    });

    return { runId, status: overallStatus, steps: stepResults, totalDuration };
  }

  private evaluateFilters(data: Record<string, unknown>, filters: WorkflowFilter[]): boolean {
    if (filters.length === 0) return true;
    return filters.every((f) => {
      const actual = data[f.field];
      switch (f.operator) {
        case "eq": return actual === f.value;
        case "neq": return actual !== f.value;
        case "contains": return String(actual ?? "").includes(String(f.value));
        case "not_contains": return !String(actual ?? "").includes(String(f.value));
        case "gt": return Number(actual) > Number(f.value);
        case "gte": return Number(actual) >= Number(f.value);
        case "lt": return Number(actual) < Number(f.value);
        case "lte": return Number(actual) <= Number(f.value);
        case "in": return Array.isArray(f.value) && f.value.includes(actual);
        case "not_in": return Array.isArray(f.value) && !f.value.includes(actual);
        case "exists": return actual !== undefined && actual !== null;
        case "not_exists": return actual === undefined || actual === null;
        case "matches": return new RegExp(String(f.value)).test(String(actual ?? ""));
        case "starts_with": return String(actual ?? "").startsWith(String(f.value));
        case "ends_with": return String(actual ?? "").endsWith(String(f.value));
        default: return true;
      }
    });
  }

  private resolveParams(params: Record<string, unknown>, data: Record<string, unknown>): Record<string, unknown> {
    const resolved: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string") {
        resolved[key] = value.replace(/\{\{([^}]+)\}\}/g, (_, path) => {
          const parts = path.trim().split(".");
          let val: unknown = data;
          for (const p of parts) {
            if (val && typeof val === "object") val = (val as Record<string, unknown>)[p];
            else return `{{${path.trim()}}}`;
          }
          return val !== undefined ? String(val) : `{{${path.trim()}}}`;
        });
      } else if (Array.isArray(value)) {
        resolved[key] = value.map((v) => {
          if (typeof v === "string") {
            return v.replace(/\{\{([^}]+)\}\}/g, (_, path) => {
              const parts = path.trim().split(".");
              let val: unknown = data;
              for (const p of parts) {
                if (val && typeof val === "object") val = (val as Record<string, unknown>)[p];
                else return `{{${path.trim()}}}`;
              }
              return val !== undefined ? String(val) : `{{${path.trim()}}}`;
            });
          }
          return v;
        });
      } else {
        resolved[key] = value;
      }
    }
    return resolved;
  }
}

export const workflowEngine = new WorkflowEngine();
