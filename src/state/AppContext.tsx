/* eslint-disable react-refresh/only-export-components -- 上下文 Provider 与 useApp 必须共享同一实例。 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { exportTasksCsv } from '@/lib/csv'
import { chooseBackupDirectory, folderErrorMessage, forgetDirectoryHandle, initialFolderSyncState, loadDirectoryHandle, persistDirectoryHandle, queryDirectoryPermission, requestDirectoryPermission, supportsFolderSync, writeAutoBackup, type BackupDirectoryHandle, type FolderSyncState } from '@/lib/folderSync'
import { loadAppData, saveAppData } from '@/lib/storage'
import type { AppData, MemberDraft, TaskDraft } from '@/types'
import { createId } from '@/utils/id'
import { nowIso } from '@/utils/dates'

export type ToastKind = 'success' | 'error' | 'info'
interface Toast { id: string; message: string; kind: ToastKind }
interface SaveState { status: 'saved' | 'error'; at: string; message?: string }

interface AppContextValue {
  data: AppData
  saveState: SaveState
  toasts: Toast[]
  notify: (message: string, kind?: ToastKind) => void
  dismissToast: (id: string) => void
  saveTask: (draft: TaskDraft, taskId?: string) => boolean
  saveMember: (draft: MemberDraft, memberId?: string) => void
  deleteMember: (memberId: string) => boolean
  deleteTasks: (taskIds: string[]) => void
  completeTask: (taskId: string, completedDate: string) => void
  reopenTask: (taskId: string, assigneeId?: string) => void
  exportTasks: (taskIds: string[]) => void
  restoreJson: (data: AppData) => void
  updateBoardName: (name: string) => void
  folderSync: FolderSyncState
  enableFolderSync: () => Promise<boolean>
  changeFolderSync: () => Promise<boolean>
  resumeFolderSync: () => Promise<boolean>
  disableFolderSync: () => Promise<void>
  syncFolderNow: () => Promise<boolean>
  selectedTaskId?: string
  openTask: (id: string) => void
  closeTask: () => void
  taskFormOpen: boolean
  editingTaskId?: string
  newTaskAssigneeId?: string
  openNewTask: (assigneeId?: string) => void
  openEditTask: (id: string) => void
  closeTaskForm: () => void
  completingTaskId?: string
  requestComplete: (id: string) => void
  closeComplete: () => void
  reopeningTaskId?: string
  requestReopen: (id: string) => void
  closeReopen: () => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(loadAppData)
  const [data, setData] = useState<AppData>(initial.data)
  const [saveState, setSaveState] = useState<SaveState>({ status: 'saved', at: initial.data.updatedAt })
  const [toasts, setToasts] = useState<Toast[]>([])
  const [folderSync, setFolderSync] = useState<FolderSyncState>(initialFolderSyncState)
  const dirty = useRef(false)
  const latestData = useRef(data)
  const directoryRef = useRef<BackupDirectoryHandle | undefined>(undefined)
  const folderConnected = useRef(false)
  const syncGeneration = useRef(0)
  const syncQueue = useRef<Promise<void>>(Promise.resolve())
  const [selectedTaskId, setSelectedTaskId] = useState<string>()
  const [taskFormOpen, setTaskFormOpen] = useState(false)
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState<string>()
  const [editingTaskId, setEditingTaskId] = useState<string>()
  const [completingTaskId, setCompletingTaskId] = useState<string>()
  const [reopeningTaskId, setReopeningTaskId] = useState<string>()

  const dismissToast = useCallback((id: string) => setToasts((items) => items.filter((item) => item.id !== id)), [])
  const notify = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = createId()
    setToasts((items) => [...items.slice(-2), { id, message, kind }])
    window.setTimeout(() => dismissToast(id), 4500)
  }, [dismissToast])

  useEffect(() => { latestData.current = data }, [data])

  const enqueueFolderSync = useCallback((snapshot: AppData, withToast = false): Promise<boolean> => {
    const handle = directoryRef.current
    if (!handle || !folderConnected.current) return Promise.resolve(false)
    const generation = syncGeneration.current
    const result = syncQueue.current.then(async () => {
      if (generation !== syncGeneration.current || !folderConnected.current) return false
      try {
        await writeAutoBackup(handle, snapshot)
        if (generation !== syncGeneration.current) return false
        setFolderSync((previous) => ({
          ...previous,
          status: 'enabled',
          folderName: handle.name,
          lastSyncedAt: nowIso(),
          message: previous.persistent ? undefined : previous.message,
        }))
        if (withToast) notify(`文件夹自动备份已更新：${handle.name}`)
        return true
      } catch (error) {
        const permissionLost = error instanceof Error && error.name === 'NotAllowedError'
        const message = permissionLost ? '文件夹写入授权已失效，请点击“恢复授权”。' : folderErrorMessage(error)
        if (generation === syncGeneration.current) {
          setFolderSync((previous) => ({ ...previous, status: permissionLost ? 'permission' : 'error', folderName: handle.name, message }))
        }
        if (withToast) notify(`自动备份失败：${message}`, 'error')
        return false
      }
    })
    syncQueue.current = result.then(() => undefined)
    return result
  }, [notify])

  const connectFolder = useCallback(async (handle: BackupDirectoryHandle, successMessage: string): Promise<void> => {
    const snapshot = latestData.current
    await writeAutoBackup(handle, snapshot)
    const { persistent, warning } = await persistDirectoryHandle(handle)
    directoryRef.current = handle
    folderConnected.current = true
    syncGeneration.current += 1
    setFolderSync({ status: 'enabled', folderName: handle.name, lastSyncedAt: nowIso(), persistent, message: warning })
    notify(successMessage)
    if (snapshot.updatedAt !== latestData.current.updatedAt) void enqueueFolderSync(latestData.current)
  }, [enqueueFolderSync, notify])

  const enableFolderSync = useCallback(async (): Promise<boolean> => {
    if (!supportsFolderSync()) {
      notify('当前浏览器不支持文件夹自动写入，请使用 Chrome 或 Edge 启用自动备份', 'error')
      return false
    }
    setFolderSync({ status: 'connecting', persistent: false })
    try {
      const handle = await chooseBackupDirectory()
      await connectFolder(handle, `文件夹自动备份已开启并写入：${handle.name}`)
      return true
    } catch (error) {
      const cancelled = error instanceof Error && error.name === 'AbortError'
      const message = cancelled ? '未选择文件夹，自动备份未开启' : folderErrorMessage(error)
      setFolderSync({ status: cancelled ? 'disabled' : 'error', persistent: false, message: cancelled ? undefined : message })
      notify(message, cancelled ? 'info' : 'error')
      return false
    }
  }, [connectFolder, notify])

  const changeFolderSync = useCallback(async (): Promise<boolean> => {
    if (!directoryRef.current) return enableFolderSync()
    const previous = folderSync
    setFolderSync({ ...previous, status: 'connecting', message: '正在选择新文件夹；写入成功前仍使用原备份地址。' })
    try {
      const handle = await chooseBackupDirectory()
      await connectFolder(handle, `备份地址已更改，当前完整数据已写入：${handle.name}`)
      return true
    } catch (error) {
      const cancelled = error instanceof Error && error.name === 'AbortError'
      const message = cancelled ? `未更改备份文件夹，仍使用：${previous.folderName ?? '原文件夹'}` : `新文件夹写入失败，未更改备份地址：${folderErrorMessage(error)}`
      setFolderSync((current) => ({ ...previous, lastSyncedAt: current.lastSyncedAt ?? previous.lastSyncedAt, message: cancelled ? previous.message : message }))
      notify(message, cancelled ? 'info' : 'error')
      return false
    }
  }, [connectFolder, enableFolderSync, folderSync, notify])

  const resumeFolderSync = useCallback(async (): Promise<boolean> => {
    const handle = directoryRef.current
    if (!handle) return enableFolderSync()
    try {
      const permission = await requestDirectoryPermission(handle)
      if (permission !== 'granted') {
        setFolderSync((previous) => ({ ...previous, status: 'permission', message: '未获得文件夹写入授权，请恢复授权或重新选择文件夹。' }))
        notify('未获得文件夹写入授权', 'error')
        return false
      }
      folderConnected.current = true
      syncGeneration.current += 1
      setFolderSync({ status: 'enabled', folderName: handle.name, persistent: true })
      return await enqueueFolderSync(latestData.current, true)
    } catch (error) {
      const message = folderErrorMessage(error)
      setFolderSync((previous) => ({ ...previous, status: 'error', message }))
      notify(`恢复授权失败：${message}`, 'error')
      return false
    }
  }, [enableFolderSync, enqueueFolderSync, notify])

  const disableFolderSync = useCallback(async (): Promise<void> => {
    folderConnected.current = false
    syncGeneration.current += 1
    directoryRef.current = undefined
    setFolderSync({ status: supportsFolderSync() ? 'disabled' : 'unsupported', persistent: false })
    try {
      await forgetDirectoryHandle()
      notify('已停止文件夹自动备份，已存在的备份文件未删除')
    } catch (error) {
      notify(`本页已停止同步，但授权记录未能清除：${folderErrorMessage(error)}`, 'error')
    }
  }, [notify])

  const syncFolderNow = useCallback(async (): Promise<boolean> => {
    if (!directoryRef.current || !folderConnected.current) {
      notify('请先开启同步数据或恢复文件夹授权', 'error')
      return false
    }
    return enqueueFolderSync(latestData.current, true)
  }, [enqueueFolderSync, notify])

  useEffect(() => {
    if (!initial.error) return
    const frame = requestAnimationFrame(() => notify(initial.error!, 'error'))
    return () => cancelAnimationFrame(frame)
  }, [initial.error, notify])

  useEffect(() => {
    let active = true
    if (!supportsFolderSync()) return () => { active = false }
    void (async () => {
      try {
        const handle = await loadDirectoryHandle()
        if (!active || !handle) return
        directoryRef.current = handle
        const permission = await queryDirectoryPermission(handle)
        if (!active) return
        if (permission === 'granted') {
          folderConnected.current = true
          setFolderSync({ status: 'enabled', folderName: handle.name, persistent: true })
        } else {
          folderConnected.current = false
          setFolderSync({ status: 'permission', folderName: handle.name, persistent: true, message: '刷新后需要重新确认文件夹写入授权。' })
        }
      } catch (error) {
        if (active) setFolderSync({ status: 'error', persistent: false, message: `读取文件夹授权失败：${folderErrorMessage(error)}` })
      }
    })()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!dirty.current) return
    let frame = 0
    try {
      saveAppData(data)
      frame = requestAnimationFrame(() => setSaveState({ status: 'saved', at: data.updatedAt }))
    } catch (error) {
      const message = error instanceof Error ? error.message : '浏览器存储不可用或空间不足'
      frame = requestAnimationFrame(() => {
        setSaveState({ status: 'error', at: data.updatedAt, message })
        notify(`保存失败：${message}。请检查浏览器存储权限，并在“备份与恢复”中启用文件夹自动备份。`, 'error')
      })
    }
    void enqueueFolderSync(data)
    return () => { if (frame) cancelAnimationFrame(frame) }
  }, [data, enqueueFolderSync, notify])

  const commit = useCallback((updater: (previous: AppData) => AppData) => {
    dirty.current = true
    setData((previous) => ({ ...updater(previous), updatedAt: nowIso() }))
  }, [])

  const saveTask = useCallback((draft: TaskDraft, taskId?: string) => {
    const existing = data.tasks.find((task) => task.id === taskId)
    const member = data.members.find((item) => item.id === draft.assigneeId)
    if (!member) { notify('请选择一名当前成员作为负责人', 'error'); return false }
    const at = nowIso()
    if (existing) {
      const changes: Array<[keyof TaskDraft, string]> = [['title', '任务名称'], ['details', '任务内容'], ['assigneeId', '负责人'], ['dueDate', '截止日期'], ['note', '备注']]
      const changed = changes.filter(([key]) => (existing[key] ?? '') !== (draft[key] ?? '')).map(([, label]) => label)
      if (!changed.length) { notify('没有需要保存的更改', 'info'); return true }
      commit((previous) => ({
        ...previous,
        tasks: previous.tasks.map((task) => task.id === existing.id ? {
          ...task, ...draft, dueDate: draft.dueDate || undefined, note: draft.note || undefined,
          assigneeNameSnapshot: member.name, assigneeRoleSnapshot: member.role, updatedAt: at,
        } : task),
        changeLogs: [{ id: createId(), taskId: existing.id, type: 'updated', summary: `更新${changed.join('、')}`, at }, ...previous.changeLogs],
      }))
      notify('任务修改已保存')
    } else {
      const id = createId()
      commit((previous) => ({
        ...previous,
        tasks: [{ ...draft, id, dueDate: draft.dueDate || undefined, note: draft.note || undefined, assigneeNameSnapshot: member.name, assigneeRoleSnapshot: member.role, status: 'pending', createdAt: at, updatedAt: at }, ...previous.tasks],
        changeLogs: [{ id: createId(), taskId: id, type: 'created', summary: '创建任务，默认未完成', at }, ...previous.changeLogs],
      }))
      notify('任务已创建，默认未完成')
    }
    return true
  }, [commit, data.members, data.tasks, notify])

  const saveMember = useCallback((draft: MemberDraft, memberId?: string) => {
    const at = nowIso()
    if (memberId) {
      commit((previous) => ({ ...previous, members: previous.members.map((member) => member.id === memberId ? { ...member, ...draft, updatedAt: at } : member) }))
      notify('成员信息已更新，任务板已同步显示')
    } else {
      commit((previous) => ({ ...previous, members: [...previous.members, { ...draft, id: createId(), createdAt: at, updatedAt: at }] }))
      notify('成员已添加')
    }
  }, [commit, notify])

  const deleteMember = useCallback((memberId: string) => {
    commit((previous) => ({ ...previous, members: previous.members.filter((member) => member.id !== memberId) }))
    notify('成员已删除，关联任务仍保留姓名与职位快照')
    return true
  }, [commit, notify])

  const deleteTasks = useCallback((taskIds: string[]) => {
    const ids = new Set(taskIds)
    commit((previous) => ({ ...previous, tasks: previous.tasks.filter((task) => !ids.has(task.id)), changeLogs: previous.changeLogs.filter((log) => !ids.has(log.taskId)) }))
    setSelectedTaskId(undefined)
    notify(`已删除 ${taskIds.length} 条任务`)
  }, [commit, notify])

  const completeTask = useCallback((taskId: string, completedDate: string) => {
    const at = nowIso()
    commit((previous) => ({
      ...previous,
      tasks: previous.tasks.map((task) => task.id === taskId ? { ...task, status: 'completed', completedDate, updatedAt: at } : task),
      changeLogs: [{ id: createId(), taskId, type: 'completed', summary: `标记完成，完成日期 ${completedDate}`, at }, ...previous.changeLogs],
    }))
    setCompletingTaskId(undefined)
    notify('任务已标记完成，完成日期可再次修改')
  }, [commit, notify])

  const reopenTask = useCallback((taskId: string, assigneeId?: string) => {
    const at = nowIso()
    commit((previous) => ({
      ...previous,
      tasks: previous.tasks.map((task) => {
        if (task.id !== taskId) return task
        const member = previous.members.find((item) => item.id === (assigneeId || task.assigneeId))
        return { ...task, status: 'pending', completedDate: undefined, assigneeId: member?.id ?? task.assigneeId, assigneeNameSnapshot: member?.name ?? task.assigneeNameSnapshot, assigneeRoleSnapshot: member?.role ?? task.assigneeRoleSnapshot, updatedAt: at }
      }),
      changeLogs: [{ id: createId(), taskId, type: 'reopened', summary: '恢复为未完成', at }, ...previous.changeLogs],
    }))
    setReopeningTaskId(undefined)
    notify('任务已恢复为未完成')
  }, [commit, notify])

  const exportTasks = useCallback((taskIds: string[]) => {
    const selected = data.tasks.filter((task) => taskIds.includes(task.id))
    if (!selected.length) { notify('请至少选择一条任务记录', 'error'); return }
    try {
      exportTasksCsv(selected, data.members)
      notify(`CSV 任务记录已生成，共 ${selected.length} 条`)
    } catch (error) {
      notify(`CSV 生成失败：${error instanceof Error ? error.message : '浏览器下载不可用'}`, 'error')
    }
  }, [data.members, data.tasks, notify])

  const restoreJson = useCallback((restored: AppData) => {
    commit(() => restored)
    notify('完整备份已恢复，所有视图已更新')
  }, [commit, notify])

  const updateBoardName = useCallback((name: string) => {
    commit((previous) => ({ ...previous, boardName: name.trim() }))
    notify('任务板名称已保存')
  }, [commit, notify])

  const openNewTask = useCallback((assigneeId?: string) => { setEditingTaskId(undefined); setNewTaskAssigneeId(assigneeId); setTaskFormOpen(true) }, [])
  const openEditTask = useCallback((id: string) => { setNewTaskAssigneeId(undefined); setEditingTaskId(id); setTaskFormOpen(true) }, [])

  const value = useMemo<AppContextValue>(() => ({
    data, saveState, toasts, notify, dismissToast, saveTask, saveMember, deleteMember, deleteTasks, completeTask, reopenTask, exportTasks, restoreJson, updateBoardName,
    folderSync, enableFolderSync, changeFolderSync, resumeFolderSync, disableFolderSync, syncFolderNow,
    selectedTaskId, openTask: setSelectedTaskId, closeTask: () => setSelectedTaskId(undefined),
    taskFormOpen, editingTaskId, newTaskAssigneeId, openNewTask, openEditTask, closeTaskForm: () => setTaskFormOpen(false),
    completingTaskId, requestComplete: setCompletingTaskId, closeComplete: () => setCompletingTaskId(undefined),
    reopeningTaskId, requestReopen: setReopeningTaskId, closeReopen: () => setReopeningTaskId(undefined),
  }), [data, saveState, toasts, notify, dismissToast, saveTask, saveMember, deleteMember, deleteTasks, completeTask, reopenTask, exportTasks, restoreJson, updateBoardName, folderSync, enableFolderSync, changeFolderSync, resumeFolderSync, disableFolderSync, syncFolderNow, selectedTaskId, taskFormOpen, editingTaskId, newTaskAssigneeId, openNewTask, openEditTask, completingTaskId, reopeningTaskId])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp 必须在 AppProvider 中使用')
  return context
}

