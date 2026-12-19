/**
 * @module-note lib/audit.ts
 * 后台治理操作审计：写入失败不影响主流程。
 */
import { prisma } from "./db";

/** 记录一条后台治理操作日志。 */
export async function writeAudit(
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  detail?: string,
) {
  try {
    const actor = await prisma.user.findUnique({
      where: { id: actorId },
      select: { username: true, nickname: true },
    });
    await prisma.auditLog.create({
      data: {
        actorId,
        actorName: actor ? actor.nickname || actor.username : null,
        action,
        entity,
        entityId,
        detail: detail ? detail.slice(0, 500) : null,
      },
    });
  } catch {
    // 审计失败不影响主业务。
  }
}
