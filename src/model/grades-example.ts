import type { Gradebook } from './grades'

export const exampleGradebook: Gradebook = {
  portraitGpa: 3.728,
  semesters: [
    { id: 'autumn', name: '2026–2027 学年第一学期' },
    { id: 'spring', name: '2025–2026 学年第二学期' },
  ],
  grades: [
    { id: 'math-new', semesterId: 'autumn', course: '高等数学', credits: 4, point: 4.0, score: 92,
      detail: '平时成绩 90 · 期末成绩 93', rank: '8/76' },
    { id: 'algorithm', semesterId: 'autumn', course: '数据结构', credits: 3, point: 3.7, score: 86,
      detail: '实验 92 · 期末成绩 83', rank: '16/68' },
    { id: 'practice', semesterId: 'autumn', course: '工程实践', credits: 1, point: null, score: '通过' },
    { id: 'math-old', semesterId: 'spring', course: '高等数学', credits: 4, point: 2.7, score: 76 },
    { id: 'english', semesterId: 'spring', course: '大学英语', credits: 2, point: 3.3, score: 84, rank: '13/43' },
    { id: 'training', semesterId: 'spring', course: '学术规范', credits: 0, point: null, score: 100 },
    { id: 'seminar', semesterId: 'spring', course: '专业导论', credits: null, point: null, score: null },
  ],
}
