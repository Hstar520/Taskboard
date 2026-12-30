import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Button, ConfirmDialog, EmptyState, IconButton, PageHeading } from '@/components/common'
import { MemberFormModal } from '@/components/MemberFormModal'
import { useApp } from '@/state/AppContext'
import type { Member } from '@/types'

export default function Members() {
  const { data, deleteMember } = useApp()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Member>()
  const [deleting, setDeleting] = useState<Member>()
  const deletingTasks = deleting ? data.tasks.filter((task) => task.assigneeId === deleting.id) : []
  const deletingPending = deletingTasks.filter((task) => task.status === 'pending').length
  const deletingCompleted = deletingTasks.filter((task) => task.status === 'completed').length

  return <div className="page">
    <PageHeading title="成员管理" description="只维护成员姓名和职位；每个人的任务与完成情况请前往“任务面板”查看。" actions={<Button variant="primary" onClick={() => { setEditing(undefined); setFormOpen(true) }}><Plus size={16} />添加成员</Button>} />
    {!data.members.length ? <section className="panel"><EmptyState icon={<UsersRound size={27} />} title="还没有成员" description="添加成员只需姓名和职位。至少添加一名成员后，才能创建任务。" action={<Button variant="primary" onClick={() => setFormOpen(true)}><Plus size={16} />添加第一名成员</Button>} /></section> : <section className="panel member-directory member-management-panel">
      <div className="section-heading"><div><h2>成员列表</h2><p>共 {data.members.length} 人；同名成员通过内部唯一 ID 独立管理。</p></div></div>
      <div className="member-management-list">{data.members.map((member) => <div className="member-directory-row" key={member.id}>
        <div className="member-select"><span className="avatar">{member.name.trim().slice(0, 1)}</span><span><strong>{member.name}</strong><small>{member.role}</small></span></div>
        <div className="member-directory-meta"><IconButton label={`编辑成员 ${member.name}`} onClick={() => { setEditing(member); setFormOpen(true) }}><Pencil size={15} /></IconButton><IconButton label={`删除成员 ${member.name}`} onClick={() => setDeleting(member)}><Trash2 size={15} /></IconButton></div>
      </div>)}</div>
    </section>}
    <MemberFormModal open={formOpen} onOpenChange={setFormOpen} member={editing} />
    <ConfirmDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(undefined)} title={`删除成员 ${deleting?.name ?? ''}？`} description={`该成员名下有 ${deletingPending} 条未完成任务、${deletingCompleted} 条已完成任务。删除成员不会删除这些任务，任务仍保留原姓名与职位快照；此后编辑或恢复未完成时，需要选择当前成员。`} confirmLabel="确认删除成员" danger onConfirm={() => { if (deleting) deleteMember(deleting.id); setDeleting(undefined) }} />
  </div>
}
