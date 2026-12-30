import * as Dialog from '@radix-ui/react-dialog'
import { CalendarDays, CheckCircle2, Clock3, Pencil, RotateCcw, Trash2, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { Button, ConfirmDialog, IconButton, StatusBadge } from '@/components/common'
import { getAssignee } from '@/lib/tasks'
import { useApp } from '@/state/AppContext'
import { formatDate, formatDateTime } from '@/utils/dates'

const logLabels = { created: '创建', updated: '修改', completed: '完成', reopened: '恢复', exported: '导出' }

export function TaskDrawer() {
  const { data, selectedTaskId, closeTask, openEditTask, requestComplete, requestReopen, deleteTasks } = useApp()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const task = data.tasks.find((item) => item.id === selectedTaskId)
  const logs = data.changeLogs.filter((log) => log.taskId === selectedTaskId).sort((a, b) => b.at.localeCompare(a.at))
  const assignee = task ? getAssignee(task, data.members) : undefined

  return <>
    <Dialog.Root open={Boolean(task)} onOpenChange={(open) => !open && closeTask()}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay" />
        <Dialog.Content className="task-drawer" onEscapeKeyDown={closeTask}>
          <div className="drawer-header"><div><span className="eyebrow">任务详情</span><Dialog.Title>{task?.title}</Dialog.Title><Dialog.Description className="mono">ID {task?.id.slice(0, 8)}</Dialog.Description></div><Dialog.Close asChild><IconButton label="关闭任务详情"><X size={20} /></IconButton></Dialog.Close></div>
          {task && <div className="drawer-body">
            <div className="drawer-badges"><StatusBadge task={task} />{assignee?.isDeleted && <span className="badge badge-neutral">原成员已删除</span>}</div>
            <section className="detail-section"><h3>任务内容 / 交付要求</h3><p className="pre-wrap">{task.details}</p></section>
            <section className="detail-grid">
              <div><UserRound size={17} /><span>负责人</span><strong>{assignee?.name}</strong><small>{assignee?.role}</small></div>
              <div><CalendarDays size={17} /><span>截止日期</span><strong>{formatDate(task.dueDate)}</strong></div>
              <div><CheckCircle2 size={17} /><span>完成日期</span><strong>{formatDate(task.completedDate)}</strong></div>
            </section>
            {task.note && <section className="detail-section"><h3>备注</h3><p className="pre-wrap">{task.note}</p></section>}
            <section className="detail-section"><h3>最近修改</h3><p>{formatDateTime(task.updatedAt)}</p></section>
            <section className="detail-section changelog"><h3>变更记录 <span>{logs.length}</span></h3>{logs.length ? <ol>{logs.map((log) => <li key={log.id}><span className={`log-icon log-${log.type}`}><Clock3 size={14} /></span><div><strong>{log.summary}</strong><p>{logLabels[log.type]} · {formatDateTime(log.at)}</p></div></li>)}</ol> : <p className="muted">暂无变更记录</p>}</section>
          </div>}
          {task && <div className="drawer-footer">
            <Button variant="danger" onClick={() => setDeleteOpen(true)}><Trash2 size={16} />删除</Button>
            <div><Button onClick={() => openEditTask(task.id)}><Pencil size={16} />编辑任务</Button>{task.status === 'pending' ? <Button variant="primary" onClick={() => requestComplete(task.id)}><CheckCircle2 size={16} />标记完成</Button> : <><Button onClick={() => requestComplete(task.id)}>修改完成日期</Button><Button variant="primary" onClick={() => requestReopen(task.id)}><RotateCcw size={16} />恢复未完成</Button></>}</div>
          </div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <ConfirmDialog open={deleteOpen} onOpenChange={setDeleteOpen} title="删除这条任务？" description="任务及其变更记录将被永久删除，此操作无法撤销，请确认不再需要这条任务。" confirmLabel="确认删除" danger onConfirm={() => { if (task) deleteTasks([task.id]); setDeleteOpen(false) }} />
  </>
}
