import { Link, useParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { Top } from '../components/Shell'
import type { CopyKey } from '../i18n'

const docs: Record<string, CopyKey> = {
  privacy: 'legalPrivacy',
  guidelines: 'legalGuidelines',
  terms: 'legalTerms',
}

/** Placeholder pages only. The owner must supply real legal text before a public launch. */
export function Legal() {
  const { doc } = useParams()
  const { t } = useData()
  const key = doc ? docs[doc] : undefined
  if (!key) {
    return (
      <div className="pad stack">
        <h1>{t('legalStubTitle')}</h1>
        <p className="muted">{t('legalStubBody')}</p>
        <nav className="stack" aria-label={t('legalStubTitle')}>
          {Object.entries(docs).map(([slug, k]) => <Link key={slug} to={`/legal/${slug}`}>{t(k)}</Link>)}
        </nav>
      </div>
    )
  }
  return (
    <div className="stack">
      <Top title={t(key)} back />
      <div className="pad stack">
        <p className="chip" role="note" data-testid="legal-badge">{t('legalBadge')}</p>
        <p className="muted">{t('legalPlaceholder')}</p>
      </div>
    </div>
  )
}
