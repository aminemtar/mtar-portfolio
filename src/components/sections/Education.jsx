import React from 'react';
import { useT } from '../../context/LanguageContext';
import { useReveal } from '../../hooks/useReveal';
import { LOGOS } from '../../data/brands';

export const Education = () => {
    const { t } = useT();
    const [ref, visible] = useReveal();
    const { esprit, lycee, certs } = t.education;

    return (
        <section id="education" className="section">
            <div ref={ref} className={`edu-wrap ${visible ? 'in' : ''}`}>
                <div className="edu-card">
                    <span className="section-tag">{t.sections.eduTag}</span>
                    <h2 className="section-title">{t.sections.eduTitle}</h2>
                    <div className="edu-entry edu-entry-main" style={{ marginBottom: '1rem' }}>
                        <div className="edu-logo">
                            <img src={LOGOS.esprit} alt="ESPRIT" />
                        </div>
                        <div>
                            <h3 className="edu-school">{esprit.school}</h3>
                            <p className="edu-program">{esprit.program}</p>
                            <p className="edu-note">{esprit.note}</p>
                        </div>
                    </div>
                    <div className="edu-entry">
                        <div className="edu-badge" aria-hidden="true">
                            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M22 9L12 4 2 9l10 5 10-5z" />
                                <path d="M6 11.5V17c3 2.5 9 2.5 12 0v-5.5M22 9v6" />
                            </svg>
                        </div>
                        <div>
                            <h3 className="edu-school">{lycee.school}</h3>
                            <p className="edu-program">{lycee.program}</p>
                            <p className="edu-note">{lycee.note}</p>
                        </div>
                    </div>
                </div>
                <div className="cert-card">
                    <span className="section-tag">{t.sections.certTag}</span>
                    <div className="cert-list">
                        {certs.map((c, i) => (
                            <div key={c.name} className="cert-row" style={{ transitionDelay: `${i * 100}ms` }}>
                                <span className="cert-check">✓</span>
                                <div>
                                    <div className="cert-name">{c.name}</div>
                                    <div className="cert-by">{c.by}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};