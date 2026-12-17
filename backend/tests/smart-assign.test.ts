import { describe, it, expect } from 'vitest';

describe('Smart Task Assignment Recommendation Engine', () => {
  const calculateCompositeScore = (
    skillMatchScore: number,
    capacityScore: number,
    availabilityScore: number,
    prioritySuitability: number
  ) => {
    return Math.round(
      skillMatchScore * 0.4 +
      capacityScore * 0.35 +
      availabilityScore * 0.15 +
      prioritySuitability * 0.1
    );
  };

  it('correctly weights the 4 evaluation factors', () => {
    // Perfect candidate
    const perfectScore = calculateCompositeScore(100, 100, 100, 100);
    expect(perfectScore).toBe(100);

    // Candidate A: High skill (90), balanced capacity (85), good availability (80), standard priority (70)
    // 90*0.4 (36) + 85*0.35 (29.75) + 80*0.15 (12) + 70*0.10 (7) = 84.75 -> 85
    const candidateAScore = calculateCompositeScore(90, 85, 80, 70);
    expect(candidateAScore).toBe(85);

    // Candidate B: Low capacity (20), High skill (100)
    // 100*0.4 (40) + 20*0.35 (7) + 80*0.15 (12) + 70*0.10 (7) = 66
    const candidateBScore = calculateCompositeScore(100, 20, 80, 70);
    expect(candidateBScore).toBe(66);

    // Candidate A ranks higher due to healthier capacity
    expect(candidateAScore).toBeGreaterThan(candidateBScore);
  });

  it('ranks multiple candidates deterministically', () => {
    const candidates = [
      { name: 'Alice', score: calculateCompositeScore(85, 80, 90, 80) }, // 34 + 28 + 13.5 + 8 = 83.5 -> 84
      { name: 'Bob', score: calculateCompositeScore(95, 90, 95, 90) },   // 38 + 31.5 + 14.25 + 9 = 92.75 -> 93
      { name: 'Charlie', score: calculateCompositeScore(60, 50, 60, 60) }, // 24 + 17.5 + 9 + 6 = 56.5 -> 57
    ];

    candidates.sort((a, b) => b.score - a.score);

    expect(candidates[0].name).toBe('Bob');
    expect(candidates[1].name).toBe('Alice');
    expect(candidates[2].name).toBe('Charlie');
  });
});

