import { createHash } from 'node:crypto'
import { and, desc, eq, isNull } from 'drizzle-orm'
import type { DB } from './client'
import * as s from './schema'
import { SHOWCASE_AWB } from './showcase'

/**
 * Foto bukti contoh untuk laporan barang tertukar (peraga).
 * Berkas ada di scripts/assets/showcase (lihat SUMBER.md di sana untuk asal dan lisensinya).
 * Aman dijalankan berulang: baris yang sudah punya berkas dilewati.
 */
export const SHOWCASE_PHOTOS = [
  // KS-0412 (Dina, data awal): mengisi dua baris foto yang semula tanpa berkas.
  { awb: 'JT110461625999', fileName: 'Foto-unboxing-1.jpg', asset: 'isi-paket-bubble.jpg' },
  { awb: 'JT110461625999', fileName: 'Foto-unboxing-2.jpg', asset: 'isi-paket-komponen.jpg' },
  // Kasus peraga Diproses (pesan sepatu, yang datang buku).
  { awb: SHOWCASE_AWB.diproses, fileName: 'Kemasan-paket.jpg', asset: 'kemasan-paket.jpg' },
  { awb: SHOWCASE_AWB.diproses, fileName: 'Isi-paket-buku.jpg', asset: 'isi-paket-buku.jpg' },
  // Kasus peraga Selesai (pesan tas ransel, yang datang paket orang lain).
  { awb: SHOWCASE_AWB.selesai, fileName: 'Isi-paket-tertukar.jpg', asset: 'isi-paket-tertukar.jpg' },
] as const

type Put = (key: string, data: Buffer, mime: string) => Promise<void>
type Read = (asset: string) => Promise<Buffer>

export async function attachShowcasePhotos(db: DB, read: Read, put: Put) {
  const done: { code: string; fileName: string; state: 'ditambahkan' | 'diisi' | 'sudah ada' }[] = []
  const skipped: string[] = []
  for (const p of SHOWCASE_PHOTOS) {
    const [row] = await db
      .select({ caseId: s.cases.id, code: s.cases.code, reporterId: s.cases.reporterId, createdAt: s.cases.createdAt, shipmentId: s.shipments.id })
      .from(s.cases)
      .innerJoin(s.shipments, eq(s.shipments.id, s.cases.shipmentId))
      .where(eq(s.shipments.awb, p.awb))
      .orderBy(desc(s.cases.id))
      .limit(1)
    if (!row) {
      skipped.push(`${p.awb} (belum ada laporan)`)
      continue
    }
    const [existing] = await db
      .select({ id: s.evidence.id, storageKey: s.evidence.storageKey })
      .from(s.evidence)
      .where(and(eq(s.evidence.shipmentId, row.shipmentId), eq(s.evidence.fileName, p.fileName), eq(s.evidence.ownerType, 'user'), isNull(s.evidence.deletedAt)))
      .limit(1)
    if (existing?.storageKey) {
      done.push({ code: row.code, fileName: p.fileName, state: 'sudah ada' })
      continue
    }

    const data = await read(p.asset)
    const key = `${row.shipmentId}/peraga-${p.fileName}`
    await put(key, data, 'image/jpeg')
    const file = { storageKey: key, mime: 'image/jpeg', size: data.length, sha256: createHash('sha256').update(data).digest('hex') }

    let evidenceId = existing?.id
    if (evidenceId) {
      await db.update(s.evidence).set(file).where(eq(s.evidence.id, evidenceId))
    } else {
      const [ins] = await db
        .insert(s.evidence)
        .values({
          shipmentId: row.shipmentId, ownerType: 'user', uploadedBy: row.reporterId, kind: 'unboxing', mediaType: 'image', source: 'device', fileName: p.fileName, ...file,
          createdAt: new Date(row.createdAt.getTime() - 10 * 60_000), lockedAt: row.createdAt,
        })
        .returning({ id: s.evidence.id })
      evidenceId = ins.id
    }
    await db.insert(s.caseEvidence).values({ caseId: row.caseId, evidenceId }).onConflictDoNothing()
    done.push({ code: row.code, fileName: p.fileName, state: existing ? 'diisi' : 'ditambahkan' })
  }
  return { done, skipped }
}
