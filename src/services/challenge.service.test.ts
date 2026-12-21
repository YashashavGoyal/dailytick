import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ChallengeService } from './challenge.service.js';
import { ChallengeRepository } from '../repositories/challenge.repository.js';
import type { DailyChallengeOutput } from '../types/index.js';

vi.mock('../repositories/challenge.repository.js', () => ({
  ChallengeRepository: {
    create: vi.fn(),
    findById: vi.fn(),
    findAllByUser: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

function makeChallenge(overrides: Partial<DailyChallengeOutput> = {}): DailyChallengeOutput {
  const now = new Date();
  return {
    id: '00000000-0000-0000-0000-000000000010',
    userId: 'user-1',
    title: 'Finish 3 Q1 tasks',
    description: null,
    challengeDate: '2026-12-21',
    targetCount: 3,
    currentCount: 0,
    isCompleted: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('ChallengeService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('increments progress and marks challenge completed when targetCount is reached', async () => {
    vi.mocked(ChallengeRepository.findById).mockResolvedValue(
      makeChallenge({ currentCount: 2, targetCount: 3, isCompleted: false })
    );
    vi.mocked(ChallengeRepository.update).mockImplementation(async (_id, _uid, data) =>
      makeChallenge({
        currentCount: data.currentCount ?? 3,
        isCompleted: data.isCompleted ?? true,
        completedAt: data.completedAt ?? new Date(),
      })
    );

    const updated = await ChallengeService.updateChallenge('00000000-0000-0000-0000-000000000010', 'user-1', {
      increment: 1,
    });

    expect(updated.currentCount).toBe(3);
    expect(updated.isCompleted).toBe(true);
    expect(ChallengeRepository.update).toHaveBeenCalledWith(
      '00000000-0000-0000-0000-000000000010',
      'user-1',
      expect.objectContaining({
        currentCount: 3,
        isCompleted: true,
      })
    );
  });
});
