import React, { useEffect, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { LangToggle } from '../ui/LangToggle';
import { CVButton } from '../ui/CVButton';

export const Navbar = () => {
    const { t } = useT();
    const [scrolled, setScrolled] = useState(false);
    const [menu, setMenu] = useState(false);
    const [active, setActive] = useState('');

    useEffect(() => {
        const h = () => {
            setScrolled(window.scrollY > 30);
            const probe = window.innerHeight * 0.4;
            let current = '';
            for (const id of ['work', 'skills', 'experience', 'education', 'contact']) {
                const el = document.getElementById(id);
                if (el && el.getBoundingClientRect().top <= probe) current = `#${id}`;
            }
            setActive(current);
        };
        h();
        window.addEventListener('scroll', h, { passive: true });
        return () => window.removeEventListener('scroll', h);
    }, []);

    useEffect(() => {
        if (!menu) return undefined;
        const onKey = (e) => e.key === 'Escape' && setMenu(false);
        const onResize = () => window.innerWidth > 900 && setMenu(false);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResize);
        return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); };
    }, [menu]);

    const links = [
        { label: t.nav.work, href: '#work' },
        { label: t.nav.skills, href: '#skills' },
        { label: t.nav.experience, href: '#experience' },
        { label: t.nav.education, href: '#education' },
        { label: t.nav.contact, href: '#contact' },
    ];

    return (
        <nav className={`nav ${scrolled ? 'nav-scrolled' : ''}`}>
            <a href="#" className="brand">
                <span className="brand-mark">M</span>
                <span className="brand-text">
                    Mtar<span className="brand-dot">.</span>
                </span>
            </a>
            <div className="nav-menu">
                {links.map((l) => (
                    <a key={l.href} href={l.href} className={`nav-item ${active === l.href ? 'is-active' : ''}`}>{l.label}</a>
                ))}
            </div>
            <div className="nav-right">
                <LangToggle />
                <CVButton />
                <a href="#contact" className="nav-hire">
                    <span>{t.nav.hire}</span>
                    <span className="hire-dot" />
                </a>
                <button
                    type="button"
                    className={`nav-burger ${menu ? 'is-open' : ''}`}
                    aria-label={t.nav.menu || 'Menu'}
                    aria-expanded={menu}
                    onClick={() => setMenu(!menu)}
                >
                    <span /><span /><span />
                </button>
            </div>
            {menu && <button type="button" className="nav-scrim" aria-label="Close" onClick={() => setMenu(false)} />}
            <div className={`nav-sheet ${menu ? 'is-open' : ''}`} aria-hidden={!menu}>
                {links.map((l) => (
                    <a key={l.href} href={l.href} className={active === l.href ? 'is-active' : ''} tabIndex={menu ? 0 : -1} onClick={() => setMenu(false)}>
                        {l.label}
                    </a>
                ))}
            </div>
        </nav>
    );
};