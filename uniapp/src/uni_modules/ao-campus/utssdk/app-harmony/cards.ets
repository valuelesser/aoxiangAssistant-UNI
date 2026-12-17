import { fileIo as fs } from '@kit.CoreFileKit'
import { BusinessError } from '@kit.BasicServicesKit'
import { formBindingData, formInfo, formProvider } from '@kit.FormKit'
import { hilog } from '@kit.PerformanceAnalysisKit'

const TAG = 'AoxiangCards'
const SNAPSHOT = 'campus-card-snapshot.json'

interface Day {
  date: string
  lines: string[]
}
interface Snapshot {
  gpa: string
  weighted: string
  electricity: string
  network: string
  days: Day[]
}
interface Content {
  kind: string
  compact: boolean
  gpa: string
  weighted: string
  electricity: string
  network: string
  today: string
  second: string
  third: string
  tomorrow: string
}

export function readCardSnapshot(filesDir: string): Snapshot {
  try {
    return JSON.parse(fs.readTextSync(filesDir + '/' + SNAPSHOT)) as Snapshot
  } catch (error) {
    const code = (error as BusinessError).code
    if (code !== 13900002) hilog.warn(0x0001, TAG, 'Snapshot read failed: %{public}d', code ?? 0)
    return { gpa: '—', weighted: '—', electricity: '—', network: '—', days: [] }
  }
}

export function cardData(snapshot: Snapshot, kind: string, dimension: number): formBindingData.FormBindingData {
  const d = new Date()
  const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  const index = snapshot.days.findIndex((day: Day) => day.date === key)
  const lines: string[] = index >= 0 ? snapshot.days[index].lines : []
  const tomorrow: string[] = index >= 0 && index+1 < snapshot.days.length ? snapshot.days[index+1].lines : []
  const content: Content = {
    compact: kind === 'Combined' && dimension === formInfo.FormDimension.Dimension_1_2,
    kind, gpa: snapshot.gpa, weighted: snapshot.weighted, electricity: snapshot.electricity, network: snapshot.network,
    today: lines[0] || (index >= 0 ? '今日暂无安排' : '—'), second: lines[1] || '', third: lines[2] || '',
    tomorrow: tomorrow[0] || (index >= 0 && index+1 < snapshot.days.length ? '明日暂无安排' : '—')
  }
  return formBindingData.createFormBindingData(content)
}

export async function updateCards(filesDir: string, value: string): Promise<void> {
  const snapshot = JSON.parse(value) as Snapshot
  const path = filesDir + '/' + SNAPSHOT
  const temporary = path + '.tmp'
  const file = fs.openSync(temporary, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC)
  try {
    fs.writeSync(file.fd, value)
  } finally {
    fs.closeSync(file)
  }
  // The form extension can read the old or the new complete snapshot during a write.
  fs.renameSync(temporary, path)
  const forms = await formProvider.getPublishedRunningFormInfos()
  let updated = 0
  let attempted = 0
  for (const form of forms) {
    if (form.abilityName !== 'CampusFormAbility') continue
    attempted++
    try {
      await formProvider.updateForm(form.formId, cardData(snapshot, form.formName, form.dimension))
      updated++
    } catch (error) {
      hilog.warn(0x0001, TAG, 'Widget update failed: %{public}d', (error as BusinessError).code ?? 0)
    }
  }
  hilog.info(0x0001, TAG, 'Updated %{public}d of %{public}d widgets', updated, attempted)
}
