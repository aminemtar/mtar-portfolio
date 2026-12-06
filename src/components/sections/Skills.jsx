import React from 'react';
import { useT } from '../../context/LanguageContext';
import { useReveal } from '../../hooks/useReveal';

export const Skills = () => {
    const { t } = useT();
    const [ref, visible] = useReveal();
    const k = t.skillsLayout;

    return (
        <section id="skills" className="section">
            <div ref={ref} className={`section-head ${visible ? 'in' : ''}`}>
                <span className="section-tag">{t.sections.skillsTag}</span>
                <h2 className="section-title">{t.sections.skillsTitle}</h2>
            </div>

            <div className={`skills-layout ${visible ? 'in' : ''}`}>
                <div className="skills-core">
                    <div className="skills-label">
                        <h3>{k.coreLabel}</h3>
                        <span>{k.coreNote}</span>
                    </div>
                    {k.core.map((g) => (
                        <div key={g.title} className="skill-row">
                            <span className="skill-row-title">{g.title}</span>
                            <span className="skill-row-items">
                                {g.items.map((it) => (
                                    <b key={it}>{it}</b>
                                ))}
                            </span>
                        </div>
                    ))}
                </div>

                <div className="skills-also">
                    <div className="skills-label">
                        <h3>{k.alsoLabel}</h3>
                        <span>{k.alsoNote}</span>
                    </div>
                    {k.also.map((g) => (
                        <div key={g.title} className="skill-also-row">
                            <span className="skill-row-title">{g.title}</span>
                            <span className="skill-also-items">{g.items.join(' · ')}</span>
                        </div>
                    ))}
                    <div className="skill-also-row skill-languages">
                        <span className="skill-row-title">{k.languages.title}</span>
                        <span className="skill-also-items">{k.languages.items.join(' · ')}</span>
                    </div>
                </div>
            </div>
        </section>
    );
};
