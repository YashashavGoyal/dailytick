import { eq, and, desc } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { dailyChallenges, type DailyChallenge, type NewDailyChallenge } from '../../db/schema.js';

export class ChallengeRepository {
  static async create(userId: string, data: Omit<NewDailyChallenge, 'userId'>): Promise<DailyChallenge> {
    const [challenge] = await db
      .insert(dailyChallenges)
      .values({
        userId,
        ...data,
      })
      .returning();

    return challenge;
  }

  static async findById(id: string, userId: string): Promise<DailyChallenge | undefined> {
    const [challenge] = await db
      .select()
      .from(dailyChallenges)
      .where(and(eq(dailyChallenges.id, id), eq(dailyChallenges.userId, userId)))
      .limit(1);

    return challenge;
  }

  static async findByDate(userId: string, challengeDate: string): Promise<DailyChallenge[]> {
    return await db
      .select()
      .from(dailyChallenges)
      .where(and(eq(dailyChallenges.userId, userId), eq(dailyChallenges.challengeDate, challengeDate)))
      .orderBy(desc(dailyChallenges.createdAt));
  }

  static async findAllByUser(userId: string): Promise<DailyChallenge[]> {
    return await db
      .select()
      .from(dailyChallenges)
      .where(eq(dailyChallenges.userId, userId))
      .orderBy(desc(dailyChallenges.challengeDate), desc(dailyChallenges.createdAt));
  }

  static async update(
    id: string,
    userId: string,
    updateData: Partial<NewDailyChallenge>
  ): Promise<DailyChallenge | undefined> {
    const [updated] = await db
      .update(dailyChallenges)
      .set({
        ...updateData,
        updatedAt: new Date(),
      })
      .where(and(eq(dailyChallenges.id, id), eq(dailyChallenges.userId, userId)))
      .returning();

    return updated;
  }

  static async delete(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(dailyChallenges)
      .where(and(eq(dailyChallenges.id, id), eq(dailyChallenges.userId, userId)));

    return result.rowCount !== null && result.rowCount > 0;
  }
}
