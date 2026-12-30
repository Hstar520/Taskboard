import { CheckCircle2, ChevronDown, ChevronUp, ClipboardList, ListTodo, Pencil, Plus, RotateCcw, Trash2, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button, ConfirmDialog, EmptyState, IconButton, PageHeading, StatusBadge } from '@/components/common'
import { filterTasks } from '@/lib/tasks'
import { useApp } from '@/state/AppContext'
import { emptyFilters, type Member, type Task, type TaskFilters } from '@/types'
import { compareDates, formatDate, isOverdue } from '@/utils/dates'

const pendingPreviewSize = 20
const completedPreviewSize = 5

type TaskGroup = {
  id: string
  name: string
  role: string
  isDeleted: boolean
  tasks: Task[]
}

function sortPending(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => Number(isOverdue(b.dueDate, b.status)) - Number(isOverdue(a.dueDate, a.status)) || compareDates(a.dueDate, b.dueDate) || b.updatedAt.localeCompare(a.updatedAt))
}

function sortCompleted(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => (b.completedDate ?? '').localeCompare(a.completedDate ?? '') || b.updatedAt.localeCompare(a.updatedAt))
}

function PanelTaskCard({ task, selected, onToggleSelected, onDelete }: { task: Task; selected: boolean; onToggleSelected: () => void; onDelete: () => void }) {
  const { openTask, openEditTask, requestComplete, requestReopen } = useApp()
  const overdue = isOverdue(task.dueDate, task.status)
  return <article className={`panel-task-card ${selected ? 'selected' : ''}`}>
    <div className="panel-task-head">
      <input type="checkbox" aria-label={`选择任务 ${task.title}`} checked={selected} onChange={onToggleSelected} />
      <button className="panel-task-title" onClick={() => openTask(task.id)}>{task.title}</button>
      <StatusBadge task={task} />
    </div>
    <p className="panel-task-details">{task.details || '未填写任务内容'}</p>
    <div className="panel-task-meta">
      <span className={overdue ? 'text-danger' : ''}>{overdue ? '已逾期 · ' : '截止 '}{formatDate(task.dueDate)}</span>
      {task.status === 'completed' && <span className="text-success">完成 {formatDate(task.completedDate)}</span>}
    </div>
    <div className="panel-task-actions">
      <div>
        <IconButton label={`编辑 ${task.title}`} onClick={() => openEditTask(task.id)}><Pencil size={15} /></IconButton>
        <IconButton label={`删除 ${task.title}`} onClick={onDelete}><Trash2 size={15} /></IconButton>
      </div>
      {task.status === 'pending'
        ? <Button size="sm" onClick={() => requestComplete(task.id)}><CheckCircle2 size={14} />标记完成</Button>
        : <Button size="sm" onClick={() => requestReopen(task.id)}><RotateCcw size={14} />恢复未完成</Button>}
    </div>
  </article>
}

function MemberTaskGroup({ group, expanded, selected, onToggleExpanded, onToggleSelected, onDelete }: {
  group: TaskGroup
  expanded: Set<string>
  selected: Set<string>
  onToggleExpanded: (key: string) => void
  onToggleSelected: (id: string) => void
  onDelete: (id: string) => void
}) {
  const { openNewTask } = useApp()
  const pending = sortPending(group.tasks.filter((task) => task.status === 'pending'))
  const completed = sortCompleted(group.tasks.filter((task) => task.status === 'completed'))
  const overdue = pending.filter((task) => isOverdue(task.dueDate, task.status)).length
  const pendingExpanded = expanded.has(`${group.id}:pending`)
  const completedExpanded = expanded.has(`${group.id}:completed`)
  const visiblePending = pendingExpanded ? pending : pending.slice(0, pendingPreviewSize)
  const visibleCompleted = completedExpanded ? completed : completed.slice(0, completedPreviewSize)

  const renderTasks = (tasks: Task[]) => tasks.map((task) => <PanelTaskCard key={task.id} task={task} selected={selected.has(task.id)} onToggleSelected={() => onToggleSelected(task.id)} onDelete={() => onDelete(task.id)} />)

  return <section className="panel member-task-group" data-testid="member-group">
    <header className="member-task-group-heading">
      <span className="avatar">{group.name.trim().slice(0, 1) || '?'}</span>
      <div><h2>{group.name}</h2><p>{group.role}{group.isDeleted ? ' · 原成员已删除' : ''}</p></div>
      <div className="member-task-counts" aria-label={`${group.name}的任务统计`}>
        <span><b>{pending.length}</b> 未完成</span>
        <span><b>{completed.length}</b> 已完成</span>
        <span className={overdue ? 'text-danger' : ''}><b>{overdue}</b> 已逾期</span>
      </div>
      {!group.isDeleted && <Button className="member-group-add" size="sm" onClick={() => openNewTask(group.id)}><Plus size={14} />新增任务</Button>}
    </header>
    <div className="member-task-columns">
      <section className="member-task-section">
        <h3><ListTodo size={16} />未完成 <span>{pending.length}</span></h3>
        <div className="member-task-cards">
          {visiblePending.length ? renderTasks(visiblePending) : <p className="member-task-empty">{group.tasks.length ? '当前没有未完成任务' : '没有符合当前筛选的任务'}</p>}
        </div>
        {pending.length > pendingPreviewSize && <Button className="member-task-expand" size="sm" onClick={() => onToggleExpanded(`${group.id}:pending`)}>{pendingExpanded ? <><ChevronUp size={14} />收起未完成任务</> : <><ChevronDown size={14} />展开全部 {pending.length} 条未完成任务</>}</Button>}
      </section>
      <section className="member-task-section completed">
        <h3><CheckCircle2 size={16} />已完成 <span>{completed.length}</span></h3>
        <div className="member-task-cards">
          {visibleCompleted.length ? renderTasks(visibleCompleted) : <p className="member-task-empty">{group.tasks.length ? '当前没有已完成任务' : '没有符合当前筛选的任务'}</p>}
        </div>
        {completed.length > completedPreviewSize && <Button className="member-task-expand" size="sm" onClick={() => onToggleExpanded(`${group.id}:completed`)}>{completedExpanded ? <><ChevronUp size={14} />收起已完成任务</> : <><ChevronDown size={14} />查看全部 {completed.length} 条已完成任务</>}</Button>}
      </section>
    </div>
  </section>
}

export default function Board() {
  const { data, exportTasks, deleteTasks } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [filters, setFilters] = useState<TaskFilters>(() => ({ ...emptyFilters, status: params.get('status') as TaskFilters['status'] || 'all', due: params.get('due') as TaskFilters['due'] || 'all', assigneeId: params.get('assignee') || '' }))
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [deleteIds, setDeleteIds] = useState<string[]>([])
  const filtered = useMemo(() => filterTasks(data.tasks, data.members, filters), [data.tasks, data.members, filters])
  const selectedIds = filtered.filter((task) => selected.has(task.id)).map((task) => task.id)
  const allFilteredSelected = filtered.length > 0 && selectedIds.length === filtered.length

  const groups = useMemo<TaskGroup[]>(() => {
    const visibleMembers = filters.assigneeId ? data.members.filter((member) => member.id === filters.assigneeId) : data.members
    const memberGroups = visibleMembers.map((member: Member) => ({ id: member.id, name: member.name, role: member.role, isDeleted: false, tasks: filtered.filter((task) => task.assigneeId === member.id) }))
    const deletedGroups = filtered.filter((task) => !data.members.some((member) => member.id === task.assigneeId)).filter((task, index, all) => all.findIndex((item) => item.assigneeId === task.assigneeId) === index).map((task) => ({ id: task.assigneeId, name: task.assigneeNameSnapshot, role: task.assigneeRoleSnapshot, isDeleted: true, tasks: filtered.filter((item) => item.assigneeId === task.assigneeId) }))
    return [...memberGroups, ...deletedGroups]
  }, [data.members, filtered, filters.assigneeId])

  const updateFilters = (next: TaskFilters) => { setFilters(next); setSelected(new Set()) }
  const toggleSelected = (id: string) => setSelected((previous) => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const toggleExpanded = (key: string) => setExpanded((previous) => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next })

  return <div className="page task-panel-page">
    <PageHeading title="任务面板" description="按成员查看分工、未完成和已完成情况；选择一名成员可精确核对其任务。" />
    {data.members.length > 0 && <div className="member-focus-bar" aria-label="按成员快速筛选">
      <button className={!filters.assigneeId ? 'active' : ''} aria-pressed={!filters.assigneeId} onClick={() => updateFilters({ ...filters, assigneeId: '' })}><UsersRound size={16} /><span>全部成员</span><b>{data.members.length}</b></button>
      {data.members.map((member) => {
        const pendingCount = data.tasks.filter((task) => task.assigneeId === member.id && task.status === 'pending').length
        return <button key={member.id} className={filters.assigneeId === member.id ? 'active' : ''} aria-pressed={filters.assigneeId === member.id} aria-label={`查看成员 ${member.name} 的任务`} onClick={() => updateFilters({ ...filters, assigneeId: member.id })}><span className="avatar avatar-small">{member.name.trim().slice(0, 1)}</span><span><strong>{member.name}</strong><small>{member.role}</small></span><b>{pendingCount} 未完成</b></button>
      })}
    </div>}
    <div className="task-panel-toolbar">
      <span>当前筛选共 <strong>{filtered.length}</strong> 条任务{selectedIds.length > 0 && `，已选择 ${selectedIds.length} 条`}</span>
      <div>
        {(filters.status !== 'all' || filters.due !== 'all') && <Button size="sm" onClick={() => updateFilters({ ...filters, status: 'all', due: 'all' })}>清除状态／日期筛选</Button>}
        {filtered.length > 0 && <Button size="sm" aria-label={allFilteredSelected ? '取消选择当前筛选全部任务' : '选择当前筛选全部任务'} onClick={() => setSelected(allFilteredSelected ? new Set() : new Set(filtered.map((task) => task.id)))}>{allFilteredSelected ? '取消全选' : '选择全部结果'}</Button>}
        {selectedIds.length > 0 && <><Button size="sm" onClick={() => { exportTasks(selectedIds); setSelected(new Set()) }}>导出所选 CSV</Button><Button size="sm" variant="danger" onClick={() => setDeleteIds(selectedIds)}><Trash2 size={14} />批量删除</Button></>}
      </div>
    </div>
    {!data.members.length && !data.tasks.length
      ? <section className="panel"><EmptyState icon={<UsersRound size={26} />} title="先添加一名成员" description="添加成员并分配任务后，这里会按人清晰展示未完成和已完成工作。" action={<Button variant="primary" onClick={() => navigate('/members')}>前往成员管理</Button>} /></section>
      : <div className="member-task-groups">{groups.map((group) => <MemberTaskGroup key={group.id} group={group} expanded={expanded} selected={selected} onToggleExpanded={toggleExpanded} onToggleSelected={toggleSelected} onDelete={(id) => setDeleteIds([id])} />)}</div>}
    {data.tasks.length > 0 && groups.length === 0 && <section className="panel"><EmptyState icon={<ClipboardList size={25} />} title="没有符合条件的成员或任务" description="请调整负责人、状态或日期筛选。" action={<Button onClick={() => updateFilters({ ...emptyFilters })}>清空筛选</Button>} /></section>}
    <ConfirmDialog open={deleteIds.length > 0} onOpenChange={(open) => !open && setDeleteIds([])} title={deleteIds.length > 1 ? `批量删除 ${deleteIds.length} 条任务？` : '删除这条任务？'} description="所选任务及其变更记录将被永久删除，此操作无法撤销，请确认不再需要这些任务。" confirmLabel={`确认删除 ${deleteIds.length} 条`} danger onConfirm={() => { deleteTasks(deleteIds); setSelected(new Set()); setDeleteIds([]) }} />
  </div>
}
