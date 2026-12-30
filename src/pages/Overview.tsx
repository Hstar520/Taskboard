import { ArrowRight, CalendarClock, CheckCircle2, ClipboardList, ListTodo, UsersRound } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button, EmptyState, PageHeading } from '@/components/common'
import { getAssignee, taskCounts } from '@/lib/tasks'
import { useApp } from '@/state/AppContext'
import { compareDates, formatDate, fullChineseDate, isOverdue } from '@/utils/dates'

export default function Overview() {
  const { data, openTask, openNewTask } = useApp()
  const navigate = useNavigate()
  const counts = taskCounts(data)
  const pending = data.tasks.filter((task) => task.status === 'pending')
  const dated = pending.filter((task) => task.dueDate).sort((a, b) => Number(isOverdue(b.dueDate, b.status)) - Number(isOverdue(a.dueDate, a.status)) || compareDates(a.dueDate, b.dueDate))
  const undated = pending.filter((task) => !task.dueDate).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const metrics = [
    { label: '未完成任务', value: counts.pending, icon: ListTodo, path: '/board?status=pending', tone: 'blue' },
    { label: '已完成任务', value: counts.completed, icon: CheckCircle2, path: '/board?status=completed', tone: 'green' },
    { label: '今日到期', value: counts.today, icon: CalendarClock, path: '/board?due=today', tone: 'amber' },
    { label: '已逾期', value: counts.overdue, icon: ClipboardList, path: '/board?due=overdue', tone: 'red' },
  ]
  return <div className="page">
    <PageHeading title="任务总览" description={`${fullChineseDate()} · 聚焦当前分工、到期时间与成员任务`} />
    <section className="metrics" aria-label="任务关键指标">{metrics.map((metric) => <button className={`metric metric-${metric.tone}`} key={metric.label} onClick={() => navigate(metric.path)}><div><span>{metric.label}</span><metric.icon size={18} /></div><strong>{metric.value}</strong><small>查看记录 <ArrowRight size={13} /></small></button>)}</section>
    <div className="overview-grid">
      <section className="panel current-tasks">
        <div className="section-heading"><div><h2>当前任务</h2><p>逾期优先，其余按截止日期排序</p></div><Button variant="ghost" onClick={() => navigate('/board')}>进入任务面板<ArrowRight size={15} /></Button></div>
        {!pending.length ? <EmptyState icon={<ListTodo size={25} />} title={data.tasks.length ? '当前没有未完成任务' : '从第一条分工开始'} description={data.tasks.length ? '所有任务均已完成，历史记录会继续保留。' : '先添加成员，再录入会议或群聊中已经确认的分工。'} action={!data.tasks.length && <Button variant="primary" onClick={() => openNewTask()}>新增任务</Button>} /> : <div className="task-rows">
          {dated.slice(0, 8).map((task) => { const assignee = getAssignee(task, data.members); const overdue = isOverdue(task.dueDate, task.status); return <button className="task-row" key={task.id} onClick={() => openTask(task.id)}><div className="task-row-main"><div><h3>{task.title}</h3>{overdue && <span className="text-danger">已逾期</span>}</div><p>{assignee.name} · {assignee.role}</p></div><div className="task-row-date"><span>{overdue ? '截止于' : '截止日期'}</span><strong className={overdue ? 'text-danger' : ''}>{formatDate(task.dueDate)}</strong></div><ArrowRight size={16} /></button> })}
          {undated.length > 0 && <div className="undated-group"><h3>无截止日期 <span>{undated.length}</span></h3>{undated.slice(0, Math.max(0, 8 - dated.length)).map((task) => { const assignee = getAssignee(task, data.members); return <button className="task-row" key={task.id} onClick={() => openTask(task.id)}><div className="task-row-main"><h3>{task.title}</h3><p>{assignee.name} · {assignee.role}</p></div><span className="muted">未设置截止日期</span><ArrowRight size={16} /></button> })}</div>}
          {pending.length > 8 && <Button className="full-width" onClick={() => navigate('/board?status=pending')}>查看全部 {pending.length} 条未完成任务</Button>}
        </div>}
      </section>
      <aside className="overview-side">
        <section className="panel member-summary"><div className="section-heading"><div><h2>成员任务</h2><p>不含实时进度与预计工时</p></div><UsersRound size={20} /></div>{!data.members.length ? <div className="compact-empty">尚未添加成员<Button variant="ghost" onClick={() => navigate('/members')}>去添加<ArrowRight size={14} /></Button></div> : <div className="member-stat-list">{data.members.map((member) => { const tasks = data.tasks.filter((task) => task.assigneeId === member.id); const pendingCount = tasks.filter((task) => task.status === 'pending').length; const completedCount = tasks.filter((task) => task.status === 'completed').length; const overdueCount = tasks.filter((task) => isOverdue(task.dueDate, task.status)).length; return <button key={member.id} onClick={() => navigate(`/board?assignee=${member.id}`)}><div className="avatar">{member.name.trim().slice(0, 1)}</div><div className="member-stat-name"><strong>{member.name}</strong><span>{member.role}</span></div><div className="member-stat-numbers"><span><b>{pendingCount}</b> 未完成</span><span><b>{completedCount}</b> 已完成</span><span className={overdueCount ? 'text-danger' : ''}><b>{overdueCount}</b> 逾期</span></div></button> })}</div>}</section>
      </aside>
    </div>
  </div>
}
