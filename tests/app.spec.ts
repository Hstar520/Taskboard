import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const storageKey = 'team-task-coordinator:data'
const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const offsetDate = (offset: number) => { const date = new Date(); date.setDate(date.getDate() + offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }

async function addMember(page: Page, name: string, role: string) {
  await page.getByRole('button', { name: /添加成员|添加第一名成员/ }).first().click()
  const dialog = page.getByRole('dialog', { name: '添加成员' })
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog.getByText('请输入成员姓名')).toBeVisible()
  await expect(dialog.getByText('请输入成员职位')).toBeVisible()
  await dialog.locator('input').nth(0).fill(name)
  await dialog.locator('input').nth(1).fill(role)
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog).not.toBeVisible()
}

async function addTask(page: Page, title: string, memberLabel: string, dueDate = '', details = '完成约定交付内容') {
  await page.getByRole('button', { name: '新增任务', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: '新增任务' })
  await dialog.locator('input').nth(0).fill(title)
  await dialog.locator('textarea').nth(0).fill(details)
  await dialog.locator('select').selectOption({ label: memberLabel })
  await dialog.locator('input[type="date"]').nth(0).fill(dueDate)
  await dialog.getByRole('button', { name: '创建任务', exact: true }).click()
  await expect(dialog).not.toBeVisible()
}

async function readStoredData(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '{}'), storageKey)
}

function seedData(count: number) {
  const at = new Date().toISOString()
  const members = [
    { id: 'member-a', name: '测试甲', role: '前端工程师', createdAt: at, updatedAt: at },
    { id: 'member-b', name: '测试乙', role: '测试工程师', createdAt: at, updatedAt: at },
  ]
  const tasks = Array.from({ length: count }, (_, index) => {
    const completed = index % 2 === 1
    const member = members[index % 2]
    return { id: `task-${String(index).padStart(4, '0')}`, title: `任务 ${String(index).padStart(4, '0')}`, details: `独立浏览器测试数据 ${index}`, assigneeId: member.id, assigneeNameSnapshot: member.name, assigneeRoleSnapshot: member.role, dueDate: index % 5 === 0 ? undefined : offsetDate(index % 7 - 3), status: completed ? 'completed' : 'pending', completedDate: completed ? offsetDate(-1) : undefined, note: index === 0 ? '含逗号,引号"与\n换行' : '', createdAt: at, updatedAt: at, lastExportedAt: index % 3 === 0 ? at : undefined }
  })
  return { schemaVersion: 1, boardName: '浏览器验收任务板', members, tasks, changeLogs: tasks.map((task) => ({ id: `log-${task.id}`, taskId: task.id, type: 'created', summary: '创建测试任务', at })), updatedAt: at }
}

test('空状态、核心任务流、普通 CSV、JSON 与成员删除规则完整闭环', async ({ page }) => {
  const consoleErrors: string[] = []
  const failedResponses: string[] = []
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('response', (response) => { if (response.status() === 404) failedResponses.push(response.url()) })
  await page.goto('/')

  await expect(page.getByRole('heading', { name: '从第一条分工开始' })).toBeVisible()
  await expect(page.locator('.compact-empty').first()).toContainText('尚未添加成员')
  await page.getByRole('button', { name: '新增任务', exact: true }).first().click()
  await expect(page.getByText('请先添加成员', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '前往成员管理' }).click()
  await addMember(page, '林澄', '前端工程师')
  await addMember(page, '周遥', '测试工程师')

  await addTask(page, '整理本周验收', '林澄 · 前端工程师', localDate(), '输出清单，包含"阻塞项"\n第二行，含逗号')
  await addTask(page, '补齐历史问题', '林澄 · 前端工程师', offsetDate(-1))
  await addTask(page, '无日期任务', '林澄 · 前端工程师')
  await page.getByRole('link', { name: '任务总览', exact: true }).click()
  await expect(page.locator('.metric')).toHaveCount(4)
  await expect(page.locator('.metric-blue > strong')).toHaveText('3')
  await expect(page.locator('.metric-amber > strong')).toHaveText('1')
  await expect(page.locator('.metric-red > strong')).toHaveText('1')
  await expect(page.locator('.undated-group')).toContainText('无截止日期')
  await expect(page.getByText(/005|006|待移交|记录移交/)).toHaveCount(0)

  await page.getByText('整理本周验收', { exact: true }).first().click()
  let drawer = page.getByRole('dialog', { name: '整理本周验收' })
  await drawer.getByRole('button', { name: '编辑任务' }).click()
  let dialog = page.getByRole('dialog', { name: '编辑任务' })
  await dialog.locator('select').selectOption({ label: '周遥 · 测试工程师' })
  await dialog.locator('textarea').nth(0).fill('修改后的交付内容，含"双引号"\n第二行,含逗号')
  await dialog.locator('input[type="date"]').nth(0).fill(offsetDate(2))
  await dialog.getByRole('button', { name: '保存修改' }).click()
  await expect(page.getByText('任务修改已保存', { exact: true })).toBeVisible()
  await expect(drawer.getByText('周遥', { exact: true })).toBeVisible()
  await expect(drawer.getByText(/更新任务内容、负责人、截止日期/)).toBeVisible()

  await drawer.getByRole('button', { name: '标记完成' }).click()
  dialog = page.getByRole('dialog', { name: '确认任务已完成' })
  await dialog.locator('input[type="date"]').fill(localDate())
  await dialog.getByRole('button', { name: '确认完成日期' }).click()
  await expect(drawer.getByText('已完成', { exact: true }).first()).toBeVisible()
  await drawer.getByRole('button', { name: '恢复未完成' }).click()
  await page.getByRole('dialog', { name: '恢复为未完成' }).getByRole('button', { name: '恢复未完成' }).click()
  await expect(drawer.getByText('未完成', { exact: true }).first()).toBeVisible()
  await expect(drawer.getByText('恢复为未完成', { exact: true }).last()).toBeVisible()
  await page.reload()
  await page.getByText('整理本周验收', { exact: true }).first().click()
  drawer = page.getByRole('dialog', { name: '整理本周验收' })
  await expect(drawer.getByText('未完成', { exact: true }).first()).toBeVisible()
  await drawer.getByRole('button', { name: '关闭任务详情' }).click()

  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await expect(page.locator('.panel-task-card')).toHaveCount(3)
  await expect(page.locator('.member-task-groups').getByText('周遥', { exact: true })).toBeVisible()
  await expect(page.locator('.member-task-groups')).not.toContainText('移交')
  await page.getByRole('button', { name: '选择当前筛选全部任务' }).click()
  let downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出所选 CSV' }).click()
  let download = await downloadPromise
  let csv = await readFile((await download.path())!, 'utf8')
  expect(download.suggestedFilename()).toMatch(/任务记录_.*_3条\.csv$/)
  expect(csv.charCodeAt(0)).toBe(0xfeff)
  expect(csv).toContain('任务 ID,任务名称,任务内容,负责人姓名,职位')
  expect(csv).not.toContain('最近导出时间')
  expect(csv).not.toContain('分工日期')
  expect(csv).toContain('"修改后的交付内容，含""双引号""\n第二行,含逗号"')
  expect(csv.trim().split(/\r\n/)).toHaveLength(4)
  let stored = await readStoredData(page)
  expect(stored.changeLogs).toHaveLength(6)
  expect(stored.tasks.every((task: { lastExportedAt?: string }) => !task.lastExportedAt)).toBeTruthy()

  await page.getByRole('checkbox', { name: '选择任务 整理本周验收' }).check()
  downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出所选 CSV' }).click()
  download = await downloadPromise
  csv = await readFile((await download.path())!, 'utf8')
  expect(download.suggestedFilename()).toMatch(/_1条\.csv$/)
  expect(csv.trim().split(/\r\n/)).toHaveLength(2)

  await page.getByRole('link', { name: '备份与恢复' }).click()
  await expect(page.getByRole('button', { name: '导出 JSON 完整备份' })).toHaveCount(0)
  const backup = await readStoredData(page)
  backup.tasks = backup.tasks.map((task: Record<string, unknown>) => ({ ...task, assignedDate: offsetDate(-3), lastExportedAt: new Date().toISOString() }))
  expect(backup.schemaVersion).toBe(1)
  expect(backup.members).toHaveLength(2)
  expect(backup.tasks).toHaveLength(3)
  expect(backup.changeLogs).toHaveLength(6)
  await addTask(page, '恢复前临时任务', '林澄 · 前端工程师')
  await page.getByRole('link', { name: '备份与恢复' }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{broken') })
  await expect(page.getByText(/JSON 文件已损坏/)).toBeVisible()
  expect((await readStoredData(page)).tasks).toHaveLength(4)
  await page.locator('input[type="file"]').setInputFiles({ name: 'legacy-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await expect(page.getByText('备份校验通过', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '核对无误，准备恢复' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '确认完整恢复' }).click()
  await expect.poll(async () => (await readStoredData(page)).tasks.length).toBe(3)
  stored = await readStoredData(page)
  expect(stored.tasks.every((task: { assignedDate?: string; lastExportedAt?: string }) => !task.assignedDate && !task.lastExportedAt)).toBeTruthy()

  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await page.getByRole('button', { name: '删除成员 周遥' }).click()
  let deleteDialog = page.getByRole('alertdialog')
  await expect(deleteDialog.getByText(/1 条未完成任务、0 条已完成任务/)).toBeVisible()
  await deleteDialog.getByRole('button', { name: '确认删除成员' }).click()
  await expect.poll(async () => (await readStoredData(page)).members.some((member: { name: string }) => member.name === '周遥')).toBe(false)
  stored = await readStoredData(page)
  expect(stored.members.some((member: { name: string }) => member.name === '周遥')).toBeFalsy()
  expect(stored.tasks.find((task: { title: string }) => task.title === '整理本周验收').assigneeNameSnapshot).toBe('周遥')
  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await page.getByRole('button', { name: '整理本周验收', exact: true }).click()
  drawer = page.getByRole('dialog', { name: '整理本周验收' })
  await expect(drawer.getByText('周遥', { exact: true })).toBeVisible()
  await expect(drawer.getByText('测试工程师', { exact: true })).toBeVisible()
  await expect(drawer.getByText('原成员已删除', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: '关闭任务详情' }).click()

  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await addMember(page, '历史成员', '归档专员')
  await addTask(page, '仅已完成历史任务', '历史成员 · 归档专员')
  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await page.getByText('仅已完成历史任务', { exact: true }).first().click()
  drawer = page.getByRole('dialog', { name: '仅已完成历史任务' })
  await drawer.getByRole('button', { name: '标记完成' }).click()
  await page.getByRole('dialog', { name: '确认任务已完成' }).getByRole('button', { name: '确认完成日期' }).click()
  await drawer.getByRole('button', { name: '关闭任务详情' }).click()
  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await page.getByRole('button', { name: '删除成员 历史成员' }).click()
  deleteDialog = page.getByRole('alertdialog')
  await expect(deleteDialog.getByText(/0 条未完成任务、1 条已完成任务/)).toBeVisible()
  await deleteDialog.getByRole('button', { name: '确认删除成员' }).click()
  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await page.getByRole('button', { name: '仅已完成历史任务', exact: true }).click()
  drawer = page.getByRole('dialog', { name: '仅已完成历史任务' })
  await expect(drawer.getByText('历史成员', { exact: true })).toBeVisible()
  await expect(drawer.getByText('归档专员', { exact: true })).toBeVisible()
  await drawer.getByRole('button', { name: '恢复未完成' }).click()
  dialog = page.getByRole('dialog', { name: '恢复为未完成' })
  await dialog.getByRole('button', { name: '恢复未完成' }).click()
  await expect(dialog.getByText('原负责人已删除，请先选择当前成员')).toBeVisible()
  await dialog.locator('select').selectOption({ label: '林澄 · 前端工程师' })
  await dialog.getByRole('button', { name: '恢复未完成' }).click()
  await expect(drawer.getByText('林澄', { exact: true })).toBeVisible()

  expect(consoleErrors).toEqual([])
  expect(failedResponses).toEqual([])
})

test('500 条独立测试数据下成员筛选、任务展开与视图切换可用', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: storageKey, value: seedData(500) })
  await page.reload()
  await expect(page.locator('.metric-blue > strong')).toHaveText('250')
  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await expect(page.getByTestId('member-group')).toHaveCount(2)
  await expect(page.locator('.filter-panel')).toHaveCount(0)
  await expect(page.getByPlaceholder('搜索任务、内容或负责人')).toHaveCount(0)
  await page.getByRole('button', { name: '查看成员 测试乙 的任务' }).click()
  await expect(page.getByTestId('member-group')).toHaveCount(1)
  await expect(page.locator('.panel-task-card')).toHaveCount(5)
  const start = Date.now()
  await page.getByRole('button', { name: '查看全部 250 条已完成任务', exact: true }).click()
  await expect(page.locator('.panel-task-card')).toHaveCount(250)
  await expect(page.getByRole('button', { name: '任务 0499', exact: true })).toBeVisible()
  expect(Date.now() - start).toBeLessThan(5000)
  await page.getByRole('link', { name: '任务总览', exact: true }).click()
  await expect(page.getByRole('heading', { name: '任务总览', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await expect(page.getByRole('heading', { name: '任务面板', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '备份与恢复' }).click()
  await expect(page.getByRole('heading', { name: '文件夹自动备份' })).toBeVisible()
  await expect(page.getByRole('link', { name: /记录移交/ })).toHaveCount(0)
})

test('四个主要页面在 1024、1280、1440、1920 宽度无页面级横向溢出', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: storageKey, value: seedData(24) })
  await page.reload()
  await expect(page.locator('.topbar')).not.toContainText('浏览器验收任务板')
  for (const width of [1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 960 })
    for (const route of ['', 'board', 'members', 'settings']) {
      await page.goto(`/#/${route}`)
      await expect(page.locator('h1')).toBeVisible()
      if (!route) {
        const layout = await page.locator('.metrics').evaluate((row) => {
          const cards = Array.from(row.querySelectorAll('.metric')).map((card) => card.getBoundingClientRect())
          const bounds = row.getBoundingClientRect()
          return { widths: cards.map((card) => card.width), remaining: bounds.right - (cards.at(-1)?.right ?? 0) }
        })
        expect(layout.widths).toHaveLength(4)
        expect(Math.max(...layout.widths) - Math.min(...layout.widths)).toBeLessThanOrEqual(1)
        expect(Math.abs(layout.remaining)).toBeLessThanOrEqual(1)
      }
      if (route === 'settings') {
        const layout = await page.locator('.backup-grid').evaluate((grid) => {
          const cards = Array.from(grid.children).map((card) => card.getBoundingClientRect())
          return { leftToRight: cards[0].right <= cards[1].left, sameTop: Math.abs(cards[0].top - cards[1].top) <= 1 }
        })
        expect(layout.leftToRight, `${width}px 备份卡片应左右排列`).toBeTruthy()
        expect(layout.sameTop, `${width}px 备份卡片顶部应对齐`).toBeTruthy()
      }
      const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
      expect(dimensions.scroll, `${width}px /${route} 页面横向溢出`).toBeLessThanOrEqual(dimensions.client + 1)
      if (width === 1440 || (width === 1024 && route === '')) await page.screenshot({ path: `test-results/visual-${width}-${route || 'overview'}.png`, fullPage: true })
    }
  }
})

test('任务面板可精确到个人，完成操作仍需确认且成员管理不混入任务', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: storageKey, value: seedData(2) })
  await page.goto('/#/board')
  await page.reload()
  await expect(page.getByRole('link', { name: '任务列表', exact: true })).toHaveCount(0)
  await expect(page.locator('.task-panel-page > .page-heading .page-actions')).toHaveCount(0)
  await expect(page.getByTestId('member-group')).toHaveCount(2)
  await page.getByRole('button', { name: '查看成员 测试甲 的任务' }).click()
  await expect(page.getByTestId('member-group')).toHaveCount(1)
  await expect(page.locator('.panel-task-card')).toHaveCount(1)
  await expect(page.locator('.panel-task-card')).toContainText('任务 0000')

  await page.getByTestId('member-group').getByRole('button', { name: '新增任务', exact: true }).click()
  const newTaskDialog = page.getByRole('dialog', { name: '新增任务' })
  await expect(newTaskDialog.locator('select')).toHaveValue('member-a')
  await expect(newTaskDialog.locator('input[type="date"]')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/visual-member-add-task.png', fullPage: true, animations: 'disabled' })
  await newTaskDialog.locator('input').nth(0).fill('成员分组快捷新增')
  await newTaskDialog.locator('textarea').nth(0).fill('从当前成员分组创建，无需重复选择负责人')
  await newTaskDialog.getByRole('button', { name: '创建任务', exact: true }).click()
  await expect(newTaskDialog).not.toBeVisible()
  await expect(page.getByRole('button', { name: '成员分组快捷新增', exact: true })).toBeVisible()
  const quickAdded = (await readStoredData(page)).tasks.find((task: { title: string }) => task.title === '成员分组快捷新增')
  expect(quickAdded.assigneeId).toBe('member-a')
  expect(quickAdded.assignedDate).toBeUndefined()

  const taskCard = page.locator('.panel-task-card').filter({ hasText: '任务 0000' })
  await taskCard.getByRole('button', { name: '标记完成' }).click()
  const completeDialog = page.getByRole('dialog', { name: '确认任务已完成' })
  await expect(completeDialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(completeDialog).not.toBeVisible()
  expect((await readStoredData(page)).tasks.find((task: { id: string }) => task.id === 'task-0000').status).toBe('pending')

  await taskCard.getByRole('button', { name: '标记完成' }).click()
  await page.getByRole('dialog', { name: '确认任务已完成' }).getByRole('button', { name: '确认完成日期' }).click()
  await expect.poll(async () => (await readStoredData(page)).tasks.find((task: { id: string }) => task.id === 'task-0000').status).toBe('completed')
  await expect(page.locator('.member-task-section.completed .panel-task-card')).toContainText('任务 0000')
  await page.locator('.panel-task-card').filter({ hasText: '任务 0000' }).getByRole('button', { name: '恢复未完成' }).click()
  await page.getByRole('dialog', { name: '恢复为未完成' }).getByRole('button', { name: '恢复未完成' }).click()
  await expect.poll(async () => (await readStoredData(page)).tasks.find((task: { id: string }) => task.id === 'task-0000').status).toBe('pending')

  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await expect(page.getByRole('heading', { name: '成员列表', exact: true })).toBeVisible()
  await expect(page.locator('.panel-task-card')).toHaveCount(0)
  await expect(page.locator('.member-task-filters, .member-task-list')).toHaveCount(0)
})

test('不支持文件夹写入的浏览器显示边界且保留 JSON 恢复', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true }))
  await page.goto('/#/settings')
  await expect(page.getByText('当前浏览器不支持文件夹自动写入', { exact: true })).toBeVisible()
  await expect(page.getByText(/请使用最新版 Chrome 或 Edge/)).toBeVisible()
  await expect(page.getByRole('button', { name: '同步数据', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '选择 JSON 备份文件', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: '导出 JSON 完整备份' })).toHaveCount(0)
})

test('模拟目录句柄下确认授权、串行自动覆盖和停止同步', async ({ page }) => {
  await page.addInitScript(() => {
    const testWindow = window as unknown as {
      showDirectoryPicker: () => Promise<unknown>
      __pickerCalls: number
      __backupWrites: string[]
      __requestedFiles: string[]
      __activeWrites: number
      __maxActiveWrites: number
    }
    testWindow.__pickerCalls = 0
    testWindow.__backupWrites = []
    testWindow.__requestedFiles = []
    testWindow.__activeWrites = 0
    testWindow.__maxActiveWrites = 0
    testWindow.showDirectoryPicker = async () => {
      testWindow.__pickerCalls += 1
      return {
        name: '模拟备份目录',
        getFileHandle: async (filename: string) => {
          testWindow.__requestedFiles.push(filename)
          return {
            createWritable: async () => {
              let buffer = ''
              return {
                write: async (content: string) => {
                  testWindow.__activeWrites += 1
                  testWindow.__maxActiveWrites = Math.max(testWindow.__maxActiveWrites, testWindow.__activeWrites)
                  await new Promise((resolve) => setTimeout(resolve, 25))
                  buffer = content
                  testWindow.__activeWrites -= 1
                },
                close: async () => { testWindow.__backupWrites.push(buffer) },
                abort: async () => undefined,
              }
            },
          }
        },
      }
    }
  })
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '同步数据', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: '开启文件夹自动备份？' })
  await expect(confirm).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __pickerCalls: number }).__pickerCalls)).toBe(0)
  await confirm.getByRole('button', { name: '确认并选择文件夹' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pickerCalls: number }).__pickerCalls)).toBe(1)
  await expect.poll(() => page.evaluate(() => (window as unknown as { __backupWrites: string[] }).__backupWrites.length)).toBe(1)
  await expect(page.getByText('模拟备份目录', { exact: true })).toBeVisible()
  await expect(page.getByText(/本页仍可同步，刷新后需要重新选择文件夹/)).toBeVisible()

  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await addMember(page, '同步成员', '工程师')
  await expect.poll(() => page.evaluate(() => (window as unknown as { __backupWrites: string[] }).__backupWrites.length)).toBe(2)
  await addTask(page, '自动备份任务', '同步成员 · 工程师')
  await expect.poll(() => page.evaluate(() => (window as unknown as { __backupWrites: string[] }).__backupWrites.length)).toBe(3)
  const result = await page.evaluate(() => {
    const testWindow = window as unknown as { __backupWrites: string[]; __requestedFiles: string[]; __maxActiveWrites: number }
    return { writes: testWindow.__backupWrites, files: testWindow.__requestedFiles, maxActive: testWindow.__maxActiveWrites }
  })
  expect(result.maxActive).toBe(1)
  expect(result.files).toEqual(['团队任务协调台_自动备份.json', '团队任务协调台_自动备份.json', '团队任务协调台_自动备份.json'])
  const latest = JSON.parse(result.writes[2])
  expect(latest.members).toHaveLength(1)
  expect(latest.tasks).toHaveLength(1)
  expect(latest.tasks[0].title).toBe('自动备份任务')

  await page.getByRole('link', { name: '备份与恢复' }).click()
  await expect(page.getByText('最近成功写入', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '停止同步', exact: true }).click()
  await expect(page.getByText('未启用', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await addMember(page, '停止后成员', '设计师')
  await expect.poll(async () => (await readStoredData(page)).members.length).toBe(2)
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => (window as unknown as { __backupWrites: string[] }).__backupWrites.length)).toBe(3)
})


test('更换备份地址保留旧连接，并用删除前文件夹快照自动恢复全部数据', async ({ page }) => {
  await page.addInitScript(() => {
    const testWindow = window as unknown as {
      showDirectoryPicker: () => Promise<unknown>
      __pickerCalls: number
      __pickerQueue: string[]
      __directories: Record<string, { name: string; content: string; writes: number }>
      __handles: Record<string, unknown>
    }
    testWindow.__pickerCalls = 0
    testWindow.__pickerQueue = ['A', 'B', 'cancel']
    testWindow.__directories = {
      A: { name: '备份目录 A', content: '', writes: 0 },
      B: { name: '备份目录 B', content: '', writes: 0 },
    }
    const makeDirectory = (key: string) => ({
      kind: 'directory',
      name: testWindow.__directories[key].name,
      getFileHandle: async (filename: string) => ({
        kind: 'file',
        name: filename,
        createWritable: async () => {
          let buffer = ''
          return {
            write: async (content: string) => { buffer = content },
            close: async () => {
              testWindow.__directories[key].content = buffer
              testWindow.__directories[key].writes += 1
            },
            abort: async () => undefined,
          }
        },
        getFile: async () => {
          const directory = testWindow.__directories[key]
          if (!directory.content) throw new DOMException('文件不存在', 'NotFoundError')
          return new File([directory.content], filename, { type: 'application/json' })
        },
      }),
    })
    testWindow.__handles = { A: makeDirectory('A'), B: makeDirectory('B') }
    testWindow.showDirectoryPicker = async () => {
      testWindow.__pickerCalls += 1
      const next = testWindow.__pickerQueue.shift()
      if (next === 'cancel') throw new DOMException('用户取消', 'AbortError')
      return testWindow.__handles[next!]
    }
  })

  await page.goto('/#/settings')
  await page.getByRole('button', { name: '同步数据', exact: true }).click()
  await page.getByRole('alertdialog', { name: '开启文件夹自动备份？' }).getByRole('button', { name: '确认并选择文件夹' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __directories: Record<string, { writes: number }> }).__directories.A.writes)).toBe(1)

  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await addMember(page, '同步成员', '工程师')
  await addTask(page, '自动备份任务一', '同步成员 · 工程师')
  await addTask(page, '自动备份任务二', '同步成员 · 工程师')
  await expect.poll(() => page.evaluate(() => {
    const content = (window as unknown as { __directories: Record<string, { content: string }> }).__directories.A.content
    return content ? JSON.parse(content).tasks.length : 0
  })).toBe(2)

  await page.getByRole('link', { name: '备份与恢复' }).click()
  await page.getByRole('button', { name: '更改备份地址', exact: true }).click()
  await page.getByRole('alertdialog', { name: '更改自动备份地址？' }).getByRole('button', { name: '选择新备份文件夹' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __directories: Record<string, { writes: number }> }).__directories.B.writes)).toBe(1)
  const changed = await page.evaluate(() => {
    const directories = (window as unknown as { __directories: Record<string, { content: string; writes: number }> }).__directories
    return { a: JSON.parse(directories.A.content), aWrites: directories.A.writes, b: JSON.parse(directories.B.content) }
  })
  expect(changed.b.members).toHaveLength(1)
  expect(changed.b.tasks).toHaveLength(2)
  expect(changed.b.changeLogs).toHaveLength(2)
  expect(changed.b).toEqual(changed.a)

  await page.getByRole('button', { name: '更改备份地址', exact: true }).click()
  await page.getByRole('alertdialog', { name: '更改自动备份地址？' }).getByRole('button', { name: '选择新备份文件夹' }).click()
  await expect(page.getByText('未更改备份文件夹，仍使用：备份目录 B', { exact: true })).toBeVisible()
  await expect(page.locator('.folder-sync-details')).toContainText('备份目录 B')

  await page.getByRole('link', { name: '成员管理', exact: true }).click()
  await addTask(page, '自动备份任务三', '同步成员 · 工程师')
  await expect.poll(() => page.evaluate(() => {
    const content = (window as unknown as { __directories: Record<string, { content: string }> }).__directories.B.content
    return content ? JSON.parse(content).tasks.length : 0
  })).toBe(3)
  expect(await page.evaluate(() => (window as unknown as { __directories: Record<string, { writes: number }> }).__directories.A.writes)).toBe(changed.aWrites)

  await page.getByRole('link', { name: '备份与恢复' }).click()
  const beforeDelete = await page.evaluate(() => JSON.parse((window as unknown as { __directories: Record<string, { content: string }> }).__directories.B.content))
  await page.getByRole('button', { name: '停止同步', exact: true }).click()
  await page.getByRole('link', { name: '任务面板', exact: true }).click()
  await page.getByRole('button', { name: '选择当前筛选全部任务' }).click()
  await page.getByRole('button', { name: '批量删除', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '确认删除 3 条', exact: true }).click()
  await expect.poll(async () => (await readStoredData(page)).tasks.length).toBe(0)

  await page.getByRole('link', { name: '备份与恢复' }).click()
  await page.getByTestId('restore-dropzone').evaluate((zone) => {
    const testWindow = window as unknown as { __handles: Record<string, unknown> }
    const dataTransfer = new DataTransfer()
    Object.defineProperty(dataTransfer, 'items', {
      value: [{ kind: 'file', getAsFileSystemHandle: async () => testWindow.__handles.B }],
    })
    zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
  })
  await expect(page.getByText(/已从 团队任务协调台_自动备份\.json 自动恢复：1 名成员、3 条任务、3 条变更记录/)).toBeVisible()
  await expect.poll(async () => (await readStoredData(page)).tasks.length).toBe(3)
  const restored = await readStoredData(page)
  expect(restored.members).toEqual(beforeDelete.members)
  expect(restored.tasks).toEqual(beforeDelete.tasks)
  expect(restored.changeLogs).toEqual(beforeDelete.changeLogs)
})

test('拖入 JSON 立即恢复，损坏文件、非 JSON、多个项目和缺失备份均不覆盖数据', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: storageKey, value: seedData(2) })
  await page.goto('/#/settings')
  await page.reload()
  await expect(page.getByRole('heading', { name: '从 JSON 完整恢复', exact: true })).toBeVisible()
  expect((await readStoredData(page)).tasks).toHaveLength(2)

  const dropFiles = async (files: Array<{ name: string; content: string }>) => {
    await page.getByTestId('restore-dropzone').evaluate((zone, dropped) => {
      const dataTransfer = new DataTransfer()
      for (const file of dropped) dataTransfer.items.add(new File([file.content], file.name, { type: 'application/json' }))
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
    }, files)
  }

  await dropFiles([{ name: 'broken.json', content: '{broken' }])
  await expect(page.getByText(/JSON 文件已损坏/)).toBeVisible()
  expect((await readStoredData(page)).tasks).toHaveLength(2)
  await dropFiles([{ name: 'not-json.txt', content: 'hello' }])
  await expect(page.getByText(/请拖入 JSON 备份文件/)).toBeVisible()
  await dropFiles([{ name: 'one.json', content: '{}' }, { name: 'two.json', content: '{}' }])
  await expect(page.locator('.import-error')).toContainText('一次只能拖入一个 JSON 文件或一个自动备份文件夹')
  await page.getByTestId('restore-dropzone').evaluate((zone) => {
    const dataTransfer = new DataTransfer()
    Object.defineProperty(dataTransfer, 'items', {
      value: [{ kind: 'file', getAsFileSystemHandle: async () => ({
        kind: 'directory', name: '空目录',
        getFileHandle: async () => { throw new DOMException('文件不存在', 'NotFoundError') },
      }) }],
    })
    zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
  })
  await expect(page.getByText(/文件夹中找不到 团队任务协调台_自动备份\.json/)).toBeVisible()
  expect((await readStoredData(page)).tasks).toHaveLength(2)

  await dropFiles([{ name: 'valid.json', content: JSON.stringify(seedData(1)) }])
  await expect(page.getByText(/已从 valid\.json 自动恢复：2 名成员、1 条任务、1 条变更记录/)).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect.poll(async () => (await readStoredData(page)).tasks.length).toBe(1)
})
