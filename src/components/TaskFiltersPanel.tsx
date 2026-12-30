import { RotateCcw, Search } from 'lucide-react'
import { Button } from '@/components/common'
import { useApp } from '@/state/AppContext'
import { emptyFilters, type TaskFilters } from '@/types'

export function TaskFiltersPanel({ filters, onChange, compact = false }: { filters: TaskFilters; onChange: (filters: TaskFilters) => void; compact?: boolean }) {
  const { data } = useApp()
  const set = <K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) => onChange({ ...filters, [key]: value })
  const deletedAssignees = data.tasks.filter((task) => !data.members.some((member) => member.id === task.assigneeId)).filter((task, index, all) => all.findIndex((item) => item.assigneeId === task.assigneeId) === index)
  return <section className={`filter-panel ${compact ? 'filter-compact' : ''}`} aria-label="任务筛选">
    <div className="filter-row">
      <label className="search-box"><Search size={17} /><span className="sr-only">关键词</span><input value={filters.keyword} onChange={(event) => set('keyword', event.target.value)} placeholder="搜索任务、内容或负责人" /></label>
      <label><span className="sr-only">负责人</span><select value={filters.assigneeId} onChange={(event) => set('assigneeId', event.target.value)}><option value="">全部负责人</option>{data.members.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.role}</option>)}{deletedAssignees.map((task) => <option key={task.assigneeId} value={task.assigneeId}>{task.assigneeNameSnapshot} · 已删除成员</option>)}</select></label>
      <label><span className="sr-only">完成状态</span><select value={filters.status} onChange={(event) => set('status', event.target.value as TaskFilters['status'])}><option value="all">全部状态</option><option value="pending">未完成</option><option value="completed">已完成</option></select></label>
      <Button onClick={() => onChange({ ...emptyFilters })}><RotateCcw size={15} />清空筛选</Button>
    </div>
    <div className="filter-row filter-dates">
      <span>截止日期</span><input aria-label="截止日期从" type="date" value={filters.dueFrom} onChange={(event) => set('dueFrom', event.target.value)} /><span>至</span><input aria-label="截止日期至" type="date" value={filters.dueTo} onChange={(event) => set('dueTo', event.target.value)} />
      <select aria-label="特殊日期筛选" value={filters.due} onChange={(event) => set('due', event.target.value as TaskFilters['due'])}><option value="all">全部日期提示</option><option value="today">今日到期</option><option value="overdue">已逾期</option><option value="none">无截止日期</option></select>
    </div>
  </section>
}
