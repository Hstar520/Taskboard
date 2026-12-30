import type { AppData, AssigneeView, Member, Task, TaskFilters } from '@/types'
import { isDueToday, isOverdue, localDate } from '@/utils/dates'

export function getAssignee(task: Task, members: Member[]): AssigneeView {
  const member = members.find((item) => item.id === task.assigneeId)
  return member
    ? { name: member.name, role: member.role, isDeleted: false }
    : { name: task.assigneeNameSnapshot, role: task.assigneeRoleSnapshot, isDeleted: true }
}

export function filterTasks(tasks: Task[], members: Member[], filters: TaskFilters): Task[] {
  const keyword = filters.keyword.trim().toLocaleLowerCase('zh-CN')
  const today = localDate()
  return tasks.filter((task) => {
    const assignee = getAssignee(task, members)
    if (keyword && ![task.title, task.details, task.note ?? '', assignee.name, assignee.role].some((text) => text.toLocaleLowerCase('zh-CN').includes(keyword))) return false
    if (filters.assigneeId && task.assigneeId !== filters.assigneeId) return false
    if (filters.status !== 'all' && task.status !== filters.status) return false
    if (filters.dueFrom && (!task.dueDate || task.dueDate < filters.dueFrom)) return false
    if (filters.dueTo && (!task.dueDate || task.dueDate > filters.dueTo)) return false
    if (filters.due === 'today' && !isDueToday(task.dueDate, task.status, today)) return false
    if (filters.due === 'overdue' && !isOverdue(task.dueDate, task.status, today)) return false
    if (filters.due === 'none' && task.dueDate) return false
    return true
  })
}

export function taskCounts(data: AppData) {
  return {
    pending: data.tasks.filter((task) => task.status === 'pending').length,
    completed: data.tasks.filter((task) => task.status === 'completed').length,
    today: data.tasks.filter((task) => isDueToday(task.dueDate, task.status)).length,
    overdue: data.tasks.filter((task) => isOverdue(task.dueDate, task.status)).length,
  }
}
