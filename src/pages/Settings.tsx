import { AlertTriangle, CheckCircle2, Database, FileJson, FileSpreadsheet, FolderOpen, HardDrive, Laptop, RefreshCw, RotateCcw, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { Button, ConfirmDialog, PageHeading } from '@/components/common'
import { AUTO_BACKUP_FILENAME } from '@/lib/folderSync'
import { getDroppedBackupFile } from '@/lib/restoreDrop'
import { migrateAndValidate } from '@/lib/storage'
import { useApp } from '@/state/AppContext'
import type { AppData } from '@/types'
import { formatDateTime, formatTime } from '@/utils/dates'

const folderStatusLabels = {
  unsupported: '当前浏览器不支持',
  disabled: '未启用',
  connecting: '正在连接',
  enabled: '已连接',
  permission: '需要恢复授权',
  error: '同步异常',
} as const

export default function Settings() {
  const { data, saveState, restoreJson, updateBoardName, notify, folderSync, enableFolderSync, changeFolderSync, resumeFolderSync, disableFolderSync, syncFolderNow } = useApp()
  const fileInput = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [candidate, setCandidate] = useState<AppData>()
  const [candidateName, setCandidateName] = useState('')
  const [importError, setImportError] = useState('')
  const [dropMessage, setDropMessage] = useState('')
  const [dropBusy, setDropBusy] = useState(false)
  const [dropActive, setDropActive] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false)
  const [changeConfirmOpen, setChangeConfirmOpen] = useState(false)
  const [boardName, setBoardName] = useState(data.boardName)

  const parseBackup = async (file: File): Promise<AppData> => {
    if (file.size > 50 * 1024 * 1024) throw new Error('文件超过 50 MB，请确认是否选择了正确的 JSON 备份')
    return migrateAndValidate(JSON.parse(await file.text()))
  }

  const importErrorMessage = (error: unknown) => {
    if (error instanceof SyntaxError) return 'JSON 文件已损坏或不是合法 JSON，请重新选择备份。'
    return error instanceof Error ? error.message : '备份读取失败'
  }

  const readBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportError(''); setCandidate(undefined); setDropMessage('')
    try {
      const parsed = await parseBackup(file)
      setCandidate(parsed); setCandidateName(file.name)
      notify('备份校验通过，请核对摘要后再确认恢复', 'info')
    } catch (error) {
      setImportError(importErrorMessage(error))
    }
  }

  const restoreDroppedBackup = async (dataTransfer: DataTransfer) => {
    if (dropBusy) return
    setDropBusy(true); setDropMessage(''); setImportError(''); setCandidate(undefined)
    try {
      const file = await getDroppedBackupFile(dataTransfer)
      const parsed = await parseBackup(file)
      restoreJson(parsed)
      setBoardName(parsed.boardName)
      setDropMessage(`已从 ${file.name} 自动恢复：${parsed.members.length} 名成员、${parsed.tasks.length} 条任务、${parsed.changeLogs.length} 条变更记录。`)
    } catch (error) {
      setImportError(importErrorMessage(error))
    } finally {
      setDropBusy(false)
    }
  }

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (dropBusy) return
    dragDepth.current += 1
    setDropActive(true)
  }

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDropActive(false)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    dragDepth.current = 0
    setDropActive(false)
    void restoreDroppedBackup(event.dataTransfer)
  }

  const saveBoardName = (event: FormEvent) => {
    event.preventDefault()
    if (!boardName.trim()) { notify('任务板名称不能为空', 'error'); return }
    updateBoardName(boardName)
  }

  const hasFolder = Boolean(folderSync.folderName)
  const canWrite = folderSync.status === 'enabled' || (folderSync.status === 'error' && hasFolder)

  return <div className="page settings-page">
    <PageHeading title="备份与恢复" description="JSON 用于完整恢复，CSV 用于导出任务记录；两者用途不同，不能互相替代。" />
    {saveState.status === 'error' && <div className="notice notice-danger" role="alert"><AlertTriangle size={19} /><div><strong>本机自动保存失败</strong><p>{saveState.message}。请检查浏览器存储权限，并尽快启用文件夹自动备份，避免关闭页面后丢失本次修改。</p></div></div>}
    <div className="backup-grid">
      <section className="panel backup-section restore-section">
        <div className="backup-icon"><RotateCcw size={24} /></div>
        <h2>从 JSON 完整恢复</h2>
        <p>拖入有效备份会立即恢复；使用按钮选择文件则可先核对摘要，再二次确认。两种方式均为完整替换，不会自动合并。</p>
        <input ref={fileInput} className="sr-only" type="file" accept=".json,application/json" onChange={readBackup} />
        <div className={`restore-dropzone ${dropActive ? 'drop-active' : ''} ${dropBusy ? 'drop-busy' : ''}`} data-testid="restore-dropzone" aria-busy={dropBusy} onDragEnter={onDragEnter} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' }} onDragLeave={onDragLeave} onDrop={onDrop}>
          <Upload size={22} />
          <div><strong>{dropBusy ? '正在校验并恢复备份…' : '拖入 JSON 文件或自动备份文件夹'}</strong><p>有效备份拖入后将立即完整替换当前数据，无效内容不会改动现有数据。</p></div>
          <Button disabled={dropBusy} onClick={() => fileInput.current?.click()}><Upload size={16} />选择 JSON 备份文件</Button>
        </div>
        {importError && <div className="import-error" role="alert"><AlertTriangle size={17} /><span>{importError}<small>现有数据未被修改或覆盖。</small></span></div>}
        {dropMessage && <div className="drop-success" role="status"><CheckCircle2 size={17} /><span>{dropMessage}</span></div>}
        {candidate && <div className="restore-preview"><div><CheckCircle2 size={18} /><strong>备份校验通过</strong></div><p className="file-name">{candidateName}</p><dl><div><dt>备份数据时间</dt><dd>{formatDateTime(candidate.updatedAt)}</dd></div><div><dt>成员数量</dt><dd>{candidate.members.length}</dd></div><div><dt>未完成任务</dt><dd>{candidate.tasks.filter((task) => task.status === 'pending').length}</dd></div><div><dt>已完成任务</dt><dd>{candidate.tasks.filter((task) => task.status === 'completed').length}</dd></div></dl><Button variant="primary" onClick={() => setConfirmOpen(true)}>核对无误，准备恢复</Button></div>}
      </section>
    <section className="panel folder-sync-section">
      <div className="folder-sync-heading"><div className="backup-icon"><FolderOpen size={24} /></div><div><h2>文件夹自动备份</h2><p>授权一个本机文件夹，此后每次有效修改都会自动覆盖写入最新完整 JSON。</p></div><span className={`badge folder-status folder-status-${folderSync.status}`}>{folderStatusLabels[folderSync.status]}</span></div>
      <div className="folder-sync-body">
        <p>固定文件名：<span className="mono">{AUTO_BACKUP_FILENAME}</span>。只写入你选择的文件夹，不会上传网络，也不会自动发送给其他成员。</p>
        {folderSync.status === 'unsupported' && <div className="notice folder-sync-notice" role="status"><AlertTriangle size={18} /><div><strong>当前浏览器不支持文件夹自动写入</strong><p>请使用最新版 Chrome 或 Edge 并重新打开本页面。当前仍可从上方选择已有 JSON 备份进行恢复。</p></div></div>}
        {folderSync.message && <div className={`folder-sync-message ${folderSync.status === 'error' || folderSync.status === 'permission' ? 'text-danger' : ''}`} role={folderSync.status === 'error' ? 'alert' : 'status'}>{folderSync.message}</div>}
        {hasFolder && <dl className="folder-sync-details"><div><dt>授权文件夹</dt><dd>{folderSync.folderName}</dd></div><div><dt>最近成功写入</dt><dd>{folderSync.lastSyncedAt ? formatDateTime(folderSync.lastSyncedAt) : '本页尚无成功写入记录'}</dd></div><div><dt>授权保存</dt><dd>{folderSync.persistent ? '已保存，刷新后按浏览器权限恢复' : '仅当前页面有效'}</dd></div></dl>}
        <div className="folder-sync-actions">
          {(folderSync.status === 'disabled' || (folderSync.status === 'error' && !hasFolder)) && <Button variant="primary" onClick={() => setSyncConfirmOpen(true)}><FolderOpen size={16} />同步数据</Button>}
          {folderSync.status === 'unsupported' && <Button disabled><FolderOpen size={16} />同步数据</Button>}
          {folderSync.status === 'connecting' && <Button disabled><RefreshCw size={16} />{hasFolder ? '正在验证新备份地址' : '正在等待文件夹授权'}</Button>}
          {folderSync.status === 'permission' && <Button variant="primary" onClick={() => { void resumeFolderSync() }}><RefreshCw size={16} />恢复授权</Button>}
          {canWrite && <Button variant="primary" onClick={() => { void syncFolderNow() }}><RefreshCw size={16} />立即备份</Button>}
          {hasFolder && folderSync.status !== 'connecting' && <Button onClick={() => setChangeConfirmOpen(true)}><FolderOpen size={16} />更改备份地址</Button>}
          {hasFolder && folderSync.status !== 'connecting' && <Button onClick={() => { void disableFolderSync() }}>停止同步</Button>}
        </div>
        <small>更换地址会先把当前完整数据写入新文件夹，写入成功后才切换；原文件夹中的备份保留。停止同步只解除连接，不会删除已有备份。</small>
      </div>
    </section>
    </div>
    <section className="panel local-settings"><div><HardDrive size={21} /><div><h2>本机保存与任务板设置</h2><p>数据只存在当前电脑、当前浏览器和当前网站来源下；文件夹备份需在上方单独授权。</p></div></div><form onSubmit={saveBoardName}><label className="field"><span>任务板名称</span><input value={boardName} onChange={(event) => setBoardName(event.target.value)} maxLength={40} /></label><Button type="submit" disabled={boardName.trim() === data.boardName}>保存名称</Button></form><div className={`save-detail ${saveState.status === 'error' ? 'text-danger' : ''}`}><Database size={16} /><span>{saveState.status === 'saved' ? `最近一次已保存到本机 ${formatTime(saveState.at)}` : '保存失败，请检查存储权限并启用自动备份'}</span></div></section>
    <section className="panel usage-guide"><div className="section-heading"><div><h2>简明使用说明</h2><p>本机保存、自动备份与恢复的正确路径</p></div></div><div className="guide-grid"><div><Laptop size={20} /><h3>1. 本机自动保存</h3><p>每次有效修改都会保存到当前浏览器的 localStorage。刷新或正常关闭后可继续；清理浏览器数据、换浏览器或换电脑不会自动带走数据。</p></div><div><FileJson size={20} /><h3>2. JSON 完整备份</h3><p>授权文件夹后，每次有效修改都会自动覆盖最新备份。换电脑后可导入最新 JSON；停止同步不会删除已有文件。</p></div><div><FileSpreadsheet size={20} /><h3>3. CSV 任务记录</h3><p>在“任务面板”勾选需要导出的记录，再点击“导出所选 CSV”。CSV 便于查看和归档，但不能用来恢复任务板。</p></div></div></section>
    <ConfirmDialog open={confirmOpen} onOpenChange={setConfirmOpen} title="用备份完整替换当前任务板？" description="恢复将替换当前全部成员、任务和变更记录，不做自动合并。若自动备份已开启，恢复后的状态也会同步到授权文件夹。" confirmLabel="确认完整恢复" danger onConfirm={() => { if (candidate) { restoreJson(candidate); setBoardName(candidate.boardName); setCandidate(undefined); setConfirmOpen(false) } }}>
      <div className="inline-warning"><AlertTriangle size={16} />当前数据将被所选备份完整替换，此操作不可直接撤销，请确认已选择正确的备份文件。</div>
    </ConfirmDialog>
    <ConfirmDialog open={syncConfirmOpen} onOpenChange={setSyncConfirmOpen} title="开启文件夹自动备份？" description="确认后，浏览器会要求你选择一个文件夹并授予读写权限。此后每次有效修改都会覆盖该文件夹中的固定 JSON 文件，恢复备份后也会同步恢复后的最新状态。" confirmLabel="确认并选择文件夹" onConfirm={() => { setSyncConfirmOpen(false); void enableFolderSync() }}>
      <div className="inline-warning"><FolderOpen size={16} />请选择一个专门用于备份的文件夹。此功能依赖浏览器授权，建议使用最新版 Chrome 或 Edge；取消或拒绝授权不会改动现有数据。</div>
    </ConfirmDialog>
    <ConfirmDialog open={changeConfirmOpen} onOpenChange={setChangeConfirmOpen} title="更改自动备份地址？" description={`当前连接：${folderSync.folderName ?? '未知文件夹'}。选择新文件夹后，应用会先把当前全部成员、任务、变更记录和设置写入新地址，成功后才切换。`} confirmLabel="选择新备份文件夹" onConfirm={() => { setChangeConfirmOpen(false); void changeFolderSync() }}>
      <div className="inline-warning"><FolderOpen size={16} />取消选择或新文件夹写入失败不会改变原连接；更改成功后，原文件夹里的旧备份会保留，但不再接收后续更新。</div>
    </ConfirmDialog>
  </div>
}
