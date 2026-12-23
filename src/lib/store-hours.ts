import type { StoreHoursSchedule } from './types'

const DAYS: [keyof StoreHoursSchedule, string][] = [
  ['monday', 'Segunda'], ['tuesday', 'Terça'], ['wednesday', 'Quarta'],
  ['thursday', 'Quinta'], ['friday', 'Sexta'], ['saturday', 'Sábado'], ['sunday', 'Domingo'],
]

export function formatStoreHours(schedule: StoreHoursSchedule | null | undefined) {
  if (!schedule) return ''
  return DAYS.flatMap(([key, label]) => {
    const day = schedule[key]
    if (!day || day.closed) return []
    return [`${label}: ${day.open}–${day.close}`]
  }).join(' · ')
}

const WEEK = [
  { key: 'sunday', label: 'domingo' }, { key: 'monday', label: 'segunda-feira' },
  { key: 'tuesday', label: 'terça-feira' }, { key: 'wednesday', label: 'quarta-feira' },
  { key: 'thursday', label: 'quinta-feira' }, { key: 'friday', label: 'sexta-feira' },
  { key: 'saturday', label: 'sábado' },
] as const

export function currentStoreHours(schedule: StoreHoursSchedule | null | undefined, now = new Date()) {
  if (!schedule) return ''
  const today = WEEK[now.getDay()]
  const todayHours = schedule[today.key]
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  if (todayHours && !todayHours.closed && time >= todayHours.open && time < todayHours.close) return `Aberto até ${todayHours.close}`

  for (let offset = 0; offset < 7; offset++) {
    const day = WEEK[(now.getDay() + offset) % 7]
    const hours = schedule[day.key]
    if (!hours || hours.closed || (offset === 0 && hours.open <= time)) continue
    const when = offset === 0 ? 'hoje' : offset === 1 ? 'amanhã' : `na ${day.label}`
    return `Fechado · abre ${when} às ${hours.open}`
  }
  return 'Fechado'
}
