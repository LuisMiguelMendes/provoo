import { useEffect, useState, type FormEvent } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Field, Input, Loading, Textarea, Toggle, useFlash } from '../../../components/ui'
import { isWhatsapp, onlyDigits, safeUrl } from '../../../lib/url'
import type { StoreHoursSchedule, StoreSettings } from '../../../lib/types'
import type { SectionProps } from '../StoreManager'

const DAYS = [
  ['monday', 'Segunda-feira'], ['tuesday', 'Terça-feira'], ['wednesday', 'Quarta-feira'],
  ['thursday', 'Quinta-feira'], ['friday', 'Sexta-feira'], ['saturday', 'Sábado'], ['sunday', 'Domingo'],
] as const
const defaultHours = (): StoreHoursSchedule => Object.fromEntries(DAYS.map(([day]) => [day, { open: '09:00', close: '18:00', closed: true }]))

export default function Info({ storeId, store, reload }: SectionProps) {
  const [s, setS] = useState<StoreSettings | null>(null)
  const [name, setName] = useState(store.name); const [desc, setDesc] = useState(store.description ?? '')
  const [flash, say] = useFlash()
  useEffect(() => { supabase.from('store_settings').select('*').eq('store_id', storeId).maybeSingle().then(({ data, error }) => error ? say('err', errMsg(error)) : setS(data as StoreSettings)) }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <Loading />
  const schedule = s.hours_schedule ?? defaultHours()
  const setDay = (day: keyof StoreHoursSchedule, key: 'open' | 'close' | 'closed', value: string | boolean) => {
    const current = schedule[day] ?? { open: '09:00', close: '18:00', closed: true }
    set('hours_schedule', { ...schedule, [day]: { ...current, [key]: value } } as StoreSettings['hours_schedule'])
  }
  const set = <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => setS({ ...s, [k]: v })

  async function save(e: FormEvent) {
    e.preventDefault()
    const openDays = Object.values(schedule).filter((day) => day && !day.closed)
    if (!openDays.length) return say('err', 'Marque pelo menos um dia de funcionamento.')
    if (openDays.some((day) => day!.open >= day!.close)) return say('err', 'O horário de fechamento deve ser depois do horário de abertura.')
    const wa = s!.whatsapp ? onlyDigits(s!.whatsapp) : null
    if (wa && !isWhatsapp(wa)) return say('err', 'WhatsApp: use país + DDD + número (10 a 15 dígitos).')
    for (const u of [s!.maps_url, s!.google_review_url]) if (u && !safeUrl(u)) return say('err', 'Links devem começar com http:// ou https://')
    const { store_id: _ignored, ...rest } = s!
    void _ignored
    const a = await supabase.from('store_settings').update({ ...rest, whatsapp: wa, hours_text: null, hours_schedule: schedule }).eq('store_id', storeId)
    const b = await supabase.from('stores').update({ name, description: desc || null }).eq('id', storeId)
    const e2 = a.error ?? b.error
    if (e2) return say('err', errMsg(e2))
    say('ok', 'Dados da loja salvos.'); reload()
  }
  const t = (k: keyof StoreSettings) => (e: { target: { value: string } }) => set(k, (e.target.value || null) as never)
  return (
    <form className="stack" onSubmit={save}>
      <h1>Dados da loja</h1><p className="muted">Essas informações também aparecem na página pública da sua loja.</p>{flash}
      <Card>
        <div className="grid">
          <Field label="Nome da loja"><Input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="WhatsApp com código do país e DDD" hint="Ex.: 55 11 99999-9999"><Input inputMode="numeric" value={s.whatsapp ?? ''} onChange={t('whatsapp')} placeholder="5511999999999" /></Field>
          <div className="span2"><Field label="Descrição"><Textarea maxLength={1000} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field></div>
          <Field label="Endereço"><Input value={s.address ?? ''} onChange={t('address')} /></Field>
          <Field label="Google Maps (link)"><Input value={s.maps_url ?? ''} onChange={t('maps_url')} /></Field>
          <Field label="Avaliação Google (link)"><Input value={s.google_review_url ?? ''} onChange={t('google_review_url')} /></Field>
          <div className="span2 hours-editor">
            <div><strong>Horário de funcionamento</strong><p className="muted">Marque os dias abertos e informe os horários de abertura e fechamento.</p></div>
            {s.hours_text && !s.hours_schedule && <p className="notice info">Este horário foi cadastrado em texto. Ao salvar a nova agenda, ele será substituído pelos dias e horários abaixo.</p>}
            <div className="hours-days">{DAYS.map(([day, label]) => {
              const value = schedule[day] ?? { open: '09:00', close: '18:00', closed: true }
              return <div className={`hours-day${value.closed ? ' is-closed' : ''}`} key={day}>
                <label className="hours-day-name"><input type="checkbox" checked={!value.closed} onChange={(e) => setDay(day, 'closed', !e.target.checked)} /><span>{label}</span></label>
                <label className="hours-time"><span>Abre</span><Input type="time" value={value.open} disabled={value.closed} onChange={(e) => setDay(day, 'open', e.target.value)} /></label>
                <label className="hours-time"><span>Fecha</span><Input type="time" value={value.close} disabled={value.closed} onChange={(e) => setDay(day, 'close', e.target.value)} /></label>
                {value.closed && <span className="hours-closed-label">Fechado</span>}
              </div>
            })}</div>
          </div>
          <Field label="Aviso de frete"><Input value={s.shipping_note ?? ''} onChange={t('shipping_note')} /></Field>
          <div className="span2"><Field label="Política de trocas"><Textarea maxLength={600} value={s.exchange_policy ?? ''} onChange={t('exchange_policy')} /></Field></div>
          <Toggle label="Aceita retirada na loja" checked={s.accepts_pickup} onChange={(v) => set('accepts_pickup', v)} />
          <Toggle label="Aceita entrega" checked={s.accepts_delivery} onChange={(v) => set('accepts_delivery', v)} />
        </div>
        <Btn kind="primary" type="submit">Salvar</Btn>
      </Card>
    </form>
  )
}
