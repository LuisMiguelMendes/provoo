import { useEffect, useState, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'

export const Loading = () => <div className="center muted">Carregando…</div>

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'ok' | 'err'; children: ReactNode }) {
  return <div className={`notice ${kind}`} role={kind === 'err' ? 'alert' : 'status'}>{children}</div>
}

export function Card({ title, actions, children }: { title?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      {(title || actions) && <header className="card-h"><h2>{title}</h2><div className="row">{actions}</div></header>}
      {children}
    </section>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small className="muted">{hint}</small>}</label>
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} />
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} />

export function Btn({ kind = 'default', busy, children, ...p }:
  { kind?: 'default' | 'primary' | 'danger' | 'ghost'; busy?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={`btn ${kind} ${p.className ?? ''}`} disabled={p.disabled || busy}>{busy ? '…' : children}</button>
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="toggle"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>
}

/** Mensagem temporária (sucesso/erro) */
export function useFlash(): [ReactNode, (kind: 'ok' | 'err', msg: string) => void] {
  const [f, setF] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null)
  useEffect(() => { if (!f) return; const t = setTimeout(() => setF(null), 5000); return () => clearTimeout(t) }, [f])
  return [f ? <Notice kind={f.kind}>{f.msg}</Notice> : null, (kind, msg) => setF({ kind, msg })]
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="card-h"><h2>{title}</h2><Btn kind="ghost" onClick={onClose} aria-label="Fechar">✕</Btn></header>
        {children}
      </div>
    </div>
  )
}
