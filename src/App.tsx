import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { CheckSquare2, Columns2, DatabaseBackup, HardDrive, LayoutDashboard, Plus, UsersRound } from 'lucide-react'
import { AppProvider, useApp } from '@/state/AppContext'
import Overview from '@/pages/Overview'
import Board from '@/pages/Board'
import Members from '@/pages/Members'
import Settings from '@/pages/Settings'
import { TaskFormModal, CompleteTaskModal, ReopenTaskModal } from '@/components/TaskForms'
import { TaskDrawer } from '@/components/TaskDrawer'
import { ToastRegion } from '@/components/common'
import { formatTime } from '@/utils/dates'

const navigation = [
  { to: '/', label: '任务总览', icon: LayoutDashboard, end: true },
  { to: '/board', label: '任务面板', icon: Columns2 },
  { to: '/members', label: '成员管理', icon: UsersRound },
  { to: '/settings', label: '备份与恢复', icon: DatabaseBackup },
]

function Workspace() {
  const { saveState, openNewTask } = useApp()
  const location = useLocation()
  return <div className="app-shell">
    <aside className="sidebar">
      <NavLink to="/" className="brand"><span className="brand-mark"><CheckSquare2 size={21} /></span><span><strong>团队任务</strong><small>协调台</small></span></NavLink>
      <nav aria-label="主导航">{navigation.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => isActive ? 'active' : ''}><item.icon size={18} /><span>{item.label}</span></NavLink>)}</nav>
      <div className="sidebar-foot"><HardDrive size={16} /><div><strong>本机数据台账</strong><span>无账号 · 无云端同步</span></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div><span>本地工作区</span></div><div className="topbar-actions"><NavLink to="/settings" className={`save-state ${saveState.status === 'error' ? 'save-error' : ''}`}><span className="save-dot" /><span>{saveState.status === 'saved' ? `已保存到本机 ${formatTime(saveState.at)}` : '保存失败 · 请检查存储权限'}</span></NavLink><button className="btn btn-primary btn-md" onClick={() => openNewTask()}><Plus size={17} />新增任务</button></div></header>
      <main className="main-content" key={location.pathname}><Routes><Route path="/" element={<Overview />} /><Route path="/board" element={<Board />} /><Route path="/list" element={<Board />} /><Route path="/members" element={<Members />} /><Route path="/settings" element={<Settings />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></main>
    </div>
    <TaskFormModal /><CompleteTaskModal /><ReopenTaskModal /><TaskDrawer /><ToastRegion />
  </div>
}

export default function App() {
  return <AppProvider><Workspace /></AppProvider>
}
