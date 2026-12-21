import { eq, and, gte, asc } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { efficiencyMetrics, type EfficiencyMetric } from '../../db/schema.js';

export interface DailyMetricPayload {
  tasksCompleted: number;
  tasksCreated: number;
  totalTimeSpent: number;
  completionRate: number;
  averageTaskTime: number;
}

export class EfficiencyRepository {
  static async upsertDailyMetric(
    userId: string,
    dayStart: Date,
    payload: DailyMetricPayload
  ): Promise<void> {
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const existing = await db
      .select()
      .from(efficiencyMetrics)
      .where(
        and(
          eq(efficiencyMetrics.userId, userId),
          gte(efficiencyMetrics.date, dayStart)
        )
      );

    const todayRow = existing.find((row) => new Date(row.date) < dayEnd);
    if (todayRow) {
      await db
        .update(efficiencyMetrics)
        .set(payload)
        .where(eq(efficiencyMetrics.id, todayRow.id));
    } else {
      await db.insert(efficiencyMetrics).values({
        userId,
        date: dayStart,
        ...payload,
      });
    }
  }

  static async findRecentByUser(userId: string, days = 7): Promise<EfficiencyMetric[]> {
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (days - 1));

    return await db
      .select()
      .from(efficiencyMetrics)
      .where(and(eq(efficiencyMetrics.userId, userId), gte(efficiencyMetrics.date, cutoff)))
      .orderBy(asc(efficiencyMetrics.date));
  }
}
