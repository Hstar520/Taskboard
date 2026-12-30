export type TaskStatus = 'pending' | 'completed'

export interface Member {
  id: string
  name: string
  role: string
  createdAt: string
  updatedAt: string
}

export interface Task {
  id: string
  title: string
  details: string
  assigneeId: string
  assigneeNameSnapshot: string
  assigneeRoleSnapshot: string
  dueDate?: string
  status: TaskStatus
  completedDate?: string
  note?: string
  createdAt: string
  updatedAt: string
}

export type ChangeType = 'created' | 'updated' | 'completed' | 'reopened' | 'exported'

export interface ChangeLog {
  id: string
  taskId: string
  type: ChangeType
  summary: string
  at: string
}

export interface AppData {
  schemaVersion: 1
  boardName: string
  members: Member[]
  tasks: Task[]
  changeLogs: ChangeLog[]
  updatedAt: string
}

export type TaskDraft = Pick<Task, 'title' | 'details' | 'assigneeId' | 'dueDate' | 'note'>
export type MemberDraft = Pick<Member, 'name' | 'role'>

export interface AssigneeView {
  name: string
  role: string
  isDeleted: boolean
}

export type StatusFilter = 'all' | TaskStatus

export interface TaskFilters {
  keyword: string
  assigneeId: string
  status: StatusFilter
  dueFrom: string
  dueTo: string
  due: 'all' | 'today' | 'overdue' | 'none'
}

export const emptyFilters: TaskFilters = {
  keyword: '',
  assigneeId: '',
  status: 'all',
  dueFrom: '',
  dueTo: '',
  due: 'all',
}
