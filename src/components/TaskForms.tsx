import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button, Modal } from '@/components/common'
import { useApp } from '@/state/AppContext'
import type { TaskDraft } from '@/types'
import { isValidDateString, localDate } from '@/utils/dates'

const blankDraft = (assigneeId = ''): TaskDraft => ({ title: '', details: '', assigneeId, dueDate: '', note: '' })

export function TaskFormModal() {
  const { data, taskFormOpen, editingTaskId, newTaskAssigneeId, closeTaskForm, saveTask } = useApp()
  const navigate = useNavigate()
  const task = data.tasks.find((item) => item.id === editingTaskId)
  const [draft, setDraft] = useState<TaskDraft>(blankDraft)
  const [errors, setErrors] = useState<Partial<Record<keyof TaskDraft, string>>>({})

  useEffect(() => {
    if (!taskFormOpen) return
    queueMicrotask(() => {
      setErrors({})
      const initialAssigneeId = newTaskAssigneeId && data.members.some((member) => member.id === newTaskAssigneeId) ? newTaskAssigneeId : ''
      setDraft(task ? { title: task.title, details: task.details, assigneeId: task.assigneeId, dueDate: task.dueDate ?? '', note: task.note ?? '' } : blankDraft(initialAssigneeId))
    })
  }, [taskFormOpen, task, newTaskAssigneeId, data.members])

  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!draft.title.trim()) next.title = '请输入任务名称'
    if (!draft.details.trim()) next.details = '请输入任务内容或交付要求'
    if (!draft.assigneeId) next.assigneeId = '请选择负责人'
    if (draft.dueDate && !isValidDateString(draft.dueDate)) next.dueDate = '截止日期格式不正确'
    setErrors(next)
    if (Object.keys(next).length) return
    const cleaned = { ...draft, title: draft.title.trim(), details: draft.details.trim(), note: draft.note?.trim() }
    if (saveTask(cleaned, task?.id)) closeTaskForm()
  }

  return <Modal open={taskFormOpen} onOpenChange={(open) => !open && closeTaskForm()} title={task ? '编辑任务' : '新增任务'} description={task ? '保存后，所有视图会同步显示最新内容。' : '分工已在团队内确认，请将任务录入台账。'} wide>
    {!data.members.length ? <div className="form-empty"><h3>请先添加成员</h3><p>任务负责人为必选项。添加至少一名成员后，即可录入任务。</p><Button variant="primary" onClick={() => { closeTaskForm(); navigate('/members') }}>前往成员管理</Button></div> : <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <label className="field field-full"><span>任务名称 <b>*</b></span><input autoFocus value={draft.title} onChange={(event) => set('title', event.target.value)} aria-invalid={Boolean(errors.title)} placeholder="例如：整理本周版本验收问题" />{errors.title && <small className="field-error">{errors.title}</small>}</label>
        <label className="field field-full"><span>任务内容 / 交付要求 <b>*</b></span><textarea rows={4} value={draft.details} onChange={(event) => set('details', event.target.value)} aria-invalid={Boolean(errors.details)} placeholder="写清需要完成的事项和交付结果" />{errors.details && <small className="field-error">{errors.details}</small>}</label>
        <label className="field"><span>负责人 <b>*</b></span><select value={draft.assigneeId} onChange={(event) => set('assigneeId', event.target.value)} aria-invalid={Boolean(errors.assigneeId)}><option value="">请选择当前成员</option>{data.members.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role}</option>)}</select>{errors.assigneeId && <small className="field-error">{errors.assigneeId}</small>}</label>
        <label className="field"><span>截止日期</span><input type="date" value={draft.dueDate} onChange={(event) => set('dueDate', event.target.value)} />{errors.dueDate && <small className="field-error">{errors.dueDate}</small>}</label>
        <label className="field field-full"><span>备注</span><textarea rows={2} value={draft.note} onChange={(event) => set('note', event.target.value)} placeholder="可记录补充约定，支持逗号、引号和换行" /></label>
      </div>
      <div className="modal-actions"><Button onClick={closeTaskForm}>取消</Button><Button type="submit" variant="primary">{task ? '保存修改' : '创建任务'}</Button></div>
    </form>}
  </Modal>
}

export function CompleteTaskModal() {
  const { data, completingTaskId, closeComplete, completeTask } = useApp()
  const task = data.tasks.find((item) => item.id === completingTaskId)
  const [date, setDate] = useState(localDate())
  const [error, setError] = useState('')
  useEffect(() => { if (completingTaskId) queueMicrotask(() => { setDate(task?.completedDate || localDate()); setError('') }) }, [completingTaskId, task])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!isValidDateString(date)) { setError('请选择有效的完成日期'); return }
    if (task) completeTask(task.id, date)
  }
  return <Modal open={Boolean(completingTaskId)} onOpenChange={(open) => !open && closeComplete()} title={task?.status === 'completed' ? '修改完成日期' : '确认任务已完成'} description="只有得到明确完成反馈后才标记完成；日期按本机日期记录。">
    <form onSubmit={submit}>
      <div className="confirm-task-title">{task?.title}</div>
      <label className="field"><span>完成日期 <b>*</b></span><input autoFocus type="date" value={date} onChange={(event) => { setDate(event.target.value); setError('') }} />{error && <small className="field-error">{error}</small>}</label>
      <div className="modal-actions"><Button onClick={closeComplete}>取消</Button><Button type="submit" variant="primary">确认完成日期</Button></div>
    </form>
  </Modal>
}

export function ReopenTaskModal() {
  const { data, reopeningTaskId, closeReopen, reopenTask } = useApp()
  const task = data.tasks.find((item) => item.id === reopeningTaskId)
  const deleted = task ? !data.members.some((member) => member.id === task.assigneeId) : false
  const [assigneeId, setAssigneeId] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { if (reopeningTaskId) queueMicrotask(() => { setAssigneeId(''); setError('') }) }, [reopeningTaskId])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (deleted && !assigneeId) { setError('原负责人已删除，请先选择当前成员'); return }
    if (task) reopenTask(task.id, deleted ? assigneeId : undefined)
  }
  return <Modal open={Boolean(reopeningTaskId)} onOpenChange={(open) => !open && closeReopen()} title="恢复为未完成" description="用于纠正误操作或重新开放任务，恢复后会显示在未完成任务中。">
    <form onSubmit={submit}>
      <div className="confirm-task-title">{task?.title}</div>
      {deleted && <label className="field"><span>新的负责人 <b>*</b></span><select autoFocus value={assigneeId} onChange={(event) => { setAssigneeId(event.target.value); setError('') }}><option value="">请选择当前成员</option>{data.members.map((member) => <option value={member.id} key={member.id}>{member.name} · {member.role}</option>)}</select>{error && <small className="field-error">{error}</small>}</label>}
      {!data.members.length && deleted && <p className="form-hint">当前没有成员，请先到成员管理添加成员。</p>}
      <div className="modal-actions"><Button onClick={closeReopen}>取消</Button><Button type="submit" variant="primary" disabled={deleted && !data.members.length}>恢复未完成</Button></div>
    </form>
  </Modal>
}
