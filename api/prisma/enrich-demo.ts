/**
 * Enriquecimento dos dados demo do Hospital São Lucas para screenshots ricos.
 *
 * - Aditivo: nao apaga nada (depois do seed-demo.ts ja ter rodado)
 * - Idempotente: nao duplica se rodar varias vezes
 * - Foca em popular o perfil da Dra. Ana Costa (medico@demo.com) com:
 *     - 8 plantoes confirmados no passado com FinancialRecord (mix PAID/CONFIRMED/PENDING)
 *     - 4 plantoes confirmados no futuro proximo
 *     - Locais variados (UTI, PS, Emergencia, Centro Cirurgico)
 *     - Notificacoes relevantes
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const ORG_SLUG = 'hospital-demo-screenshots'

function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

async function main() {
  console.log('🌟 Enriquecendo dados demo para screenshots ricos...')

  const today = startOfToday()

  const org = await prisma.organization.findUnique({ where: { slug: ORG_SLUG } })
  if (!org) {
    throw new Error('Organizacao demo nao encontrada. Rode seed-demo.ts primeiro.')
  }

  const ana = await prisma.user.findUnique({ where: { email: 'medico@demo.com' } })
  if (!ana) {
    throw new Error('Usuario medico@demo.com nao encontrado.')
  }

  // 1. Garantir locais variados
  const locationsData = [
    { name: 'UTI Adulto', address: 'Av. Paulista, 1000' },
    { name: 'Pronto-Socorro', address: 'Av. Paulista, 1000' },
    { name: 'Emergência Cardiológica', address: 'Av. Paulista, 1000 — 3º andar' },
    { name: 'Centro Cirúrgico', address: 'Av. Paulista, 1000 — 5º andar' },
  ]

  const locations = await Promise.all(
    locationsData.map(async (data) => {
      let loc = await prisma.location.findFirst({
        where: { organizationId: org.id, name: data.name },
      })
      if (!loc) {
        loc = await prisma.location.create({
          data: {
            organizationId: org.id,
            name: data.name,
            address: data.address,
            city: 'São Paulo',
            state: 'SP',
          },
        })
      }
      return loc
    }),
  )

  // 2. Escala para a Emergência Cardio
  const cardioLoc = locations.find((l) => l.name === 'Emergência Cardiológica')!
  const cardioScheduleTitle = `Escala Emergência Cardio — ${today.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`
  let cardioSchedule = await prisma.schedule.findFirst({
    where: {
      organizationId: org.id,
      locationId: cardioLoc.id,
      title: cardioScheduleTitle,
    },
  })
  if (!cardioSchedule) {
    cardioSchedule = await prisma.schedule.create({
      data: {
        organizationId: org.id,
        locationId: cardioLoc.id,
        title: cardioScheduleTitle,
        description: 'Plantões cardiologia da emergência',
        startDate: addDays(today, -30),
        endDate: addDays(today, 30),
        status: 'PUBLISHED',
        publishedAt: addDays(today, -30),
      },
    })
  }

  // 3. Confirmações passadas para Ana — 8 plantões historico + 4 futuros
  // Estrutura: criar Shift -> ShiftConfirmation -> FinancialRecord
  const historyData: Array<{
    daysOffset: number
    locationIdx: number
    startTime: string
    endTime: string
    specialty: string
    value: number
    financialStatus: 'PAID' | 'CONFIRMED' | 'PENDING'
    paid: boolean
  }> = [
    // Passados pagos
    { daysOffset: -28, locationIdx: 0, startTime: '07:00', endTime: '19:00', specialty: 'Medicina Intensiva', value: 120000, financialStatus: 'PAID', paid: true },
    { daysOffset: -26, locationIdx: 1, startTime: '19:00', endTime: '07:00', specialty: 'Medicina de Emergência', value: 150000, financialStatus: 'PAID', paid: true },
    { daysOffset: -22, locationIdx: 2, startTime: '07:00', endTime: '19:00', specialty: 'Emergência Cardiológica', value: 140000, financialStatus: 'PAID', paid: true },
    { daysOffset: -19, locationIdx: 0, startTime: '19:00', endTime: '07:00', specialty: 'Medicina Intensiva', value: 150000, financialStatus: 'PAID', paid: true },
    // Confirmados aguardando pagamento (este mês)
    { daysOffset: -14, locationIdx: 1, startTime: '07:00', endTime: '19:00', specialty: 'Medicina de Emergência', value: 120000, financialStatus: 'CONFIRMED', paid: false },
    { daysOffset: -10, locationIdx: 2, startTime: '19:00', endTime: '07:00', specialty: 'Emergência Cardiológica', value: 155000, financialStatus: 'CONFIRMED', paid: false },
    { daysOffset: -6, locationIdx: 0, startTime: '07:00', endTime: '19:00', specialty: 'Medicina Intensiva', value: 120000, financialStatus: 'CONFIRMED', paid: false },
    // Pendente
    { daysOffset: -2, locationIdx: 1, startTime: '19:00', endTime: '07:00', specialty: 'Medicina de Emergência', value: 150000, financialStatus: 'PENDING', paid: false },
    // Futuros confirmados (Ana ja garantiu)
    { daysOffset: 1, locationIdx: 2, startTime: '19:00', endTime: '07:00', specialty: 'Emergência Cardiológica', value: 155000, financialStatus: 'PENDING', paid: false },
    { daysOffset: 3, locationIdx: 0, startTime: '07:00', endTime: '19:00', specialty: 'Medicina Intensiva', value: 120000, financialStatus: 'PENDING', paid: false },
    { daysOffset: 5, locationIdx: 1, startTime: '19:00', endTime: '07:00', specialty: 'Medicina de Emergência', value: 150000, financialStatus: 'PENDING', paid: false },
    { daysOffset: 8, locationIdx: 0, startTime: '19:00', endTime: '07:00', specialty: 'Medicina Intensiva', value: 150000, financialStatus: 'PENDING', paid: false },
  ]

  // Verifica se ja foi enriquecido (procura por confirmacoes da Ana com FinancialRecord)
  const existingFinancialRecords = await prisma.financialRecord.count({
    where: { userId: ana.id },
  })

  if (existingFinancialRecords > 0) {
    console.log(`⏭️  Ja existem ${existingFinancialRecords} registros financeiros para Ana. Pulando para evitar duplicacao.`)
  } else {
    let created = 0
    let totalPaid = 0
    let totalReceivable = 0

    for (const entry of historyData) {
      const date = addDays(today, entry.daysOffset)
      const location = locations[entry.locationIdx]!

      // Decide qual schedule usar
      const targetSchedule =
        entry.locationIdx === 2
          ? cardioSchedule
          : await (async () => {
              let s = await prisma.schedule.findFirst({
                where: { organizationId: org.id, locationId: location.id, status: 'PUBLISHED' },
              })
              if (!s) {
                s = await prisma.schedule.create({
                  data: {
                    organizationId: org.id,
                    locationId: location.id,
                    title: `Escala ${location.name} — ${today.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`,
                    description: `Plantões ${location.name}`,
                    startDate: addDays(today, -30),
                    endDate: addDays(today, 30),
                    status: 'PUBLISHED',
                    publishedAt: addDays(today, -30),
                  },
                })
              }
              return s
            })()

      const shift = await prisma.shift.create({
        data: {
          scheduleId: targetSchedule.id,
          locationId: location.id,
          date,
          startTime: entry.startTime,
          endTime: entry.endTime,
          specialty: entry.specialty,
          requiredCount: 1,
          valuePerShift: entry.value,
          source: 'EXTRA',
        },
      })

      const confirmation = await prisma.shiftConfirmation.create({
        data: {
          shiftId: shift.id,
          userId: ana.id,
          status: 'ACCEPTED',
          confirmedAt: addDays(date, -1),
        },
      })

      const amount = entry.value / 100
      await prisma.financialRecord.create({
        data: {
          userId: ana.id,
          confirmationId: confirmation.id,
          amount,
          status: entry.financialStatus,
          dueDate: addDays(date, 30),
          paidAt: entry.paid ? addDays(date, 15) : null,
        },
      })

      created += 1
      if (entry.paid) {
        totalPaid += amount
      } else if (entry.financialStatus === 'CONFIRMED' || entry.daysOffset < 0) {
        totalReceivable += amount
      }
    }

    // 4. Notificações relevantes
    await prisma.notification.createMany({
      data: [
        {
          userId: ana.id,
          type: 'PAYMENT_RECEIVED',
          title: 'Pagamento recebido',
          body: 'Plantão do dia ' + addDays(today, -19).toLocaleDateString('pt-BR') + ' foi pago — R$ 1.500,00',
          data: {},
          sentAt: addDays(today, -4),
        },
        {
          userId: ana.id,
          type: 'SHIFT_CONFIRMED',
          title: 'Plantão confirmado',
          body: 'Sua cobertura na Emergência Cardiológica em ' + addDays(today, 1).toLocaleDateString('pt-BR') + ' está confirmada',
          data: {},
          sentAt: addDays(today, -1),
        },
        {
          userId: ana.id,
          type: 'SHIFT_AVAILABLE',
          title: 'Novo plantão disponível',
          body: 'Há 13 vagas abertas na UTI Adulto para os próximos dias',
          data: {},
          sentAt: new Date(),
        },
      ],
    })

    console.log(`✅ Enriquecimento concluido: ${created} plantoes criados`)
    console.log(`   Total pago (historico):   R$ ${totalPaid.toFixed(2)}`)
    console.log(`   Total a receber:          R$ ${totalReceivable.toFixed(2)}`)
  }

  // Estatisticas finais
  const stats = await prisma.shiftConfirmation.findMany({
    where: { userId: ana.id },
    include: { financialRecord: true, shift: { include: { location: true } } },
  })

  const paid = stats.reduce((acc, c) => acc + (c.financialRecord?.status === 'PAID' ? Number(c.financialRecord.amount) : 0), 0)
  const receivable = stats.reduce((acc, c) => acc + (c.financialRecord && c.financialRecord.status !== 'PAID' ? Number(c.financialRecord.amount) : 0), 0)

  console.log('')
  console.log('📊 Estado atual de medico@demo.com (Dra. Ana Costa):')
  console.log(`   Confirmacoes totais: ${stats.length}`)
  console.log(`   Recebido (PAID):     R$ ${paid.toFixed(2)}`)
  console.log(`   A receber:           R$ ${receivable.toFixed(2)}`)
  console.log(`   Locais variados:     ${locations.length}`)
  console.log('')
  console.log('🗑️  Para remover: DELETE FROM organizations WHERE slug = \'' + ORG_SLUG + '\';')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
