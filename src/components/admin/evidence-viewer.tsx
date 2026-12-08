'use client'

import { useCallback, useEffect, useState } from 'react'
import { duration, fileSize, fmtDateTime } from '@/lib/format'
import { Icon } from '../icon'
import { Button, Chip, btnClass, cx } from '../ui'

export type ViewerItem = {
  id: number
  fileName: string
  mediaType: string
  ownerType: 'courier' | 'user'
  kind: string
  hasFile: boolean
  /** Ada di brankas pelapor tetapi belum dilampirkan ke kasus (belum terkunci, masih bisa dihapus pelapor). */
  pending?: boolean
  url: string | null
  provider: string | null
  size: number | null
  durationSec: number | null
  sha256: string | null
  createdAt: string
}

const fileSrc = (id: number) => `/api/evidence/${id}/file`
/** Foto/video pelapor selalu mendapat ubin pratinjau, juga bila berkasnya tidak tersimpan. */
const isMedia = (e: ViewerItem) => e.ownerType === 'user' && (e.mediaType === 'image' || e.mediaType === 'video')
/** Tautan eksternal pelapor (Google Drive, OneDrive, dll.): tampil di bagian sendiri dengan alamat lengkapnya. */
const isLink = (e: ViewerItem) => e.mediaType === 'link' && !!e.url
const noun = (e: ViewerItem) => (e.mediaType === 'video' ? 'video' : 'foto')
const courierLabel = (e: ViewerItem) => (e.kind === 'handover' ? 'Bukti serah terima OTP' : e.kind === 'hub_scan' ? e.fileName : 'Bukti pengambilan')

/** Grafis pengganti: bingkai foto putus-putus yang dicoret, untuk berkas yang tidak bisa ditampilkan. */
function MissingArt({ video, className }: { video: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="10" y="10" width="100" height="76" rx="8" strokeDasharray="5 6" />
      {video ? (
        <path d="M51 34l24 14-24 14z" />
      ) : (
        <>
          <circle cx="42" cy="36" r="7" />
          <path d="M22 74l24-24 14 14 12-12 26 22" />
        </>
      )}
      <path d="M16 90L104 6" strokeWidth="3" />
    </svg>
  )
}

/** Lampiran kasus untuk admin: foto & video pelapor dapat dipratinjau langsung, tautan dibuka di tab baru. */
export function EvidenceViewer({ items }: { items: ViewerItem[] }) {
  const media = items.filter(isMedia)
  const links = items.filter(isLink)
  const rest = items.filter((e) => !isMedia(e) && !isLink(e))
  const [open, setOpen] = useState<number | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const copy = async (e: ViewerItem) => {
    try {
      await navigator.clipboard.writeText(e.url!)
      setCopied(e.id)
      setTimeout(() => setCopied((c) => (c === e.id ? null : c)), 2000)
    } catch {
      window.prompt('Salin tautan ini:', e.url!)
    }
  }
  // Berkas yang tercatat tetapi gagal dimuat (mis. hilang dari storage) diperlakukan sama dengan yang kosong.
  const [broken, setBroken] = useState<ReadonlySet<number>>(new Set())
  const markBroken = useCallback((id: number) => setBroken((b) => (b.has(id) ? b : new Set(b).add(id))), [])
  const missing = (e: ViewerItem) => !e.hasFile || broken.has(e.id)
  const cur = open === null ? null : media[open]
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + media.length) % media.length)), [media.length])

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, go])

  if (!items.length) return null
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      {media.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-nu">Foto dan video pelapor · klik untuk pratinjau</span>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
            {media.map((e, i) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  className="group relative block aspect-square w-full overflow-hidden rounded-r border border-line bg-nu-bg focus-visible:outline-2 focus-visible:outline-navy"
                  aria-label={missing(e) ? `${e.fileName}: ${noun(e)} tidak bisa ditampilkan` : `Pratinjau ${noun(e)} ${e.fileName}`}
                >
                  {missing(e) ? (
                    <span className="flex size-full flex-col items-center justify-center gap-1 border border-dashed border-line-d bg-white/60 px-1.5 text-center text-mut">
                      <MissingArt video={e.mediaType === 'video'} className="w-10" />
                      <span className="w-full truncate text-[11px] leading-tight">{e.fileName}</span>
                      <span className="text-[11px] leading-tight font-medium text-er">Tidak tersedia</span>
                    </span>
                  ) : e.mediaType === 'video' ? (
                    <>
                      <video src={`${fileSrc(e.id)}#t=0.1`} preload="metadata" muted playsInline onError={() => markBroken(e.id)} className="size-full bg-black object-cover" />
                      <span className="absolute inset-0 grid place-items-center">
                        <span className="grid size-10 place-items-center rounded-full bg-white/90 text-navy"><Icon name="play" size={18} /></span>
                      </span>
                      {e.durationSec ? <span className="absolute right-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 text-[11px] text-white">{duration(e.durationSec)}</span> : null}
                    </>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fileSrc(e.id)} alt={e.fileName} loading="lazy" onError={() => markBroken(e.id)} className="size-full object-cover transition-transform group-hover:scale-[1.03]" />
                  )}
                  {e.pending && <span className="absolute top-1.5 left-1.5 rounded-full bg-wn-bg px-1.5 text-[11px] leading-5 font-semibold text-wn">Belum dilampirkan</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {links.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-medium text-nu">Tautan dari pelapor · dibuka di tab baru</span>
          <ul className="divide-y divide-line">
            {links.map((e) => (
              <li key={e.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="flex min-w-0 items-center gap-1.5 text-[14px]">
                    <Icon name="link" size={16} className="shrink-0 text-navy" />
                    <span className="truncate font-medium">{e.fileName}</span>
                    <span className="shrink-0 text-mut">· {e.provider || 'Tautan'}</span>
                    {e.pending && <Chip tone="wn" className="shrink-0">Belum dilampirkan</Chip>}
                  </p>
                  <a className="lnk text-[13px] break-all" href={e.url!} target="_blank" rel="noopener noreferrer nofollow">{e.url}</a>
                  <span className="text-[13px] text-mut">Ditambahkan {fmtDateTime(e.createdAt)}</span>
                </div>
                <div className="flex shrink-0 gap-2">
                  <a className={btnClass('secondary', undefined, 'sm')} href={e.url!} target="_blank" rel="noopener noreferrer nofollow">
                    <Icon name="external" size={17} />Buka tautan
                  </a>
                  <Button variant="secondary" size="sm" icon={copied === e.id ? 'check' : 'link'} onClick={() => copy(e)}>
                    {copied === e.id ? 'Tersalin' : 'Salin'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-mut">Tautan eksternal dicatat apa adanya, tanpa cap integritas. Isinya dapat berubah di luar sistem ini.</p>
        </div>
      )}

      {items.some((e) => e.pending) && (
        <p className="text-[13px] text-mut">Bertanda “Belum dilampirkan”: ada di brankas pelapor tetapi belum dilampirkan ke kasus, sehingga belum terkunci dan masih dapat dihapus pelapor.</p>
      )}

      {rest.length > 0 && (
        <ul className="flex flex-col gap-2 text-[14px]">
          {rest.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2">
              {e.hasFile ? (
                <a className="lnk truncate" href={fileSrc(e.id)} target="_blank" rel="noreferrer">{e.fileName}</a>
              ) : (
                <span className="truncate">{e.ownerType === 'courier' ? courierLabel(e) : e.fileName}</span>
              )}
              <Chip tone={e.pending ? 'wn' : e.ownerType === 'courier' ? 'nb' : 'nu'}>{e.pending ? 'Belum dilampirkan' : e.ownerType === 'courier' ? 'Dicatat kurir' : 'Oleh pelapor'}</Chip>
            </li>
          ))}
        </ul>
      )}

      {cur && open !== null && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-[#0B1220]" role="dialog" aria-modal="true" aria-label={`Pratinjau ${cur.fileName}`}>
          <div className="flex min-h-14 items-center gap-3 px-4 text-white">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{cur.fileName}</p>
              <p className="text-[13px] text-[#9FB3D6]">
                {[`${open + 1} / ${media.length}`, cur.mediaType === 'video' ? 'Video' : 'Foto', cur.durationSec ? duration(cur.durationSec) : '', missing(cur) ? 'tidak tersedia' : fileSize(cur.size), `diunggah ${fmtDateTime(cur.createdAt)}`].filter(Boolean).join(' · ')}
              </p>
            </div>
            {!missing(cur) && (
              <>
                <a href={fileSrc(cur.id)} target="_blank" rel="noreferrer" className="grid size-11 place-items-center rounded-r hover:bg-white/10" aria-label="Buka berkas asli di tab baru" title="Buka berkas asli"><Icon name="external" size={20} /></a>
                <a href={fileSrc(cur.id)} download={cur.fileName} className="grid size-11 place-items-center rounded-r hover:bg-white/10" aria-label="Unduh berkas" title="Unduh"><Icon name="download" size={20} /></a>
              </>
            )}
            <button type="button" onClick={() => setOpen(null)} className="grid size-11 place-items-center rounded-r hover:bg-white/10" aria-label="Tutup pratinjau" autoFocus><Icon name="x" size={22} /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 md:p-8">
            {missing(cur) ? (
              <div key={cur.id} role="img" aria-label={`${cur.fileName}: ${noun(cur)} tidak bisa ditampilkan dan perlu diunggah ulang oleh pelapor`} className="flex max-w-md flex-col items-center gap-4 px-14 text-center text-white">
                <MissingArt video={cur.mediaType === 'video'} className="w-36 text-[#9FB3D6] md:w-44" />
                <p className="text-[19px] font-semibold">{cur.mediaType === 'video' ? 'Video' : 'Foto'} ini tidak bisa ditampilkan</p>
                <p className="text-[15px] leading-relaxed text-[#C9D6EC]">
                  Nama berkas tercatat pada laporan, tetapi isinya tidak tersimpan. Konfirmasikan kepada pelapor bahwa {noun(cur)} ini harus diunggah ulang.
                </p>
                <p className="text-[13px] text-[#9FB3D6]">Gunakan balasan “Minta foto tambahan” di percakapan dengan pelapor.</p>
              </div>
            ) : cur.mediaType === 'video' ? (
              <video key={cur.id} src={fileSrc(cur.id)} controls autoPlay playsInline onError={() => markBroken(cur.id)} className="max-h-full max-w-full rounded-r bg-black" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={cur.id} src={fileSrc(cur.id)} alt={cur.fileName} onError={() => markBroken(cur.id)} className="max-h-full max-w-full rounded-r object-contain" />
            )}
            {media.length > 1 && (
              <>
                <button type="button" onClick={() => go(-1)} className="absolute left-3 grid size-12 place-items-center rounded-full bg-white/90 text-navy" aria-label="Sebelumnya"><Icon name="left" size={24} /></button>
                <button type="button" onClick={() => go(1)} className="absolute right-3 grid size-12 place-items-center rounded-full bg-white/90 text-navy" aria-label="Berikutnya"><Icon name="right" size={24} /></button>
              </>
            )}
          </div>
          {media.length > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto px-4 pb-2">
              {media.map((m, i) => (
                <button key={m.id} type="button" onClick={() => setOpen(i)} aria-label={`Lihat ${m.fileName}`} aria-current={i === open} className={cx('size-14 shrink-0 overflow-hidden rounded-r border-2', i === open ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100')}>
                  {missing(m) ? (
                    <span className="grid size-full place-items-center bg-[#1C2A44] text-[#9FB3D6]"><MissingArt video={m.mediaType === 'video'} className="w-8" /></span>
                  ) : m.mediaType === 'video' ? (
                    <span className="grid size-full place-items-center bg-[#1C2A44] text-white"><Icon name="play" size={18} /></span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fileSrc(m.id)} alt="" className="size-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          )}
          {cur.sha256 && !missing(cur) && <p className="truncate px-4 pb-4 text-center font-mono text-[11px] text-[#9FB3D6]">SHA-256 {cur.sha256}</p>}
        </div>
      )}
    </div>
  )
}
