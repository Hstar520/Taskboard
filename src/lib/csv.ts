import type { Member, Task } from '@/types'
import { downloadBlob } from '@/lib/storage'
import { fileDateTime } from '@/utils/dates'

const headers = ['任务 ID', '任务名称', '任务内容', '负责人姓名', '职位', '截止日期', '完成状态', '完成日期', '最近修改时间', '备注']

export function escapeCsvCell(value: unknown): string {
  const text = value === undefined || value === null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function tasksToCsv(tasks: Task[], members: Member[]): string {
  const rows = tasks.map((task) => {
    const member = members.find((item) => item.id === task.assigneeId)
    return [
      task.id, task.title, task.details,
      member?.name ?? task.assigneeNameSnapshot,
      member?.role ?? task.assigneeRoleSnapshot,
      task.dueDate ?? '',
      task.status === 'completed' ? '已完成' : '未完成', task.completedDate ?? '',
      task.updatedAt, task.note ?? '',
    ].map(escapeCsvCell).join(',')
  })
  return `\uFEFF${headers.map(escapeCsvCell).join(',')}\r\n${rows.join('\r\n')}\r\n`
}

export function exportTasksCsv(tasks: Task[], members: Member[]): string {
  const filename = `任务记录_${fileDateTime()}_${tasks.length}条.csv`
  downloadBlob(tasksToCsv(tasks, members), 'text/csv;charset=utf-8', filename)
  return filename
}
