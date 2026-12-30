export function localDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

export function dateFromIso(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : localDate(date)
}

export function formatDate(value?: string): string {
  if (!value) return '未设置'
  if (!isValidDateString(value)) return value
  const [year, month, day] = value.split('-')
  return `${year}.${month}.${day}`
}

export function formatDateTime(value?: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date).replaceAll('/', '.')
}

export function formatTime(value?: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date)
}

export function fileDateTime(date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${localDate(date)}_${hours}${minutes}`
}

export function isOverdue(dueDate: string | undefined, status: 'pending' | 'completed', today = localDate()): boolean {
  return status === 'pending' && Boolean(dueDate && dueDate < today)
}

export function isDueToday(dueDate: string | undefined, status: 'pending' | 'completed', today = localDate()): boolean {
  return status === 'pending' && dueDate === today
}

export function compareDates(a?: string, b?: string): number {
  if (!a && !b) return 0
  if (!a) return 1
  if (!b) return -1
  return a.localeCompare(b)
}

export function fullChineseDate(date = new Date()): string {
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(date)
}
