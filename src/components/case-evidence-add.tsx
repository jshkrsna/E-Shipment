'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api } from '@/lib/client'
import { Banner, Button, cx } from './ui'

/** Lampirkan bukti susulan dari brankas ke kasus yang masih berjalan. */
export function CaseEvidenceAdd({ code, awb, available }: { code: string; awb: string; available: { id: number; label: string }[] }) {
  const router = useRouter()
  const [picked, setPicked] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'er'; text: string } | null>(null)

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!picked.length) return
    setBusy(true)
    setMsg(null)
    try {
      const { added } = await api<{ added: number }>(`/api/cases/${code}/evidence`, { method: 'POST', json: { evidenceIds: picked } })
      setPicked([])
      setMsg({ tone: 'ok', text: `${added} bukti ditambahkan ke kasus dan admin sudah diberi tahu.` })
      router.refresh()
    } catch (err) {
      setMsg({ tone: 'er', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-p border border-dashed border-line-d p-4">
      <div className="flex flex-col gap-1">
        <span className="font-semibold">Tambah bukti</span>
        <span className="text-[13px] text-mut">
          {available.length > 0
            ? 'Pilih berkas dari brankas Anda. Berkas yang dilampirkan akan dikunci dan tidak dapat dihapus.'
            : 'Unggah foto atau video ke brankas terlebih dahulu, lalu lampirkan di sini.'}
        </span>
      </div>
      {available.map((e) => (
        <label key={e.id} className={cx('flex min-h-12 cursor-pointer items-center gap-3 rounded-r px-3 py-2', picked.includes(e.id) ? 'border border-navy bg-nb-bg/60 shadow-[inset_0_0_0_1px_var(--color-navy)]' : 'border border-line-d bg-white transition-colors hover:border-navy/50')}>
          <input type="checkbox" checked={picked.includes(e.id)} onChange={() => toggle(e.id)} className="size-5 accent-navy" />
          <span className="min-w-0 grow truncate">{e.label}</span>
        </label>
      ))}
      {msg && <Banner tone={msg.tone} icon={msg.tone === 'ok' ? 'check' : 'alert'} role={msg.tone === 'er' ? 'alert' : 'status'}><p className="text-[13px]">{msg.text}</p></Banner>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {available.length > 0 && (
          <Button type="submit" size="sm" icon="plus" disabled={busy || !picked.length}>{busy ? 'Melampirkan…' : picked.length ? `Lampirkan ${picked.length} bukti` : 'Lampirkan bukti'}</Button>
        )}
        <Link className="lnk text-[14px]" href={`/lacak/${awb}/bukti`}>{available.length > 0 ? 'Unggah berkas lain di brankas' : 'Buka brankas'}</Link>
      </div>
    </form>
  )
}
