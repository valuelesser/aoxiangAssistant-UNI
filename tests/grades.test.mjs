import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bestGrades, weightedScore } from '../src/model/grades.ts'

test('keeps the highest numeric result for a retake and breaks numerical ties by grade point', () => {
  const original = { id: 'original', course: ' Data   Structures ', score: 76, point: 3.3, credits: 3 }
  const retake = { ...original, id: 'retake', course: 'data structures', score: 92, point: 3.7 }
  const tied = { ...retake, id: 'tied', point: 3.8 }
  const passing = { ...retake, id: 'pass', score: '通过', point: 4 }
  assert.deepEqual(bestGrades([original, retake, tied, passing]), [tied])
})

test('weights only numeric scores with positive credits and includes a numeric zero', () => {
  assert.equal(weightedScore([
    { score: 90, credits: 3 }, { score: 0, credits: 1 }, { score: '通过', credits: 2 },
    { score: 100, credits: 0 }, { score: null, credits: 2 }, { score: 86, credits: null },
  ]), 67.5)
  assert.equal(weightedScore([{ score: '通过', credits: 1 }]), null)
})
