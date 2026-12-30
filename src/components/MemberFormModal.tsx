import { useEffect, useState, type FormEvent } from 'react'
import { Button, Modal } from '@/components/common'
import { useApp } from '@/state/AppContext'
import type { Member } from '@/types'

export function MemberFormModal({ open, onOpenChange, member }: { open: boolean; onOpenChange: (open: boolean) => void; member?: Member }) {
  const { data, saveMember } = useApp()
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [errors, setErrors] = useState<{ name?: string; role?: string }>({})
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false)
  const duplicate = data.members.some((item) => item.id !== member?.id && item.name.trim() === name.trim() && item.role.trim() === role.trim())

  useEffect(() => {
    if (open) queueMicrotask(() => { setName(member?.name ?? ''); setRole(member?.role ?? ''); setErrors({}); setDuplicateConfirmed(false) })
  }, [open, member])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!name.trim()) next.name = '请输入成员姓名'
    if (!role.trim()) next.role = '请输入成员职位'
    setErrors(next)
    if (Object.keys(next).length) return
    if (duplicate && !duplicateConfirmed) { setDuplicateConfirmed(true); return }
    saveMember({ name: name.trim(), role: role.trim() }, member?.id)
    onOpenChange(false)
  }

  return <Modal open={open} onOpenChange={onOpenChange} title={member ? '编辑成员' : '添加成员'} description="允许同名成员，系统会使用独立 ID 区分，不会自动合并。">
    <form onSubmit={submit} noValidate>
      <div className="form-grid single-column">
        <label className="field"><span>姓名 <b>*</b></span><input autoFocus value={name} onChange={(event) => { setName(event.target.value); setErrors((value) => ({ ...value, name: undefined })); setDuplicateConfirmed(false) }} placeholder="成员真实姓名或团队称呼" />{errors.name && <small className="field-error">{errors.name}</small>}</label>
        <label className="field"><span>职位 <b>*</b></span><input value={role} onChange={(event) => { setRole(event.target.value); setErrors((value) => ({ ...value, role: undefined })); setDuplicateConfirmed(false) }} placeholder="例如：前端工程师" />{errors.role && <small className="field-error">{errors.role}</small>}</label>
      </div>
      {duplicate && <div className="inline-warning" role="alert">已存在姓名和职位均相同的成员。请核对是否重复录入；如确需保留两人，请再次确认。</div>}
      <div className="modal-actions"><Button onClick={() => onOpenChange(false)}>取消</Button><Button variant="primary" type="submit">{duplicate && duplicateConfirmed ? '确认仍要保存' : member ? '保存修改' : '添加成员'}</Button></div>
    </form>
  </Modal>
}
