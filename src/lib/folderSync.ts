import type { AppData } from '@/types'

export const AUTO_BACKUP_FILENAME = '团队任务协调台_自动备份.json'
const DATABASE_NAME = 'team-task-coordinator:folder-sync'
const STORE_NAME = 'handles'
const HANDLE_KEY = 'backup-directory'

export type FolderSyncStatus = 'unsupported' | 'disabled' | 'connecting' | 'enabled' | 'permission' | 'error'

export interface FolderSyncState {
  status: FolderSyncStatus
  folderName?: string
  lastSyncedAt?: string
  message?: string
  persistent: boolean
}

export type BackupDirectoryHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>
}

declare global {
  interface Window {
    showDirectoryPicker?: (options?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<BackupDirectoryHandle>
  }
}

export function supportsFolderSync(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

export function initialFolderSyncState(): FolderSyncState {
  return { status: supportsFolderSync() ? 'disabled' : 'unsupported', persistent: false }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('无法打开文件夹授权存储'))
    request.onblocked = () => reject(new Error('文件夹授权存储正被其他页面占用'))
  })
}

export async function loadDirectoryHandle(): Promise<BackupDirectoryHandle | undefined> {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(HANDLE_KEY)
      request.onsuccess = () => resolve(request.result as BackupDirectoryHandle | undefined)
      request.onerror = () => reject(request.error ?? new Error('无法读取文件夹授权'))
    })
  } finally {
    database.close()
  }
}

async function storeDirectoryHandle(handle: BackupDirectoryHandle): Promise<void> {
  const database = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(handle, HANDLE_KEY)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('无法保存文件夹授权'))
      transaction.onabort = () => reject(transaction.error ?? new Error('文件夹授权保存已中止'))
    })
  } finally {
    database.close()
  }
}

export async function forgetDirectoryHandle(): Promise<void> {
  const database = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).delete(HANDLE_KEY)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error('无法移除文件夹授权'))
      transaction.onabort = () => reject(transaction.error ?? new Error('移除文件夹授权已中止'))
    })
  } finally {
    database.close()
  }
}

export async function chooseBackupDirectory(): Promise<BackupDirectoryHandle> {
  if (!window.showDirectoryPicker) throw new Error('当前浏览器不支持文件夹自动写入')
  return window.showDirectoryPicker({ id: 'team-task-backup', mode: 'readwrite' })
}

export async function persistDirectoryHandle(handle: BackupDirectoryHandle): Promise<{ persistent: boolean; warning?: string }> {
  try {
    await storeDirectoryHandle(handle)
    return { persistent: true }
  } catch {
    return { persistent: false, warning: '浏览器未能持久保存文件夹授权；本页仍可同步，刷新后需要重新选择文件夹。' }
  }
}

export async function queryDirectoryPermission(handle: BackupDirectoryHandle): Promise<PermissionState> {
  if (!handle.queryPermission) return 'prompt'
  return handle.queryPermission({ mode: 'readwrite' })
}

export async function requestDirectoryPermission(handle: BackupDirectoryHandle): Promise<PermissionState> {
  if (!handle.requestPermission) return 'denied'
  return handle.requestPermission({ mode: 'readwrite' })
}

export async function writeAutoBackup(handle: BackupDirectoryHandle, data: AppData): Promise<void> {
  const file = await handle.getFileHandle(AUTO_BACKUP_FILENAME, { create: true })
  const writable = await file.createWritable()
  try {
    await writable.write(JSON.stringify(data, null, 2))
    await writable.close()
  } catch (error) {
    try { await writable.abort() } catch { /* 保留原始写入错误。 */ }
    throw error
  }
}

export function folderErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return '文件夹不可写，请检查授权或重新选择文件夹'
}
