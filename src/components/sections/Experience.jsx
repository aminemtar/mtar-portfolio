import React, { useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { useReveal } from '../../hooks/useReveal';
import { COMPANIES, LOGOS } from '../../data/brands';
import { StoreLinks } from '../ui/StoreLinks';

/* One role: headline impact first, the full list of responsibilities on demand */
const Role = ({ item, stores, labels }) => {
  const [open, setOpen] = useState(false);
  const company = COMPANIES[item.company];
  const points = open ? item.points : item.points.slice(0, 3);

  return (
    <div className="tl-card" style={{ '--accent': company?.accent }}>
      <div className="tl-head">
        {company && (
          <div className={`tl-logo tl-logo-${company.id}`}>
            <img src={LOGOS[company.id]} alt={item.company} />
          </div>
        )}
        <div className="tl-title">
          <h3 className="tl-role">{item.role}</h3>
          <div className="tl-company">{item.company}</div>
        </div>
        <span className="tl-period">{item.period}</span>
      </div>

      <p className="tl-summary">{item.summary}</p>

      <dl className="tl-metrics">
        {item.metrics.map(([value, label]) => (
          <div key={label}>
            <dt>{value}</dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>

      <ul className="tl-points">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {item.points.length > 3 && (
        <button className="tl-more" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? labels.showLess : `${labels.showAll} (${item.points.length})`}
        </button>
      )}

      {stores && (
        <div className="tl-stores">
          <span className="tl-stores-label"><span className="live-dot" />{labels.liveApps}</span>
          <StoreLinks stores={stores} />
        </div>
      )}

      <div className="tl-stack">
        {item.stack.map((s) => (
          <span key={s} className="tag">{s}</span>
        ))}
      </div>
    </div>
  );
};

export const Experience = () => {
  const { t } = useT();
  const [ref, visible] = useReveal();

  return (
    <section id="experience" className="section">
      <div ref={ref} className={`section-head ${visible ? 'in' : ''}`}>
        <span className="section-tag">{t.sections.expTag}</span>
        <h2 className="section-title">{t.sections.expTitle}</h2>
        <p className="section-sub">{t.sections.expSub}</p>
      </div>
      <div className="timeline">
        {t.experience.map((it, i) => (
          <div
            key={it.company}
            className={`tl-item ${visible ? 'in' : ''}`}
            style={{ transitionDelay: `${i * 130}ms` }}
          >
            <div className="tl-node">
              <span className="tl-dot" />
              {i !== t.experience.length - 1 && <span className="tl-line" />}
            </div>
            <Role
              item={it}
              labels={t.sections}
              stores={t.projects.find((p) => p.id === COMPANIES[it.company]?.id)?.stores}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
