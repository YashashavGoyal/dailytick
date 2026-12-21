import { ChallengeRepository } from '../repositories/challenge.repository.js';
import type { ChallengeInput, ChallengeUpdateInput, DailyChallengeOutput } from '../types/index.js';

export function getLocalDateKey(date = new Date(), tzOffsetMinutes?: number): string {
  if (typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)) {
    const shifted = new Date(date.getTime() - tzOffsetMinutes * 60_000);
    const year = shifted.getUTCFullYear();
    const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export class ChallengeService {
  static async createChallenge(userId: string, data: ChallengeInput): Promise<DailyChallengeOutput> {
    const challengeDate = data.challengeDate || getLocalDateKey();
    return await ChallengeRepository.create(userId, {
      title: data.title,
      description: data.description ?? null,
      challengeDate,
      targetCount: data.targetCount ?? 1,
      currentCount: 0,
      isCompleted: false,
      completedAt: null,
    });
  }

  static async getChallenges(userId: string, dateStr?: string) {
    const targetDate = dateStr || getLocalDateKey();
    const all = await ChallengeRepository.findAllByUser(userId);

    const todayChallenges = all.filter((c) => c.challengeDate === targetDate);
    const historyChallenges = all.filter((c) => c.challengeDate !== targetDate).slice(0, 20);

    return {
      date: targetDate,
      today: todayChallenges,
      history: historyChallenges,
    };
  }

  static async updateChallenge(
    id: string,
    userId: string,
    data: ChallengeUpdateInput
  ): Promise<DailyChallengeOutput> {
    const existing = await ChallengeRepository.findById(id, userId);
    if (!existing) {
      throw new Error('Challenge not found or unauthorized');
    }

    const nextTarget = data.targetCount ?? existing.targetCount;
    let nextCount = data.currentCount ?? existing.currentCount;

    if (typeof data.increment === 'number') {
      nextCount = Math.max(0, Math.min(nextTarget, existing.currentCount + data.increment));
    }

    let nextCompleted = existing.isCompleted;
    if (typeof data.isCompleted === 'boolean') {
      nextCompleted = data.isCompleted;
      if (nextCompleted && nextCount < nextTarget) {
        nextCount = nextTarget;
      } else if (!nextCompleted && nextCount >= nextTarget) {
        nextCount = Math.max(0, nextTarget - 1);
      }
    } else if (data.currentCount !== undefined || data.increment !== undefined || data.targetCount !== undefined) {
      nextCount = Math.max(0, Math.min(nextTarget, nextCount));
      nextCompleted = nextCount >= nextTarget;
    }

    const completedAt =
      nextCompleted && !existing.completedAt
        ? new Date()
        : !nextCompleted
          ? null
          : existing.completedAt;

    const updated = await ChallengeRepository.update(id, userId, {
      title: data.title ?? existing.title,
      description: data.description !== undefined ? data.description : existing.description,
      targetCount: nextTarget,
      currentCount: nextCount,
      isCompleted: nextCompleted,
      completedAt,
    });

    if (!updated) {
      throw new Error('Challenge not found or unauthorized');
    }
    return updated;
  }

  static async deleteChallenge(id: string, userId: string): Promise<boolean> {
    const deleted = await ChallengeRepository.delete(id, userId);
    if (!deleted) {
      throw new Error('Challenge not found or unauthorized');
    }
    return true;
  }
}
