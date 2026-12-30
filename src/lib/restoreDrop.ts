import { AUTO_BACKUP_FILENAME } from '@/lib/folderSync'

interface DroppedFileSystemHandle {
  kind: 'file' | 'directory'
  name: string
  getFile?: () => Promise<File>
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<DroppedFileSystemHandle>
}

interface LegacyEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?: (success: (file: File) => void, failure?: (error: DOMException) => void) => void
  getFile?: (path: string, options: { create: boolean }, success: (entry: LegacyEntry) => void, failure?: (error: DOMException) => void) => void
}

type DroppedItem = Omit<DataTransferItem, 'webkitGetAsEntry'> & {
  getAsFileSystemHandle?: () => Promise<DroppedFileSystemHandle | null>
  webkitGetAsEntry?: () => LegacyEntry | null
}

function ensureJson(file: File): File {
  if (!file.name.toLowerCase().endsWith('.json')) throw new Error('请拖入 JSON 备份文件，或包含自动备份 JSON 的文件夹')
  return file
}

async function fileFromLegacyEntry(entry: LegacyEntry): Promise<File> {
  if (entry.isDirectory) {
    if (!entry.getFile) throw new Error('当前浏览器无法读取拖入的文件夹，请改为选择 JSON 文件')
    const child = await new Promise<LegacyEntry>((resolve, reject) => {
      entry.getFile!(AUTO_BACKUP_FILENAME, { create: false }, resolve, reject)
    })
    return fileFromLegacyEntry(child)
  }
  if (!entry.isFile || !entry.file) throw new Error('拖入内容不是可读取的文件或文件夹')
  const file = await new Promise<File>((resolve, reject) => entry.file!(resolve, reject))
  return ensureJson(file)
}

async function fileFromHandle(handle: DroppedFileSystemHandle): Promise<File> {
  if (handle.kind === 'directory') {
    try {
      const child = await handle.getFileHandle(AUTO_BACKUP_FILENAME)
      return fileFromHandle(child)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        throw new Error(`文件夹中找不到 ${AUTO_BACKUP_FILENAME}，请确认选择的是自动备份文件夹`)
      }
      throw error
    }
  }
  if (!handle.getFile) throw new Error('当前浏览器无法读取拖入的文件，请改为选择 JSON 文件')
  return ensureJson(await handle.getFile())
}

/** 在 drop 事件的同步处理阶段取得句柄，再异步读取，避免 DataTransfer 失效。 */
export async function getDroppedBackupFile(dataTransfer: DataTransfer): Promise<File> {
  const items = Array.from(dataTransfer.items) as DroppedItem[]
  if (items.length !== 1 || items[0]?.kind !== 'file') {
    if (!items.length && dataTransfer.files.length === 1) return ensureJson(dataTransfer.files[0])
    throw new Error('一次只能拖入一个 JSON 文件或一个自动备份文件夹')
  }
  const item = items[0]
  if (item.getAsFileSystemHandle) {
    const handle = await item.getAsFileSystemHandle()
    if (handle) return fileFromHandle(handle)
  }
  const entry = item.webkitGetAsEntry?.()
  if (entry) {
    try {
      return await fileFromLegacyEntry(entry)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') {
        throw new Error(`文件夹中找不到 ${AUTO_BACKUP_FILENAME}，请确认选择的是自动备份文件夹`)
      }
      throw error
    }
  }
  const file = item.getAsFile()
  if (file) return ensureJson(file)
  throw new Error('当前浏览器无法读取拖入内容，请改为选择 JSON 文件')
}
