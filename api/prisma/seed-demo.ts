/**
 * Seed ADITIVO E IDEMPOTENTE para gerar dados de demonstração
 * destinados aos screenshots da App Store.
 *
 * - Não usa deleteMany (não destrói dados existentes).
 * - Usa upsert por slug/email, então rodar várias vezes é seguro.
 * - Identificadores propositalmente claros ("demo") para facilitar
 *   remoção futura via SQL se necessário:
 *     DELETE FROM organizations WHERE slug = 'hospital-demo-screenshots';
 */
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const ORG_SLUG = 'hospital-demo-screenshots'
const ORG_CNPJ = '00.000.000/0001-00'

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
  console.log('🌱 Seed DEMO aditivo (sem deletar dados existentes)...')

  const passwordHash = await bcrypt.hash('Senha@123', 12)
  const today = startOfToday()

  // 1. Organização demo (upsert por slug)
  const org = await prisma.organization.upsert({
    where: { slug: ORG_SLUG },
    update: {},
    create: {
      name: 'Hospital São Lucas',
      slug: ORG_SLUG,
      cnpj: ORG_CNPJ,
      phone: '(11) 3000-4000',
      subscription: {
        create: {
          plan: 'PREMIUM',
          billingCycle: 'ANNUAL',
          status: 'ACTIVE',
          currentPeriodEnd: addDays(today, 365),
        },
      },
    },
  })

  // 2. Locais (upsert manual - location não tem unique composto)
  let loc1 = await prisma.location.findFirst({
    where: { organizationId: org.id, name: 'UTI Adulto' },
  })
  if (!loc1) {
    loc1 = await prisma.location.create({
      data: {
        organizationId: org.id,
        name: 'UTI Adulto',
        address: 'Av. Paulista, 1000',
        city: 'São Paulo',
        state: 'SP',
      },
    })
  }

  let loc2 = await prisma.location.findFirst({
    where: { organizationId: org.id, name: 'Pronto-Socorro' },
  })
  if (!loc2) {
    loc2 = await prisma.location.create({
      data: {
        organizationId: org.id,
        name: 'Pronto-Socorro',
        address: 'Av. Paulista, 1000',
        city: 'São Paulo',
        state: 'SP',
      },
    })
  }

  // 3. Gestor (upsert por email)
  const manager = await prisma.user.upsert({
    where: { email: 'gestor@demo.com' },
    update: {
      passwordHash,
      emailVerified: true,
      organizationId: org.id,
      role: 'ADMIN',
    },
    create: {
      organizationId: org.id,
      name: 'Dr. João Silva',
      email: 'gestor@demo.com',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
    },
  })

  // 4. Profissionais
  const professionalsData = [
    {
      email: 'medico@demo.com',
      name: 'Dra. Ana Costa',
      crm: 'CRM/SP 123456',
      specialty: 'Medicina de Emergência',
    },
    {
      email: 'ana.costa@demo.confirmaplantao.com.br',
      name: 'Dra. Ana Costa',
      crm: 'CRM/SP 123456',
      specialty: 'Medicina de Emergência',
    },
    {
      email: 'carlos.mendes@demo.confirmaplantao.com.br',
      name: 'Dr. Carlos Mendes',
      crm: 'CRM/SP 654321',
      specialty: 'Medicina Intensiva',
    },
    {
      email: 'maria.santos@demo.confirmaplantao.com.br',
      name: 'Enf. Maria Santos',
      crm: null,
      specialty: 'Enfermagem UTI',
    },
    {
      email: 'pedro.oliveira@demo.confirmaplantao.com.br',
      name: 'Dr. Pedro Oliveira',
      crm: 'CRM/SP 789012',
      specialty: 'Medicina de Emergência',
    },
  ]

  const professionals = await Promise.all(
    professionalsData.map((p) =>
      prisma.user.upsert({
        where: { email: p.email },
        update: {
          passwordHash,
          emailVerified: true,
          organizationId: org.id,
          role: 'PROFESSIONAL',
          crm: p.crm,
          specialty: p.specialty,
          name: p.name,
        },
        create: {
          organizationId: org.id,
          name: p.name,
          email: p.email,
          passwordHash,
          role: 'PROFESSIONAL',
          crm: p.crm,
          specialty: p.specialty,
          emailVerified: true,
        },
      }),
    ),
  )

  // 5. Escala da semana atual (upsert manual)
  const scheduleTitle = `Escala UTI — ${today.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`
  let schedule = await prisma.schedule.findFirst({
    where: { organizationId: org.id, locationId: loc1.id, title: scheduleTitle },
  })
  if (!schedule) {
    schedule = await prisma.schedule.create({
      data: {
        organizationId: org.id,
        locationId: loc1.id,
        title: scheduleTitle,
        description: 'Escala mensal da UTI Adulto',
        startDate: today,
        endDate: addDays(today, 30),
        status: 'PUBLISHED',
        publishedAt: today,
      },
    })
  }

  // 6. Plantões da semana - só criar se não existir ainda
  const existingShifts = await prisma.shift.count({
    where: { scheduleId: schedule.id },
  })

  const shifts: { id: string }[] = []
  if (existingShifts === 0) {
    for (let i = 0; i < 7; i++) {
      const date = addDays(today, i)
      const diurno = await prisma.shift.create({
        data: {
          scheduleId: schedule.id,
          locationId: loc1.id,
          date,
          startTime: '07:00',
          endTime: '19:00',
          specialty: 'Medicina Intensiva',
          requiredCount: 2,
          valuePerShift: 120000,
          source: 'BASE',
        },
      })
      shifts.push(diurno)

      const noturno = await prisma.shift.create({
        data: {
          scheduleId: schedule.id,
          locationId: loc1.id,
          date,
          startTime: '19:00',
          endTime: '07:00',
          specialty: 'Medicina Intensiva',
          requiredCount: 2,
          valuePerShift: 150000,
          source: 'BASE',
        },
      })
      shifts.push(noturno)
    }

    // 7. Algumas confirmações (apenas no primeiro run)
    await prisma.shiftConfirmation.create({
      data: {
        shiftId: shifts[0]!.id,
        userId: professionals[0]!.id,
        status: 'ACCEPTED',
        confirmedAt: new Date(),
      },
    })
    await prisma.shiftConfirmation.create({
      data: {
        shiftId: shifts[0]!.id,
        userId: professionals[1]!.id,
        status: 'ACCEPTED',
        confirmedAt: new Date(),
      },
    })
    await prisma.shiftConfirmation.create({
      data: {
        shiftId: shifts[1]!.id,
        userId: professionals[2]!.id,
        status: 'ACCEPTED',
        confirmedAt: new Date(),
      },
    })
  }

  console.log('')
  console.log('✅ Seed demo concluído (sem destruir dados existentes)')
  console.log('')
  console.log('📋 Credenciais para screenshots:')
  console.log(`  Gestor (ADMIN):  gestor@demo.com                                / Senha@123`)
  console.log(`  Profissional:    medico@demo.com                                / Senha@123`)
  console.log(`  Profissional:    ana.costa@demo.confirmaplantao.com.br          / Senha@123`)
  console.log(`  Profissional: carlos.mendes@demo.confirmaplantao.com.br        / Senha@123`)
  console.log(`  Profissional: maria.santos@demo.confirmaplantao.com.br         / Senha@123`)
  console.log(`  Profissional: pedro.oliveira@demo.confirmaplantao.com.br       / Senha@123`)
  console.log('')
  console.log(`  Organização:  ${org.name} (slug=${org.slug})`)
  console.log(`  Locais:       ${loc1.name}, ${loc2.name}`)
  console.log(`  Profissionais: ${professionals.length + 1}`)
  console.log(`  Escala:       ${schedule.title}`)
  console.log(`  Plantões:     ${existingShifts === 0 ? shifts.length + ' criados' : existingShifts + ' já existiam'}`)
  console.log('')
  console.log('🗑️  Para remover depois: DELETE FROM organizations WHERE slug = \'' + ORG_SLUG + '\';')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
