import { delay, http, HttpResponse, type HttpResponseResolver } from 'msw'

import type { CreateGroupInput, CreateIdeaInput, Friend, GroupDetail, GroupListItem, LinkPreview, OpenPool, PoolDetail, PoolView, User } from '@/api/types'
import i18n from '@/i18n'
import { friends, groups, images, me, member, newBox, newIdea, notifications, resetDemo, suggestions, users, type Box, type DemoGroup, type DemoPool } from './data'

// Go API'nin tarayıcıda çalışan taklidi: aynı yanıt zarfı, aynı Anti-Spoiler cevabı.
// Girilen hiçbir değer (şifre, dosya) tarayıcıdan çıkmaz. Yalnızca canlı akış (SSE) yoktur.

const ok = (data: unknown = {}) => HttpResponse.json({ success: true, data } as object)
const fail = (status: number, error: string) => HttpResponse.json({ success: false, error }, { status })
export const disabled = () => fail(403, i18n.t('demo.disabled'))
const notFound = () => fail(404, i18n.t('common.unknownError'))
const spoiler = () => fail(403, 'Erişim engellendi: Bu hediye grubu senin için oluşturulmuş bir sürprizdir.')

const api = (path: string) => `/api/v1${path}`
const body = async <T>(request: Request) => (await request.json()) as T
const summary = (id: string) => {
  const u = users.find((x) => x.id === id)
  return { id, name: u?.name ?? id, avatar_version: u?.avatar_version }
}
const byEmail = (email: string) => users.find((u) => u.email === email.trim().toLowerCase())
const split = (total: string, people: number) => (Number(total) / people).toFixed(2)
const isMember = (g: DemoGroup) => g.members.some((m) => m.user_id === me.id)
const myRole = (g: DemoGroup) => g.members.find((m) => m.user_id === me.id)?.role ?? 'member'
const pending = (b: Box) => b.ideas.filter((i) => i.status === 'ACTIVE' && i.created_by !== me.id && i.my_vote === 0).length
const live = (b: Box) => b.ideas.filter((i) => i.status !== 'REJECTED')

function removeWhere<T>(list: T[], match: (item: T) => boolean) {
  const i = list.findIndex(match)
  return i < 0 ? undefined : list.splice(i, 1)[0]
}

const groupJson = ({ group, box }: DemoGroup) => ({
  ...group,
  status: box.status,
  completed_at: box.completed_at,
  event_date: box.event_date,
  total_budget: box.total_budget,
})

function openPool(g: DemoGroup, p: DemoPool): OpenPool {
  const givers = g.members.filter((m) => m.user_id !== p.recipientId && !p.optedOut.includes(m.user_id))
  return {
    id: p.id,
    recipient: summary(p.recipientId),
    is_mine: false,
    locked: false,
    manager: p.managerId ? summary(p.managerId) : null,
    can_manage: myRole(g) === 'admin' || p.managerId === me.id,
    status: p.status,
    completed_at: p.completed_at,
    event_date: p.event_date,
    total_budget: p.total_budget,
    per_person_budget: givers.length ? split(p.total_budget, givers.length) : null,
    no_contributors: givers.length === 0,
    contributor_count: givers.length,
    my_contribution: !p.optedOut.includes(me.id),
    idea_count: live(p).length,
    pending_votes: pending(p),
  }
}

// Kendi havuzum kilitli karttır; bütçe, tarih ve fikir sayısı taşımaz.
const poolView = (g: DemoGroup, p: DemoPool): PoolView =>
  p.recipientId === me.id
    ? { id: p.id, recipient: summary(me.id), is_mine: true, locked: true, ...(p.managerId && myRole(g) === 'admin' && { manager: summary(p.managerId) }) }
    : openPool(g, p)

function listItem(g: DemoGroup): GroupListItem {
  const mine = g.pools.filter((p) => p.recipientId !== me.id)
  const boxes: Box[] = g.group.mode === 'MULTI' ? mine : [g.box]
  const dated = mine.filter((p) => p.status === 'ACTIVE' && p.event_date)
  const next = dated.map((p) => p.event_date!).sort()[0]
  return {
    ...groupJson(g),
    member_count: g.members.length,
    idea_count: boxes.reduce((n, b) => n + live(b).length, 0),
    pending_votes: boxes.reduce((n, b) => n + pending(b), 0),
    ...(g.group.mode === 'MULTI' && {
      recipients: g.pools.map((p) => summary(p.recipientId)),
      next_event_date: next,
      next_event_recipients: next ? dated.filter((p) => p.event_date === next).map((p) => summary(p.recipientId)) : undefined,
    }),
  }
}

const detail = (g: DemoGroup): GroupDetail => ({
  group: groupJson(g),
  member_count: g.members.length,
  per_person_budget: split(g.box.total_budget, g.members.length),
  members: g.members,
  my_role: myRole(g),
  interests: g.box.interests,
  target_account: g.group.target_user_id ? summary(g.group.target_user_id) : undefined,
  pools: g.group.mode === 'MULTI' ? g.pools.map((p) => poolView(g, p)) : undefined,
})

const image = (id: string) => {
  const blob = images.get(id)
  return blob ? new HttpResponse(blob, { headers: { 'Content-Type': blob.type } }) : notFound()
}

// Görseli tarayıcı kırpıp küçültmüş olarak gönderir; burada yalnızca bellekte saklanır.
async function storeImage(id: string, request: Request) {
  const file = (await request.formData()).get('file')
  if (!(file instanceof Blob)) return undefined
  images.set(id, file)
  return crypto.randomUUID()
}

// Önizleme ağa çıkmaz: başlık adresin son parçasından çıkarılır, fiyatı kullanıcı yazar.
function previewLink(raw: string): LinkPreview | undefined {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return undefined
  }
  const slug = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) ?? '')
  const words = slug.replace(/-p-\d+.*$/, '').replace(/\.\w+$/, '').replace(/[-_+]+/g, ' ').trim()
  const title = words ? words[0].toLocaleUpperCase('tr') + words.slice(1) : url.hostname
  return { title, description: '', image_url: '', price: '', final_url: url.href, search_query: title, source: url.hostname, partial: true }
}

// Davet linki belirteci grup kimliğinden türetilir; yeni sekmede de örnek gruplar için geçerlidir.
const inviteToken = (g: DemoGroup) => `demo-${g.group.id}`
const inInvite =
  (run: (g: DemoGroup) => Response): HttpResponseResolver =>
  ({ params }) => {
    const g = groups.find((x) => inviteToken(x) === params.token && x.linkExpires !== null)
    if (!g) return notFound()
    return (g.group.target_user_id === me.id ? spoiler() : run(g)) as HttpResponse<object>
  }

function join(g: DemoGroup) {
  removeWhere(g.invites, (i) => i.user_id === me.id)
  if (!isMember(g)) g.members.push(member(g.group.id, me))
  return ok({ group_id: g.group.id })
}

// Arkadaşlık linkinin kodu kullanıcı kimliğidir; yenilenince sonuna sayı eklenir.
let linkNo = 0
const myCode = () => (linkNo ? `${me.id}-${linkNo}` : me.id)
const byCode = (code: unknown) => (code === myCode() ? me : users.find((u) => u.id === code && u.id !== me.id))

type Ctx = { g: DemoGroup; request: Request; params: Record<string, string> }
type Reply = Response | Promise<Response>

// Grup rotaları: hedef kişi sürpriz yanıtı, üye olmayan 403 alır.
const inGroup =
  (run: (c: Ctx) => Reply): HttpResponseResolver =>
  async ({ request, params }) => {
    const g = groups.find((x) => x.group.id === params.id)
    if (!g) return notFound()
    if (g.group.target_user_id === me.id) return spoiler()
    if (!isMember(g)) return fail(403, i18n.t('group.notFound'))
    return (await run({ g, request, params: params as Record<string, string> })) as HttpResponse<object>
  }

const inPool = (run: (c: Ctx & { p: DemoPool }) => Reply) =>
  inGroup((c) => {
    const p = c.g.pools.find((x) => x.id === c.params.poolId)
    if (!p) return notFound()
    return p.recipientId === me.id ? spoiler() : run({ ...c, p })
  })

// Fikir, bütçe, ilgi alanı, tarih ve kazanan uçları grupta ve havuzda aynıdır.
function boxRoutes(base: string, wrap: (run: (c: Ctx & { b: Box; poolId?: string }) => Reply) => HttpResponseResolver) {
  const overBudget = (b: Box, price: string) => Number(b.total_budget) > 0 && Number(price) > Number(b.total_budget)
  return [
    http.get(api(`${base}/ideas`), wrap(({ b }) => ok(b.ideas.map((i) => ({ ...i, is_over_budget: overBudget(b, i.estimated_price) }))))),
    http.post(
      api(`${base}/ideas`),
      wrap(async ({ g, b, poolId, request }) => {
        const input = await body<CreateIdeaInput>(request)
        const idea = newIdea(g.group.id, me, { ...input, search_query: input.search_query || input.title, pool_id: poolId })
        b.ideas.push(idea)
        return ok(idea)
      }),
    ),
    http.post(
      api(`${base}/ideas/generate-ai`),
      wrap(async ({ g, b, poolId }) => {
        await delay(1800)
        const matches = (tag?: string) => Number(!!tag && b.interests.includes(tag))
        const fresh = suggestions
          .filter((s) => !b.ideas.some((i) => i.title === s.title))
          .sort((x, y) => matches(y.tag) - matches(x.tag))
          .slice(0, 3)
          .map(({ title, description, estimated_price }) => newIdea(g.group.id, me, { title, description, estimated_price, source_type: 'AI', pool_id: poolId }))
        // 422: arayüz "öneri çıkmadı" notunu gösterir.
        if (fresh.length === 0) return fail(422, i18n.t('demo.disabled'))
        b.ideas.push(...fresh)
        return ok(fresh)
      }),
    ),
    http.post(
      api(`${base}/interests`),
      wrap(async ({ b, request }) => {
        const { interest } = await body<{ interest: string }>(request)
        if (b.interests.includes(interest)) return fail(409, i18n.t('manage.interestDuplicate'))
        b.interests.push(interest)
        return ok({ interests: b.interests })
      }),
    ),
    http.delete(
      api(`${base}/interests`),
      wrap(async ({ b, request }) => {
        const { interest } = await body<{ interest: string }>(request)
        removeWhere(b.interests, (i) => i === interest)
        return ok({ interests: b.interests })
      }),
    ),
    http.patch(
      api(`${base}/budget`),
      wrap(async ({ b, request }) => {
        b.total_budget = (await body<{ total_budget: string }>(request)).total_budget
        return ok()
      }),
    ),
    http.patch(
      api(`${base}/event-date`),
      wrap(async ({ b, request }) => {
        b.event_date = (await body<{ event_date: string | null }>(request)).event_date ?? undefined
        return ok()
      }),
    ),
    http.post(
      api(`${base}/winner`),
      wrap(async ({ b, request }) => {
        const { idea_ids } = await body<{ idea_ids: string[] }>(request)
        for (const i of b.ideas) if (idea_ids.includes(i.id)) i.status = 'SELECTED'
        b.status = 'COMPLETED'
        b.completed_at = new Date().toISOString()
        return ok()
      }),
    ),
    http.delete(
      api(`${base}/winner`),
      wrap(({ b }) => {
        for (const i of b.ideas) if (i.status === 'SELECTED') i.status = 'ACTIVE'
        b.status = 'ACTIVE'
        b.completed_at = undefined
        return ok()
      }),
    ),
  ]
}

const inIdea =
  (run: (b: Box, ideaId: string, request: Request) => Reply): HttpResponseResolver =>
  async ({ request, params }) => {
    const id = String(params.id)
    const b = groups
      .filter(isMember)
      .flatMap((g): Box[] => [g.box, ...g.pools.filter((p) => p.recipientId !== me.id)])
      .find((x) => x.ideas.some((i) => i.id === id))
    return (b ? await run(b, id, request) : notFound()) as HttpResponse<object>
  }

const setVote = (b: Box, id: string, vote: -1 | 0 | 1) => {
  const i = b.ideas.find((x) => x.id === id)!
  i.score += vote - i.my_vote
  i.my_vote = vote
  return ok()
}

const invite = (g: DemoGroup, u: User) =>
  g.invites.push({ user_id: u.id, name: u.name, inviter_name: me.name, created_at: new Date().toISOString() })
const canInvite = (g: DemoGroup, id: string) =>
  id !== g.group.target_user_id && !g.members.some((m) => m.user_id === id) && !g.invites.some((i) => i.user_id === id)

const ideaPath = api('/ideas/:id')

export const handlers = [
  // Her bilgiyle aynı demo hesabı açılır.
  http.post(api('/auth/login'), () => ok({ token: 'demo', user: me })),
  http.post(api('/auth/register'), async ({ request }) => {
    const { name, email } = await body<{ name: string; email: string }>(request)
    if (byEmail(email) && byEmail(email) !== me) return fail(409, i18n.t('auth.emailTaken'))
    Object.assign(me, { name, email: email.toLowerCase() })
    return ok(me)
  }),
  http.get(api('/me'), () => ok(me)),
  http.patch(api('/me'), async ({ request }) => {
    const { name, email } = await body<{ name: string; email: string }>(request)
    if (byEmail(email) && byEmail(email) !== me) return fail(409, i18n.t('profile.emailTaken'))
    Object.assign(me, { name, email: email.toLowerCase() })
    return ok({ user: me })
  }),
  http.put(api('/me/password'), async ({ request }) => {
    const input = await body<{ current_password: string; new_password: string }>(request)
    // Metin ProfilePage'in tanıdığı backend mesajıyla aynı olmalı.
    return input.current_password === input.new_password ? fail(400, 'yeni şifre mevcut şifreyle aynı olamaz') : ok({ message: '' })
  }),
  http.delete(api('/me'), () => {
    resetDemo()
    return ok({ message: '' })
  }),
  http.put(api('/me/avatar'), async ({ request }) => {
    const version = await storeImage(me.id, request)
    if (!version) return fail(400, i18n.t('common.unknownError'))
    me.avatar_version = version
    return ok({ avatar_version: version, width: 512, height: 512 })
  }),
  http.delete(api('/me/avatar'), () => {
    images.delete(me.id)
    me.avatar_version = undefined
    return ok({ message: '' })
  }),
  http.get(api('/users/:id/avatar'), ({ params }) => image(String(params.id))),

  http.get(api('/groups'), () => ok(groups.filter((g) => isMember(g) && g.group.target_user_id !== me.id).map(listItem))),
  http.post(api('/groups'), async ({ request }) => {
    const input = await body<CreateGroupInput>(request)
    const target = input.target_email ? byEmail(input.target_email) : users.find((u) => u.id === input.target_user_id)
    if (input.target_email && !target) return notFound()
    if (target?.id === me.id) return fail(400, 'Kendin için hediye grubu kuramazsın.')
    const id = crypto.randomUUID()
    const g: DemoGroup = {
      group: {
        id,
        title: input.title,
        description: input.description,
        mode: input.mode ?? 'SINGLE',
        target_person_name: input.target_person_name ?? '',
        target_user_id: target?.id,
        creator_id: me.id,
        created_at: new Date().toISOString(),
        creator: me,
      },
      box: newBox({
        total_budget: input.total_budget || '0',
        event_date: input.event_date || undefined,
        interests: (input.target_interests ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
      }),
      pools: [],
      members: [member(id, me, 'admin')],
      invites: [],
    }
    for (const u of users) if (input.member_ids?.includes(u.id) && canInvite(g, u.id)) invite(g, u)
    groups.unshift(g)
    return ok(groupJson(g))
  }),
  http.get(api('/groups/:id'), inGroup(({ g }) => ok(detail(g)))),
  http.delete(
    api('/groups/:id'),
    inGroup(({ g }) => {
      groups.splice(groups.indexOf(g), 1)
      return ok()
    }),
  ),
  http.patch(
    api('/groups/:id/description'),
    inGroup(async ({ g, request }) => {
      g.group.description = (await body<{ description: string }>(request)).description.trim()
      return ok(groupJson(g))
    }),
  ),
  http.patch(
    api('/groups/:id/target'),
    inGroup(async ({ g, request }) => {
      const u = byEmail((await body<{ email: string }>(request)).email)
      if (!u) return notFound()
      if (g.members.some((m) => m.user_id === u.id)) return fail(409, 'Bu kişi grubun üyesi; hedef olarak bağlanamaz.')
      g.group.target_user_id = u.id
      return ok(groupJson(g))
    }),
  ),
  http.post(
    api('/groups/:id/members'),
    inGroup(async ({ g, request }) => {
      const u = byEmail((await body<{ email: string }>(request)).email)
      if (!u) return notFound()
      if (!canInvite(g, u.id)) return fail(409, 'Bu kişi zaten üye, davetli ya da hediyenin sahibi.')
      invite(g, u)
      return ok({ user_id: u.id, name: u.name, status: 'INVITED' })
    }),
  ),
  http.get(api('/groups/:id/cover'), inGroup(({ g }) => image(g.group.id))),
  http.put(
    api('/groups/:id/cover'),
    inGroup(async ({ g, request }) => {
      const version = await storeImage(g.group.id, request)
      if (!version) return fail(400, i18n.t('common.unknownError'))
      g.group.cover_version = version
      return ok({ cover_version: version, width: 1600, height: 1200 })
    }),
  ),
  http.delete(
    api('/groups/:id/cover'),
    inGroup(({ g }) => {
      images.delete(g.group.id)
      g.group.cover_version = undefined
      return ok()
    }),
  ),
  http.patch(
    api('/groups/:id/cover-policy'),
    inGroup(async ({ g, request }) => {
      const { cover_admin_only } = await body<{ cover_admin_only: boolean }>(request)
      g.group.cover_admin_only = cover_admin_only
      return ok({ cover_admin_only })
    }),
  ),
  http.post(
    api('/groups/:id/ideas/preview-link'),
    inGroup(async ({ request }) => {
      const preview = previewLink((await body<{ url: string }>(request)).url)
      return preview ? ok(preview) : fail(400, i18n.t('addIdea.invalidLink'))
    }),
  ),
  http.get(api('/groups/:id/invite'), inGroup(({ g }) => ok({ active: !!g.linkExpires, expires_at: g.linkExpires ?? undefined }))),
  http.post(
    api('/groups/:id/invite'),
    inGroup(async ({ g, request }) => {
      const { expires_in_days } = await body<{ expires_in_days: number }>(request)
      g.linkExpires = new Date(Date.now() + expires_in_days * 86_400_000).toISOString()
      return ok({ token: inviteToken(g), expires_at: g.linkExpires })
    }),
  ),
  http.delete(
    api('/groups/:id/invite'),
    inGroup(({ g }) => {
      g.linkExpires = null
      return ok()
    }),
  ),
  http.get(
    api('/invites/:token'),
    inInvite((g) =>
      ok({
        group_id: isMember(g) ? g.group.id : undefined,
        group_title: g.group.title,
        inviter_name: summary(g.group.creator_id).name,
        member_count: g.members.length,
        already_member: isMember(g),
      }),
    ),
  ),
  http.post(api('/invites/:token/accept'), inInvite(join)),
  http.get(api('/groups/:id/member-invites'), inGroup(({ g }) => ok(g.invites))),
  http.post(
    api('/groups/:id/member-invites'),
    inGroup(async ({ g, request }) => {
      const ids = (await body<{ user_ids: string[] }>(request)).user_ids
      const invited = users.filter((u) => ids.includes(u.id) && canInvite(g, u.id))
      invited.forEach((u) => invite(g, u))
      return ok({ invited: invited.map((u) => u.id) })
    }),
  ),
  http.delete(
    api('/groups/:id/member-invites/:userId'),
    inGroup(({ g, params }) => (removeWhere(g.invites, (i) => i.user_id === params.userId) ? ok() : notFound())),
  ),

  http.post(
    api('/groups/:id/recipients'),
    inGroup(async ({ g, request }) => {
      const input = await body<{ user_id: string; manager_user_id?: string }>(request)
      if (g.pools.some((p) => p.recipientId === input.user_id)) return fail(409, 'Bu kişinin zaten bir havuzu var.')
      const p: DemoPool = { ...newBox(), id: crypto.randomUUID(), recipientId: input.user_id, managerId: input.manager_user_id ?? me.id, optedOut: [] }
      g.pools.push(p)
      return ok({ pool: poolView(g, p) })
    }),
  ),
  http.patch(
    api('/groups/:id/recipients/:userId/manager'),
    inGroup(async ({ g, params, request }) => {
      const p = g.pools.find((x) => x.recipientId === params.userId)
      if (!p) return notFound()
      p.managerId = (await body<{ manager_user_id: string | null }>(request)).manager_user_id
      return ok({ pool_id: p.id })
    }),
  ),
  http.delete(
    api('/groups/:id/recipients/:userId'),
    inGroup(({ g, params, request }) => {
      const p = g.pools.find((x) => x.recipientId === params.userId)
      if (!p) return notFound()
      const confirmed = new URL(request.url).searchParams.get('confirm') === 'true'
      if (!confirmed && (p.ideas.length > 0 || p.recipientId === me.id)) return fail(409, 'Onay gerekli.')
      g.pools.splice(g.pools.indexOf(p), 1)
      return ok({ message: '' })
    }),
  ),

  http.get(
    api('/groups/:id/pools/:poolId'),
    inPool(({ g, p }) => {
      const data: PoolDetail = {
        ...openPool(g, p),
        interests: p.interests,
        contributors: g.members
          .filter((m) => m.user_id !== p.recipientId)
          .map((m) => ({ user_id: m.user_id, name: summary(m.user_id).name, avatar_version: summary(m.user_id).avatar_version, contributing: !p.optedOut.includes(m.user_id) })),
      }
      return ok(data)
    }),
  ),
  http.put(
    api('/groups/:id/pools/:poolId/contribution'),
    inPool(async ({ g, p, request }) => {
      const { contributing } = await body<{ contributing: boolean }>(request)
      p.optedOut = p.optedOut.filter((id) => id !== me.id).concat(contributing ? [] : me.id)
      const { contributor_count, per_person_budget, no_contributors } = openPool(g, p)
      return ok({ contributing, contributor_count, per_person_budget, no_contributors })
    }),
  ),
  ...boxRoutes('/groups/:id', (run) => inGroup((c) => run({ ...c, b: c.g.box }))),
  ...boxRoutes('/groups/:id/pools/:poolId', (run) => inPool((c) => run({ ...c, b: c.p, poolId: c.p.id }))),

  http.post(`${ideaPath}/vote`, inIdea(async (b, id, request) => setVote(b, id, (await body<{ vote_type: 1 | -1 }>(request)).vote_type))),
  http.delete(`${ideaPath}/vote`, inIdea((b, id) => setVote(b, id, 0))),
  http.post(
    `${ideaPath}/reject`,
    inIdea((b, id) => {
      b.ideas.find((i) => i.id === id)!.status = 'REJECTED'
      return ok()
    }),
  ),
  http.delete(
    ideaPath,
    inIdea((b, id) => {
      removeWhere(b.ideas, (i) => i.id === id)
      return ok()
    }),
  ),

  http.get(api('/notifications'), () => ok({ items: notifications, unread_count: notifications.filter((n) => !n.read_at).length })),
  http.post(api('/notifications/read-all'), () => {
    for (const n of notifications) n.read_at ??= new Date().toISOString()
    return ok()
  }),
  http.post(api('/notifications/:id/read'), ({ params }) => {
    const n = notifications.find((x) => x.id === params.id)
    if (n) n.read_at ??= new Date().toISOString()
    return ok()
  }),

  http.get(api('/me/group-invites'), () =>
    ok(
      groups.flatMap((g) =>
        g.invites
          .filter((i) => i.user_id === me.id)
          .map((i) => ({
            id: g.group.id,
            group_id: g.group.id,
            group_title: g.group.title,
            group_mode: g.group.mode,
            inviter_name: i.inviter_name,
            member_count: g.members.length,
            created_at: i.created_at,
          })),
      ),
    ),
  ),
  http.post(api('/me/group-invites/:id/accept'), ({ params }) => {
    const g = groups.find((x) => x.group.id === params.id)
    return g?.invites.some((i) => i.user_id === me.id) ? join(g) : notFound()
  }),
  http.delete(api('/me/group-invites/:id'), ({ params }) => {
    const g = groups.find((x) => x.group.id === params.id)
    return g && removeWhere(g.invites, (i) => i.user_id === me.id) ? ok() : notFound()
  }),

  http.get(api('/friends'), () => {
    const withPhoto = (f: Friend) => ({ ...f, ...summary(f.id) })
    return ok({ friends: friends.friends.map(withPhoto), incoming: friends.incoming.map(withPhoto), outgoing: friends.outgoing.map(withPhoto) })
  }),
  http.post(api('/friends/requests'), async ({ request }) => {
    const u = byEmail((await body<{ email: string }>(request)).email)
    if (!u) return notFound()
    if (u.id === me.id || [...friends.friends, ...friends.incoming, ...friends.outgoing].some((f) => f.id === u.id)) return fail(409, '')
    friends.outgoing.push({ friendship_id: crypto.randomUUID(), id: u.id, name: u.name, since: new Date().toISOString() })
    return ok({ status: 'PENDING' })
  }),
  http.post(api('/friends/requests/:id/accept'), ({ params }) => {
    const f = removeWhere(friends.incoming, (x) => x.friendship_id === params.id)
    if (!f) return notFound()
    friends.friends.push({ ...f, accepted_at: new Date().toISOString() })
    return ok()
  }),
  http.delete(api('/friends/requests/:id'), ({ params }) => {
    const same = (f: Friend) => f.friendship_id === params.id
    return removeWhere(friends.incoming, same) ?? removeWhere(friends.outgoing, same) ? ok() : notFound()
  }),
  http.delete(api('/friends/users/:id'), ({ params }) => (removeWhere(friends.friends, (f) => f.id === params.id) ? ok() : notFound())),
  http.get(api('/friends/link'), () => ok({ code: myCode() })),
  http.post(api('/friends/link/reset'), () => {
    linkNo++
    return ok({ code: myCode() })
  }),
  http.get(api('/friend-links/:code'), ({ params }) => {
    const u = byCode(params.code)
    if (!u) return notFound()
    const { id, ...rest } = summary(u.id)
    return ok({ user_id: id, ...rest, is_self: u === me, already_friend: friends.friends.some((f) => f.id === id) })
  }),
  http.post(api('/friend-links/:code/accept'), ({ params }) => {
    const u = byCode(params.code)
    if (!u || u === me) return notFound()
    const now = new Date().toISOString()
    const same = (f: Friend) => f.id === u.id
    const waiting = removeWhere(friends.incoming, same) ?? removeWhere(friends.outgoing, same)
    if (!friends.friends.some(same)) {
      friends.friends.push({ friendship_id: waiting?.friendship_id ?? crypto.randomUUID(), id: u.id, name: u.name, since: now, accepted_at: now })
    }
    return ok()
  }),

  // Kalan istekler (canlı akış) ağa hiç çıkmaz; 403'te istemci akışı bırakıp aralıklı yenilemeye döner.
  http.all(api('/*'), disabled),
]
