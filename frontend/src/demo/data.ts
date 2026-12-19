import type { AppNotification, FriendList, Group, GroupMember, Idea, PendingGroupInvite, User } from '@/api/types'
import { MY_SURPRISE_ID } from '@/lib/demo'
import { isoDay } from '@/lib/eventDate'

// Demodaki her şey uydurmadır ve bellekte durur; sayfa yenilenince baştan kurulur.

// Bütçe, fikir, tarih ve kazanan taşıyan birim: SINGLE grubun kendisi ya da MULTI grubun bir havuzu.
export type Box = {
  status: Group['status']
  completed_at?: string
  event_date?: string
  total_budget: string
  interests: string[]
  ideas: Idea[]
}

export type DemoPool = Box & { id: string; recipientId: string; managerId: string | null; optedOut: string[] }

export type DemoGroup = {
  // Box alanları (bütçe, tarih, durum) burada değil box'tadır.
  group: Omit<Group, 'status' | 'completed_at' | 'event_date' | 'total_budget'>
  box: Box
  pools: DemoPool[]
  members: GroupMember[]
  invites: PendingGroupInvite[]
  // Davet linkinin bitişi. undefined: hiç dokunulmadı, null: iptal edildi.
  linkExpires?: string | null
}

const now = new Date()
export const day = (offset: number) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()

const user = (id: string, name: string): User => ({ id, name, email: `${id}@demo.example`, created_at: ago(2400) })

export const me = user('can', 'Can Yılmaz')
const zeynep = user('zeynep', 'Zeynep Kaya')
const elif = user('elif', 'Elif Demir')
const ahmet = user('ahmet', 'Ahmet Şahin')
const burak = user('burak', 'Burak Arslan')
const deniz = user('deniz', 'Deniz Aksoy')
const derya = user('derya', 'Derya Koç')
export const users = [me, zeynep, elif, ahmet, burak, derya, deniz]

export const newBox = (b: Partial<Box> = {}): Box => ({ status: 'ACTIVE', total_budget: '0', interests: [], ideas: [], ...b })

export const member = (groupId: string, u: User, role: GroupMember['role'] = 'member'): GroupMember => ({
  id: `${groupId}-${u.id}`,
  group_id: groupId,
  user_id: u.id,
  role,
  joined_at: new Date().toISOString(),
  user: u,
})

export const newIdea = (groupId: string, by: User, i: Pick<Idea, 'title' | 'estimated_price'> & Partial<Idea>): Idea => ({
  id: crypto.randomUUID(),
  group_id: groupId,
  source_type: 'MANUAL',
  status: 'ACTIVE',
  is_over_budget: false,
  search_query: i.title,
  created_by: by.id,
  created_at: new Date().toISOString(),
  creator: by,
  score: 0,
  my_vote: 0,
  ...i,
})

// Kapak ve profil görselleri: anahtar grup ya da kullanıcı kimliği. Örnek kapaklar küçük birer SVG'dir.
const coverArt = (from: string, to: string, shapes: string) =>
  new Blob(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/>${shapes}</svg>`,
    ],
    { type: 'image/svg+xml' },
  )
const seedImages = (): [string, Blob][] => [
  ['ahmet-30', coverArt('#1d3b53', '#e8935a', '<circle cx="590" cy="190" r="70" fill="#ffd98a"/><path d="M0 600V430l210-190 170 170 150-130 270 230v90z" fill="#12283a"/><path d="M300 600l110-170 110 170z" fill="#f4b860"/><path d="M380 600l30-90 30 90z" fill="#12283a"/>')],
  ['selin-mezuniyet', coverArt('#2f5bff', '#8fb0ff', '<path d="M400 190l250 100-250 100-250-100z" fill="#12183a"/><path d="M270 355v85q130 70 260 0v-85l-130 52z" fill="#1e2757"/><path d="M630 298v130" stroke="#ffc93c" stroke-width="10"/><circle cx="630" cy="440" r="18" fill="#ffc93c"/>')],
]
export const images = new Map<string, Blob>()

type Suggestion = { title: string; description: string; estimated_price: string; tag?: string }

// "AI öner" düğmesinin hazır yanıtları; grubun ilgi alanlarına uyanlar öne alınır.
export const suggestions: Suggestion[] = [
  { tag: 'Kamp', title: 'Şarj edilebilir kamp feneri', description: 'Çadır içinde ve masada kullanılır; telefonu da şarj eder.', estimated_price: '890' },
  { tag: 'Kamp', title: 'Katlanır kamp sandalyesi', description: 'Hafif, çantasıyla taşınır.', estimated_price: '1100' },
  { tag: '3. nesil kahve', title: 'El yapımı seramik V60 fincan seti', description: 'Demleme kahve için iki kişilik set.', estimated_price: '780' },
  { tag: 'Fotoğrafçılık', title: 'Deri fotoğraf makinesi askısı', description: 'Uzun çekim günlerinde omzu yormaz.', estimated_price: '950' },
  { tag: 'Seyahat', title: 'Kazımalı dünya haritası', description: 'Gezilen yerler kazındıkça renklenir.', estimated_price: '420' },
  { tag: 'Kitap', title: 'Ayarlanabilir okuma lambası', description: 'Kitaba takılır, sıcak ve soğuk ışık verir.', estimated_price: '350' },
  { tag: 'Bitki', title: 'Kendi kendini sulayan saksı seti', description: 'Su haznesi birkaç gün yeter.', estimated_price: '540' },
  { tag: 'Trekking', title: 'Su geçirmez sırt çantası 25 L', description: 'Günübirlik yürüyüşler için.', estimated_price: '1350' },
  { tag: 'Yoga', title: 'Mantar yoga bloğu seti', description: 'Kaymaz yüzeyli iki blok.', estimated_price: '480' },
  { title: 'Kişiye özel fotoğraf albümü', description: 'Grubun ortak anılarından basılı bir albüm.', estimated_price: '600' },
  { title: 'İki kişilik seramik atölyesi', description: 'Eşya yerine birlikte geçirilecek bir gün.', estimated_price: '1400' },
  { title: 'Plak görünümlü Bluetooth hoparlör', description: 'Küçük, masaüstünde şık durur.', estimated_price: '1250' },
]

const seedGroups = (): DemoGroup[] => [
  {
    group: {
      id: 'ahmet-30',
      title: "Ahmet'in 30. Yaş Sürprizi",
      description: 'Yakın arkadaşlarla ortak doğum günü hediyesi.',
      mode: 'SINGLE',
      cover_version: 'v1',
      target_person_name: 'Ahmet',
      target_user_id: ahmet.id,
      creator_id: me.id,
      created_at: ago(200),
      creator: me,
    },
    box: newBox({
      total_budget: '3000',
      event_date: day(12),
      interests: ['Kamp', '3. nesil kahve', 'Trekking'],
      ideas: [
        newIdea('ahmet-30', zeynep, { title: 'Stanley Klasik Vakumlu Termos 1 L', description: 'Kampta sıcak kahve için.', estimated_price: '1450', score: 2, my_vote: 1, created_at: ago(90) }),
        newIdea('ahmet-30', elif, { title: 'Hario V60 Demleme Seti', description: '3. nesil kahve demlemeye başlangıç.', estimated_price: '1100', score: 1, created_at: ago(60) }),
        newIdea('ahmet-30', me, { title: 'Katlanır Trekking Batonu (çift)', description: 'Uzun yürüyüşler için hafif alüminyum.', estimated_price: '850', score: -1, created_at: ago(50) }),
        newIdea('ahmet-30', elif, { title: 'İki kişilik kubbe çadır', description: 'Üç mevsim, 2,4 kg.', estimated_price: '3600', source_type: 'AI', score: 0, created_at: ago(30) }),
      ],
    }),
    pools: [],
    members: [member('ahmet-30', me, 'admin'), member('ahmet-30', zeynep), member('ahmet-30', elif)],
    invites: [{ user_id: derya.id, name: derya.name, inviter_name: me.name, created_at: ago(20) }],
  },
  {
    group: {
      id: 'ofis-yilbasi',
      title: 'Ofis Yılbaşı',
      description: 'Ofisteki yılbaşı hediyeleşmesi: herkes için ayrı havuz.',
      mode: 'MULTI',
      target_person_name: '',
      creator_id: me.id,
      created_at: ago(300),
      creator: me,
    },
    box: newBox(),
    pools: [
      {
        ...newBox({
          total_budget: '1500',
          event_date: day(20),
          interests: ['Kitap', 'Bitki'],
          ideas: [
            newIdea('ofis-yilbasi', elif, { pool_id: 'havuz-zeynep', title: 'Bonsai Başlangıç Seti', description: 'Masasına küçük bir bitki.', estimated_price: '600', score: 1, my_vote: 1, created_at: ago(80) }),
            newIdea('ofis-yilbasi', ahmet, { pool_id: 'havuz-zeynep', title: 'E-kitap okuyucu', description: 'Kitap kurdu için.', estimated_price: '1400', score: 1, created_at: ago(40) }),
          ],
        }),
        id: 'havuz-zeynep',
        recipientId: zeynep.id,
        managerId: me.id,
        optedOut: [],
      },
      {
        ...newBox({
          total_budget: '1200',
          event_date: day(27),
          interests: ['Fotoğrafçılık'],
          ideas: [newIdea('ofis-yilbasi', zeynep, { pool_id: 'havuz-ahmet', title: 'Baskılı fotoğraf takvimi', estimated_price: '450', score: 1, created_at: ago(25) })],
        }),
        id: 'havuz-ahmet',
        recipientId: ahmet.id,
        managerId: me.id,
        optedOut: [elif.id],
      },
      { ...newBox(), id: 'havuz-can', recipientId: me.id, managerId: elif.id, optedOut: [] },
    ],
    members: [member('ofis-yilbasi', me, 'admin'), member('ofis-yilbasi', zeynep), member('ofis-yilbasi', elif), member('ofis-yilbasi', ahmet)],
    invites: [],
  },
  {
    group: {
      id: 'selin-mezuniyet',
      title: "Selin'in Mezuniyeti",
      description: 'Selin bu ay mezun oluyor; hesabı yok, sürprizi birlikte seçiyoruz.',
      mode: 'SINGLE',
      cover_version: 'v1',
      target_person_name: 'Selin',
      creator_id: me.id,
      created_at: ago(400),
      creator: me,
    },
    box: newBox({
      total_budget: '4000',
      event_date: day(3),
      interests: ['Fotoğrafçılık', 'Seyahat', 'Kitap'],
      ideas: [
        newIdea('selin-mezuniyet', zeynep, { title: 'Anlık fotoğraf makinesi', description: 'Anı biriktirmeyi sever.', estimated_price: '3200', score: 3, my_vote: 1, created_at: ago(110) }),
        newIdea('selin-mezuniyet', elif, { title: 'Kapadokya balon turu', description: 'Mezuniyet için unutulmaz bir anı.', estimated_price: '5500', score: 1, created_at: ago(70) }),
        newIdea('selin-mezuniyet', ahmet, { title: 'Gezgin not defteri seti', description: 'Seyahat günlüğü için.', estimated_price: '650', score: 0, created_at: ago(26) }),
      ],
    }),
    pools: [],
    members: [member('selin-mezuniyet', me, 'admin'), member('selin-mezuniyet', zeynep), member('selin-mezuniyet', elif), member('selin-mezuniyet', ahmet)],
    invites: [],
  },
  {
    group: {
      id: 'elif-dogum-gunu',
      title: "Elif'in Doğum Günü",
      description: 'Hediye verildi.',
      mode: 'SINGLE',
      target_person_name: 'Elif',
      target_user_id: elif.id,
      creator_id: me.id,
      created_at: ago(900),
      creator: me,
    },
    box: newBox({
      status: 'COMPLETED',
      completed_at: ago(170),
      total_budget: '2000',
      event_date: day(-5),
      interests: ['Yoga', 'Bitki'],
      ideas: [newIdea('elif-dogum-gunu', zeynep, { title: 'Yoga matı ve blok seti', description: 'Evde pratik için.', estimated_price: '1300', status: 'SELECTED', score: 3, my_vote: 1, created_at: ago(500) })],
    }),
    pools: [],
    members: [member('elif-dogum-gunu', me, 'admin'), member('elif-dogum-gunu', zeynep), member('elif-dogum-gunu', ahmet)],
    invites: [],
  },
  {
    // Ziyaretçi üye değil, davetli: ana sayfada kabul edebilir.
    group: {
      id: 'derya-ev',
      title: "Derya'nın Yeni Evi",
      mode: 'SINGLE',
      target_person_name: 'Derya',
      target_user_id: derya.id,
      creator_id: burak.id,
      created_at: ago(48),
      creator: burak,
    },
    box: newBox({
      total_budget: '2500',
      event_date: day(35),
      interests: ['Bitki'],
      ideas: [newIdea('derya-ev', burak, { title: 'Döküm tava', estimated_price: '1200', score: 1, created_at: ago(40) })],
    }),
    pools: [],
    members: [member('derya-ev', burak, 'admin'), member('derya-ev', elif)],
    invites: [{ user_id: me.id, name: me.name, inviter_name: burak.name, created_at: ago(10) }],
  },
  {
    // Ziyaretçi ne üye ne davetli: davet linki ekranıyla (INVITE_TOKEN) katılır.
    group: {
      id: 'mert-yeni-is',
      title: "Mert'in Yeni İşi",
      description: 'İlk iş gününden önce masasına küçük bir sürpriz.',
      mode: 'SINGLE',
      target_person_name: 'Mert',
      creator_id: zeynep.id,
      created_at: ago(30),
      creator: zeynep,
    },
    box: newBox({
      total_budget: '1800',
      event_date: day(16),
      interests: ['3. nesil kahve', 'Kitap'],
      ideas: [newIdea('mert-yeni-is', zeynep, { title: 'Sıcak tutan masa kupası', estimated_price: '950', score: 1, created_at: ago(28) })],
    }),
    pools: [],
    members: [member('mert-yeni-is', zeynep, 'admin'), member('mert-yeni-is', ahmet)],
    invites: [],
  },
  {
    group: {
      id: MY_SURPRISE_ID,
      title: "Can'ın Doğum Günü",
      mode: 'SINGLE',
      target_person_name: 'Can',
      target_user_id: me.id,
      creator_id: elif.id,
      created_at: ago(24),
    },
    box: newBox(),
    pools: [],
    members: [member(MY_SURPRISE_ID, elif, 'admin')],
    invites: [],
  },
]

const note = (id: string, group_id: string, hours: number, n: Pick<AppNotification, 'type' | 'params'> & Partial<AppNotification>): AppNotification => ({
  id,
  group_id,
  group_title: groups.find((g) => g.group.id === group_id)?.group.title ?? '',
  created_at: ago(hours),
  ...n,
})

const seedNotifications = (): AppNotification[] => [
  note('n1', 'selin-mezuniyet', 2, { type: 'event_reminder', params: { days_left: 3, event_date: day(3) } }),
  note('n2', 'ofis-yilbasi', 25, { type: 'idea_added', pool_id: 'havuz-ahmet', params: { actor_name: zeynep.name, recipient_name: ahmet.name, idea_title: 'Baskılı fotoğraf takvimi' } }),
  note('n3', 'ahmet-30', 30, { type: 'ai_ideas_added', params: { actor_name: elif.name, count: 1 }, read_at: ago(28) }),
  note('n4', 'ahmet-30', 60, { type: 'idea_added', params: { actor_name: elif.name, idea_title: 'Hario V60 Demleme Seti' }, read_at: ago(28) }),
  note('n5', 'selin-mezuniyet', 120, { type: 'budget_changed', params: { actor_name: elif.name, total_budget: '4000' }, read_at: ago(100) }),
  note('n6', 'ofis-yilbasi', 290, { type: 'member_joined', params: { actor_name: ahmet.name, member_name: ahmet.name }, read_at: ago(280) }),
]

const friend = (u: User) => ({ friendship_id: `f-${u.id}`, id: u.id, name: u.name, since: ago(700), accepted_at: ago(690) })
const seedFriends = (): FriendList => ({
  friends: [zeynep, elif, ahmet, derya].map(friend),
  incoming: [{ ...friend(burak), since: ago(5), accepted_at: undefined }],
  outgoing: [],
})

export const groups: DemoGroup[] = []
export const notifications: AppNotification[] = []
export const friends: FriendList = { friends: [], incoming: [], outgoing: [] }

// Her şeyi başlangıç haline döndürür (ilk açılış ve "hesabı sil").
export function resetDemo() {
  Object.assign(me, user('can', 'Can Yılmaz'), { avatar_version: undefined })
  images.clear()
  for (const [id, blob] of seedImages()) images.set(id, blob)
  groups.splice(0, groups.length, ...seedGroups())
  notifications.splice(0, notifications.length, ...seedNotifications())
  Object.assign(friends, seedFriends())
}
resetDemo()
