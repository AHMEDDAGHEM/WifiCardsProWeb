import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET() {
  const points = await prisma.sellingPoint.findMany({
    orderBy: { id: 'asc' },
    include: { debts: { orderBy: { createdAt: 'desc' } } },
  })
  return NextResponse.json({ points })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    if (body.type === 'point') {
      const sp = await prisma.sellingPoint.create({
        data: {
          name: String(body.name ?? '').trim(),
          code: String(body.code ?? '').trim(),
          commissionPct: Number(body.commissionPct || 0),
          phone: String(body.phone ?? '').trim(),
          notes: String(body.notes ?? '').trim(),
        },
      })
      return NextResponse.json({ point: sp })
    }
    if (body.type === 'debt') {
      const entry = await prisma.debtEntry.create({
        data: {
          sellingPointId: Number(body.sellingPointId),
          amount: Number(body.amount || 0),
          paidAmount: Number(body.paidAmount || 0),
          note: String(body.note ?? '').trim(),
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
        },
      })
      return NextResponse.json({ entry })
    }
    if (body.type === 'pay') {
      const id = Number(body.id)
      const addPay = Number(body.amount || 0)
      const cur = await prisma.debtEntry.findUnique({ where: { id } })
      if (!cur) return NextResponse.json({ error: 'غير موجود' }, { status: 404 })
      const updated = await prisma.debtEntry.update({
        where: { id },
        data: { paidAmount: cur.paidAmount + addPay },
      })
      return NextResponse.json({ entry: updated })
    }
    return NextResponse.json({ error: 'نوع عملية غير معروف' }, { status: 400 })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'خطأ في الحفظ' }, { status: 500 })
  }
}
