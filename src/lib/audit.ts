import "server-only";
import { auditLog } from "@/db/schema";
import { db } from "@/lib/db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Transaction;

export type AuditEntry = {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | number;
  metadata?: Record<string, unknown> | null;
};

/**
 * Writes one audit row. Mutations pass their transaction so the audit entry
 * commits or rolls back with the change it describes.
 */
export async function writeAuditLog(
  entry: AuditEntry,
  executor: Executor = db,
): Promise<void> {
  await executor.insert(auditLog).values({
    actorUserId: entry.actorUserId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: String(entry.entityId),
    metadata: entry.metadata ?? null,
  });
}
