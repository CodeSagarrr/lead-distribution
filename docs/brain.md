# brain.md: Project Map (read this first)

Use this instead of scanning the whole project. Open only the files your task needs.
Update this file whenever a file is added, moved or removed.

## Project
Prowider: customer enquiries are automatically assigned to exactly 3 service providers.
Stack: Next.js (App Router), TypeScript, PostgreSQL, Prisma 7.

## Main files (exist now)
| Path | Purpose |
|---|---|
| `prisma/schema.prisma` | Database models. Source of truth |
| `prisma/migrations/` | SQL migrations. Never edit an applied one |
| `prisma7.config.ts` | Prisma config and database URL |
| `src/lib/prisma.ts` | The only Prisma client. Always import this |
| `src/lib/api-response.ts`, `validation.ts`, `quota.ts`, `auth.ts` | Shared API, input, quota, and test-tools helpers |
| `src/services/lead.service.ts` | Lead creation, allocation, and allocation retry |
| `src/services/payment.service.ts` | Pending payments and verified payment events |
| `src/services/notification.service.ts` | Simulated delivery and notification retry |
| `scripts/phase1-api-tests.ts` | Phase 1 API integration and concurrency tests |
| `src/app/layout.tsx`, `page.tsx` | Root layout and home page |
| `.env` | Secrets. Never commit or print |
| `backend.md` | Backend plan and rules |

Generated Prisma client: should be `src/generated/prisma`. It was in `src/app/generated/prisma`.
Check `output` in the schema once, then correct this line. Never edit generated files.

## Target structure (create only when needed)
```
prisma/seed.ts                     3 services, 8 providers, rules
src/app/request-service/page.tsx   enquiry form
src/app/dashboard/page.tsx         provider dashboard
src/app/test-tools/page.tsx        protected testing panel
src/app/api/leads/route.ts         create lead
src/app/api/dashboard/route.ts     dashboard data
src/app/api/subscribe/route.ts
src/app/api/webhook/payment-success/route.ts
src/app/api/test-tools/...         generate, retry, simulate
src/services/lead.service.ts       create and allocate leads
src/services/payment.service.ts    payments and webhook logic
src/services/notification.service.ts  send and retry
src/lib/validation.ts              input checks
src/lib/api-response.ts            common success/error replies
src/lib/quota.ts                   current month, remaining quota
src/lib/auth.ts                    test-tools secret check
```

## Business rules
| Service | Always gets it | Rotate from |
|---|---|---|
| 1 | P1 | 2 of P2, P3, P4 |
| 2 | P5 | 2 of P6, P7, P8 |
| 3 | P1, P4 | 1 of P2, P3, P5, P6, P7, P8 |

- Exactly 3 providers, or none (lead stays PENDING_ALLOCATION with a reason).
- Quota: 10 per provider per month. Inactive providers get nothing.
- Same mobile + same service is allowed only once.

## Current status
- [x] Next.js and Prisma set up, first (User) migration applied
- [ ] Apply new Prowider schema + quota check constraint
- [x] Seed (`prisma/seed.ts` added; user reports seed done)
- [x] Backend Phase 1 (API tests and 20-request concurrency test passed against the configured dev database)
- [ ] Backend Phase 2
- [ ] Frontend
- [ ] Deploy



