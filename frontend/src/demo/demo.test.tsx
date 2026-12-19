import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { authApi, friendsApi, groupInvitesApi, groupsApi, ideasApi, invitesApi, poolsApi, recipientsApi } from '@/api/endpoints'
import { DEMO_FRIEND_PATH, DEMO_INVITE_PATH, MY_SURPRISE_ID } from '@/lib/demo'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'
import { handlers } from './handlers'

// Gerçek istemci ve gerçek sayfalar demo API'siyle konuşur.
describe('demo API', () => {
  beforeEach(() => server.use(...handlers))

  it('shows the sample groups and never lists the visitor’s own surprise', async () => {
    renderApp('/', { token: 'demo' })
    expect((await screen.findAllByText("Ahmet'in 30. Yaş Sürprizi")).length).toBeGreaterThan(0)
    expect(screen.queryByText("Can'ın Doğum Günü")).not.toBeInTheDocument()
  })

  it('answers the visitor’s own surprise with the surprise screen', async () => {
    renderApp(`/groups/${MY_SURPRISE_ID}`, { token: 'demo' })
    expect(await screen.findByRole('link', { name: 'Gruplarıma dön' })).toBeInTheDocument()
  })

  it('keeps votes, AI ideas and winners in memory', async () => {
    const target = (await ideasApi.list('ahmet-30')).find((i) => i.my_vote === 0 && i.created_by !== 'can')!
    await ideasApi.vote(target.id, -1)
    await ideasApi.vote(target.id, 1)
    expect((await ideasApi.list('ahmet-30')).find((i) => i.id === target.id)).toMatchObject({ my_vote: 1, score: target.score + 1 })

    const created = await ideasApi.generateAI('ahmet-30')
    expect(created[0].title).toBe('Şarj edilebilir kamp feneri')

    await groupsApi.selectWinners('ahmet-30', [target.id])
    expect((await groupsApi.detail('ahmet-30')).group.status).toBe('COMPLETED')
    await groupsApi.reopen('ahmet-30')
    expect((await ideasApi.list('ahmet-30')).some((i) => i.status === 'SELECTED')).toBe(false)
  })

  it('locks the visitor’s own pool and splits the others by contributors', async () => {
    const { pools = [] } = await groupsApi.detail('ofis-yilbasi')
    const mine = pools.find((p) => p.is_mine)!
    expect(Object.keys(mine).sort()).toEqual(['id', 'is_mine', 'locked', 'manager', 'recipient'])
    await expect(poolsApi.detail('ofis-yilbasi', { id: mine.id, locked: false })).rejects.toMatchObject({ status: 403 })

    const zeynep = { id: 'havuz-zeynep', locked: false } as const
    expect(await poolsApi.setContribution('ofis-yilbasi', zeynep, false)).toMatchObject({ contributor_count: 2, per_person_budget: '750.00' })
    await expect(recipientsApi.remove('ofis-yilbasi', 'zeynep', false)).rejects.toMatchObject({ status: 409 })
  })

  it('creates groups, accepts invites and friends', async () => {
    const g = await groupsApi.create({ title: 'Yeni', target_person_name: 'Ece', total_budget: '500', member_ids: ['zeynep'] })
    expect(await groupInvitesApi.forGroup(g.id)).toHaveLength(1)
    const [invite] = await groupInvitesApi.mine()
    await groupInvitesApi.accept(invite.id)
    expect((await groupsApi.detail(invite.group_id)).my_role).toBe('member')
    await friendsApi.accept((await friendsApi.list()).incoming[0].friendship_id)
    expect((await friendsApi.list()).incoming).toHaveLength(0)
  })

  it('joins through an invite link and revokes the group’s own link', async () => {
    const token = DEMO_INVITE_PATH.split('/').at(-1)!
    expect(await invitesApi.preview(token)).toMatchObject({ already_member: false, inviter_name: 'Zeynep Kaya' })
    const { group_id } = await invitesApi.accept(token)
    expect((await groupsApi.detail(group_id)).my_role).toBe('member')
    await expect(invitesApi.preview(`demo-${MY_SURPRISE_ID}`)).rejects.toMatchObject({ status: 403 })

    const link = await invitesApi.create('ahmet-30', 7)
    expect(await invitesApi.status('ahmet-30')).toMatchObject({ active: true, expires_at: link.expires_at })
    await invitesApi.revoke('ahmet-30')
    await expect(invitesApi.preview(link.token)).rejects.toMatchObject({ status: 404 })
  })

  it('adds a friend by link and retires a reset link', async () => {
    const code = DEMO_FRIEND_PATH.split('/').at(-1)!
    expect(await friendsApi.previewLink(code)).toMatchObject({ is_self: false, already_friend: false })
    await friendsApi.acceptLink(code)
    expect(await friendsApi.previewLink(code)).toMatchObject({ already_friend: true })
    const old = (await friendsApi.link()).code
    expect((await friendsApi.resetLink()).code).not.toBe(old)
    await expect(friendsApi.previewLink(old)).rejects.toMatchObject({ status: 404 })
  })

  it('reads a product name from a link and rejects a broken one', async () => {
    const preview = await ideasApi.previewLink('ahmet-30', 'https://www.ornek.com/marka/celik-termos-1-l-p-123456?x=1')
    expect(preview).toMatchObject({ title: 'Celik termos 1 l', price: '', partial: true })
    await expect(ideasApi.previewLink('ahmet-30', 'link değil')).rejects.toMatchObject({ status: 400 })
  })

  it('serves covers and turns their policy and removal into state', async () => {
    const cover = await groupsApi.cover('selin-mezuniyet', 'v1')
    expect(cover.type).toBe('image/svg+xml')
    await groupsApi.setCoverPolicy('selin-mezuniyet', true)
    await groupsApi.removeCover('selin-mezuniyet')
    expect((await groupsApi.detail('selin-mezuniyet')).group).toMatchObject({ cover_admin_only: true })
    await expect(groupsApi.cover('selin-mezuniyet', 'v1')).rejects.toMatchObject({ status: 404 })
  })

  it('edits the profile and starts over after the account is deleted', async () => {
    await authApi.updateProfile('Ada Kır', 'ada@demo.example')
    expect((await groupsApi.detail('ahmet-30')).members?.[0].user?.name).toBe('Ada Kır')
    await expect(authApi.updateProfile('Ada Kır', 'elif@demo.example')).rejects.toMatchObject({ status: 409 })
    await expect(authApi.changePassword('ayni-sifre', 'ayni-sifre')).rejects.toMatchObject({ status: 400 })
    await authApi.changePassword('eski-sifre', 'yeni-sifre')

    await authApi.deleteMe()
    expect((await authApi.me()).name).toBe('Can Yılmaz')
    expect((await groupsApi.detail('selin-mezuniyet')).group.cover_version).toBe('v1')
  })

  it('navigates from the group list into a group', async () => {
    const { router } = renderApp('/', { token: 'demo' })
    await userEvent.setup().click((await screen.findAllByRole('link', { name: /Selin'in Mezuniyeti/ }))[0])
    expect(await screen.findByRole('heading', { level: 1, name: "Selin'in Mezuniyeti" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/groups/selin-mezuniyet')
  })
})
