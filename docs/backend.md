# backend.md: Backend Plan

Read `brain.md` first.

## Goal now
Build a **simple working backend** (Phase 1). Harden it (Phase 2) only after all
Phase 1 tests pass and I say "start Phase 2".

## Coding rules
- Beginner-friendly code: small functions, clear names, no clever tricks.
- No extra libraries, layers or features unless needed.
- **Before writing code**, tell me: file name, folder path, why it is needed, what it does.
- Add short comments explaining **why** and **what**, not every line.
- Route files only read the request, call a service and return a response.
- Business logic goes in `src/services/`. Shared helpers go in `src/utils/`.
- If logic is used twice, move it into one common function and reuse it.
- Build one step at a time, then tell me how to test it and wait.
- Update `brain.md` after adding or moving files.
- Use central error handling or global error handling.

## Phase 1: working version
1. **Seed** (`prisma/seed.ts`): safe to run again without duplicates.
2. **Create lead** (`POST /api/leads`): validate, save, allocate.
3. **Allocation** (in one transaction):
   - Lock this service's provider rows (`SELECT ... FOR UPDATE`, ordered by id).
   - Then read quota and rotation position.
   - Pick mandatory providers, then rotate through the rest, skipping unavailable ones.
   - Save assignments, quota, rotation, notification rows and lead status together.
   - If 3 cannot be picked, assign none and save the reason.
4. **Dashboard** (`GET /api/dashboard`): quotas and leads with search, service filter, pagination.
   Each provider: name, services, monthly quota, total leads, remaining quota, lead list.
   Each lead: customer name, mobile, city, service, description, date.
   The dashboard page polls this API for live updates.
5. **Subscribe** (`POST /api/subscribe`): create a PENDING payment.
6. **Webhook** (`POST /api/webhook/payment-success`): verify signature, save the unique
   event, then in one transaction handle success (activate, reset quota) or failure.
   Only a PENDING payment can change.
7. **Notifications:** simulate email after saving the lead; record SENT or FAILED.
8. **Test tools APIs** (protected by `TEST_TOOLS_SECRET`): generate 1/10/20 leads,
   simulate success, failed, duplicate and invalid-signature webhooks, view quotas
   and pending leads, retry failed allocations and notifications.

Transaction and unique constraints are required from Phase 1. They are not optional extras.

### Phase 1 tests (fresh seeded data)
- [ ] Each service assigns the correct 3 providers
- [ ] Rotation is fair across several leads
- [ ] Same mobile + service returns 409; a different service works
- [ ] 11th Service 1 lead is pending (P1 is full)
- [ ] Invalid input returns 400
- [ ] Data and rotation survive a restart
- [ ] Subscribe creates a pending payment; success webhook activates and resets quota
- [ ] Failed payment changes no quota; invalid signature and duplicate are rejected
- [ ] A failed notification keeps the lead and can be retried
- [ ] Test tools work with the secret and are rejected without it

## Phase 2: edge cases and security (in this order)
1. **Concurrency:** send 10 and 20 leads at once. No duplicates, over-quota,
   partial assignments, deadlocks or transaction timeouts.
2. **Month change:** old `quotaPeriod` counts as 0 used.
3. **Webhook hardening:** same event or same payment hit simultaneously applies once.
4. **Retry hardening:** simultaneous retries never duplicate assignments or exceed quota.
5. **Security:** validate input lengths, never expose secrets or raw database errors.

### Phase 2 tests
- [ ] 20 simultaneous leads stay consistent
- [ ] Simultaneous duplicate webhooks reset quota only once
- [ ] Simultaneous retries stay consistent

## Env variables
`DATABASE_URL`, `WEBHOOK_SECRET`, `TEST_TOOLS_SECRET`