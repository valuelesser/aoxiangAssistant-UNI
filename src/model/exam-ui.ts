import type { Exam } from './exams'

export function showExamDetails(exam: Exam) {
  const time = `${exam.date} ${exam.startTime}${exam.endTime ? `–${exam.endTime}` : ''}`
  const content = [time, exam.type, exam.location, exam.seat ? `座位 ${exam.seat}` : ''].filter(Boolean).join('\n')
  uni.showModal({ title: exam.name, content, showCancel: false })
}
