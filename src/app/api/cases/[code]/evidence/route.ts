import { route, readJson } from '@/server/http'
import { requirePengguna } from '@/server/services/auth'
import { addCaseEvidence } from '@/server/services/cases'

export const POST = route<{ code: string }>(async (req, { code }) => addCaseEvidence(code, await requirePengguna(), await readJson(req)))
