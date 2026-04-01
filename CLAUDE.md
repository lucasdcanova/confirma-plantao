# CONFIRMA PLANTAO

> SaaS B2B de gestao de escalas e plantoes medicos hospitalares.
> Stack: Next.js 14 . NestJS . PostgreSQL . Redis . React Native (Expo)

---

## Produto

Substitui gestao manual de escalas (planilhas + WhatsApp) por plataforma automatizada que conecta gestores hospitalares a profissionais de saude.

**Perfis:** Gestor (web dashboard + mobile), Profissional (app mobile), Admin SaaS (painel interno).

**Core:** Confirmacao de plantao com 1 clique, notificacoes real-time (push + in-app + email), relatorios exportaveis (PDF/Excel).

---

## Arquitetura

Backend (NestJS) e frontend (Next.js) servidos na **mesma URL e porta** via `server.js` na raiz.

```
https://plantaosync.onrender.com
  /api/v1/*  -> NestJS (backend)
  /*         -> Next.js (frontend)
```

- `server.js` cria instancia Express compartilhada
- NestJS registra rotas em `/api/v1/*`
- Next.js atua como fallback para demais rotas
- Ambos rodam no mesmo processo Node.js

**Infra:** Render (Web Service, Node, Oregon) | Supabase (PostgreSQL) | Upstash (Redis) | Firebase (FCM) | Cloudflare R2 (storage) | Resend (email) | Stripe + Pagar.me (pagamentos)

---

## Deploy (Render)

- **Service ID:** `srv-d6blqdmr433s73d8lfng`
- **Build:** `npm install -g pnpm && pnpm install --frozen-lockfile && pnpm --filter=api run db:generate && pnpm run build --filter=web... && pnpm --filter=api run build`
- **Start:** `node server.js`

```bash
render logs --service srv-d6blqdmr433s73d8lfng --tail   # logs tempo real
render logs --service srv-d6blqdmr433s73d8lfng           # logs recentes
render deploys list --service srv-d6blqdmr433s73d8lfng   # listar deploys
render deploys create --service srv-d6blqdmr433s73d8lfng # deploy manual
```

Todas as URLs de env (APP_URL, API_URL, NEXT_PUBLIC_API_URL, etc.) apontam para `https://plantaosync.onrender.com`.

---

## Comandos

```bash
pnpm install                    # dependencias
pnpm dev                        # todos os apps (Turborepo)
pnpm --filter=api dev           # backend :3001
pnpm --filter=web dev           # frontend :3002
pnpm --filter=mobile start      # Expo app
pnpm --filter=api db:migrate    # migrations
pnpm --filter=api db:seed       # seed dados teste
pnpm --filter=api db:studio     # Prisma Studio :5555
pnpm test                       # todos os testes
pnpm build                      # build producao
```

---

## Regras de Design (NUNCA VIOLAR)

1. **Sem bordas visiveis em cards** -- usar sombra (`shadow-card`) como separador
2. **Raio de borda minimo 12px** para cards, 8px para inputs
3. **Transicoes minimas de 200ms** com easing spring
4. **Feedback de 100ms** em toda interacao
5. **Skeleton loaders obrigatorios** em qualquer dado assincrono
6. **Minimo 44px de area de toque** em elementos interativos mobile
7. **Cores semanticas** -- verde=confirmado, amarelo=pendente, vermelho=cancelado, cinza=disponivel
8. **Hierarquia clara** -- maximo 3 niveis de enfase em qualquer tela
9. **Dark mode nativo** -- todos os componentes devem suportar desde o inicio

**Identidade:** "Medical Clarity" -- Brand color `#6366f1` (indigo). Fontes: Geist (display), DM Sans (body). Ver `tailwind.config.ts` e CSS custom properties no codigo para valores exatos.

---

## Convencoes de Codigo

**Commits:** Conventional Commits (`feat(schedules): add bulk shift creation`)

**Nomenclatura:**
- Arquivos: kebab-case (`shift-confirmation.service.ts`)
- Classes/Interfaces: PascalCase | Funcoes/variaveis: camelCase
- Constantes: SCREAMING_SNAKE_CASE | Rotas API: kebab-case | Banco: snake_case

**Endpoints REST:**
```
GET/POST   /api/v1/{resource}
GET/PATCH/DELETE /api/v1/{resource}/:id
POST       /api/v1/{resource}/:id/{action}
```

**Erros padronizados:** `{ statusCode, error, message, code, details }`

**Modulos NestJS:** Cada modulo segue: `module.ts`, `controller.ts`, `service.ts`, `repository.ts`, `dto/`, `events/`

---

## Pontos Criticos

1. **Multi-tenant desde o inicio** -- nunca query sem filtrar por `organizationId`
2. **Notificacoes sao o core** -- retry, delivery tracking, dead-letter queue
3. **Limites de plano** -- verificar ANTES de criar entidades limitadas (BASIC: 15 profissionais/1 local, PREMIUM: 30/2, ENTERPRISE: 100/8)
4. **Auditoria** -- registrar tudo: quem, o que, quando, de onde
5. **Offline no mobile** -- confirmacoes enfileiradas e sincronizadas
6. **Deploy unificado** -- backend e frontend no mesmo servico Render via `server.js`

---

## Git Multi-Agente (OBRIGATORIO)

Multiplos agentes de IA trabalham em paralelo. **Todo agente que alterar qualquer arquivo DEVE imediatamente:**

1. `git add` nos arquivos modificados (nunca `git add -A` as cegas)
2. `git commit` com identificacao do agente
3. `git push origin main`

**Formato de commit:**
```
<tipo>(<escopo>): <descricao>

Co-Authored-By: <Nome do Agente> <email>
```

| Agente | Trailer |
|--------|---------|
| Claude | `Co-Authored-By: Claude Sonnet <claude@anthropic.com>` |
| Gemini | `Co-Authored-By: Gemini <gemini@google.com>` |
| Codex/ChatGPT | `Co-Authored-By: OpenAI Codex <codex@openai.com>` |
| Cursor | `Co-Authored-By: Cursor AI <cursor@cursor.sh>` |
| Copilot | `Co-Authored-By: GitHub Copilot <copilot@github.com>` |

**Antes de comecar:** `git pull origin main`
**Se push falhar:** `git pull --rebase origin main` e resolver conflitos
**Nunca:** `--force` sem autorizacao, acumular alteracoes sem commit, omitir Co-Authored-By
