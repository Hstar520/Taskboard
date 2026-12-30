import type { AppData, ChangeLog, Member, Task } from '@/types'
import { nowIso } from '@/utils/dates'

export const STORAGE_KEY = 'team-task-coordinator:data'
export const SCHEMA_VERSION = 1 as const

export function createEmptyData(): AppData {
  return { schemaVersion: SCHEMA_VERSION, boardName: '团队任务协调台', members: [], tasks: [], changeLogs: [], updatedAt: nowIso() }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredStrings(value: Record<string, unknown>, fields: string[]): boolean {
  return fields.every((field) => typeof value[field] === 'string')
}

function validateMember(value: unknown): value is Member {
  return isObject(value) && requiredStrings(value, ['id', 'name', 'role', 'createdAt', 'updatedAt']) && Boolean(value.id && value.name && value.role)
}

function validateTask(value: unknown): value is Task {
  if (!isObject(value) || !requiredStrings(value, ['id', 'title', 'details', 'assigneeId', 'assigneeNameSnapshot', 'assigneeRoleSnapshot', 'createdAt', 'updatedAt'])) return false
  if (value.status !== 'pending' && value.status !== 'completed') return false
  if (!value.id || !value.title || !value.assigneeId) return false
  if (value.status === 'completed' && typeof value.completedDate !== 'string') return false
  return ['dueDate', 'completedDate', 'note', 'lastExportedAt'].every((key) => value[key] === undefined || typeof value[key] === 'string')
}

function validateLog(value: unknown): value is ChangeLog {
  return isObject(value) && requiredStrings(value, ['id', 'taskId', 'type', 'summary', 'at']) && ['created', 'updated', 'completed', 'reopened', 'exported'].includes(String(value.type))
}

export function migrateAndValidate(input: unknown): AppData {
  if (!isObject(input)) throw new Error('文件内容不是有效的任务板对象')
  const version = input.schemaVersion ?? 0
  if (version !== 0 && version !== SCHEMA_VERSION) throw new Error(`不支持的数据格式版本：${String(version)}`)
  if (!Array.isArray(input.members) || !Array.isArray(input.tasks)) throw new Error('缺少成员或任务数据')
  if (!input.members.every(validateMember)) throw new Error('成员字段缺失或格式不正确')
  if (!input.tasks.every(validateTask)) throw new Error('任务字段缺失、日期不完整或状态不受支持')
  const logs = input.changeLogs === undefined ? [] : input.changeLogs
  if (!Array.isArray(logs) || !logs.every(validateLog)) throw new Error('变更记录格式不正确')
  if (input.boardName !== undefined && typeof input.boardName !== 'string') throw new Error('任务板名称格式不正确')
  const memberIds = new Set(input.members.map((member) => member.id))
  if (memberIds.size !== input.members.length) throw new Error('成员 ID 存在重复')
  const taskIds = new Set(input.tasks.map((task) => task.id))
  if (taskIds.size !== input.tasks.length) throw new Error('任务 ID 存在重复')
  const tasks = input.tasks.map((task) => {
    const currentTask: Task & { lastExportedAt?: string; assignedDate?: string } = { ...task }
    delete currentTask.lastExportedAt
    delete currentTask.assignedDate
    return { ...currentTask, dueDate: currentTask.dueDate || undefined, note: currentTask.note || undefined }
  })
  return {
    schemaVersion: SCHEMA_VERSION,
    boardName: input.boardName || '团队任务协调台',
    members: input.members,
    tasks,
    changeLogs: logs,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : nowIso(),
  }
}

export interface LoadResult {
  data: AppData
  error?: string
}

export function loadAppData(): LoadResult {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { data: createEmptyData() }
    return { data: migrateAndValidate(JSON.parse(raw)) }
  } catch (error) {
    return { data: createEmptyData(), error: error instanceof Error ? `本机数据读取失败：${error.message}。请从 JSON 备份恢复。` : '本机数据读取失败，请从 JSON 备份恢复。' }
  }
}

export function saveAppData(data: AppData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function downloadBlob(content: BlobPart, type: string, filename: string): void {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

