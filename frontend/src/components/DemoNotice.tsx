import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { DEMO_FRIEND_PATH, DEMO_INVITE_PATH, MY_SURPRISE_ID } from '@/lib/demo'

// Demo sürümünde üst barın altında durur; uygulama içinden bağlantısı olmayan ekranlara götürür.
export function DemoNotice() {
  const { t } = useTranslation()
  const links = [
    { to: `/groups/${MY_SURPRISE_ID}`, label: t('demo.surpriseLink') },
    { to: DEMO_INVITE_PATH, label: t('demo.inviteLink') },
    { to: DEMO_FRIEND_PATH, label: t('demo.friendLink') },
  ]
  return (
    <div className="mx-auto mt-4 max-w-[1100px] px-4 text-sm text-muted md:px-8 lg:box-content">
      <p>{t('demo.notice')}</p>
      <nav aria-label={t('demo.screens')} className="mt-1 flex flex-wrap gap-x-5">
        {links.map((l) => (
          <Link key={l.to} to={l.to} className="py-1 font-medium text-ink underline underline-offset-4">
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
