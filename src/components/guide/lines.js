/* What the guide says. Content comes from translations.jsx, so edits there flow through. */
const list = (items, n) => items.slice(0, n).join(' · ');

const COPY = {
  en: {
    label: 'Guide: go to the next section',
    hide: 'Hide guide',
    show: 'Show guide',
    hero: ["Hi, I'm Amine 👋", 'Scroll and I will walk you through. Click me to jump ahead.'],
    work: ['My projects', 'Hover a card and I will take a look with you.'],
    skills: ['My toolkit', 'Mobile first, web and AI right behind.'],
    experience: ['My experience', 'Here is where I have grown.'],
    education: ['Education', 'Where I learned the craft.'],
    contact: ["Let's talk! 🤝", 'Copy my email or grab my CV right here.'],
    screens: 'Click the card for details',
    live: 'Live on the stores',
    cert: 'Certification',
    email: ['My email', 'One click copies it.'],
    cv: ['My CV', 'Download it here.'],
    phone: ['Call me', ''],
    link: ['Find me online', ''],
  },
  fr: {
    label: 'Guide : aller à la section suivante',
    hide: 'Masquer le guide',
    show: 'Afficher le guide',
    hero: ["Salut, moi c'est Amine 👋", 'Faites défiler, je vous accompagne. Cliquez sur moi pour avancer.'],
    work: ['Mes projets', 'Survolez une carte, on la regarde ensemble.'],
    skills: ['Ma boîte à outils', "Le mobile d'abord, puis le web et l'IA."],
    experience: ['Mon expérience', "Voilà où j'ai grandi."],
    education: ['Formation', "Là où j'ai appris le métier."],
    contact: ['Parlons-en ! 🤝', 'Copiez mon e-mail ou prenez mon CV ici.'],
    screens: 'Cliquez sur la carte pour les détails',
    live: 'Disponible sur les stores',
    cert: 'Certification',
    email: ['Mon e-mail', 'Un clic pour le copier.'],
    cv: ['Mon CV', 'Téléchargez-le ici.'],
    phone: ['Appelez-moi', ''],
    link: ['Retrouvez-moi', ''],
  },
};

export const copyFor = (lang) => COPY[lang] || COPY.en;

/* Sections in page order, with the side of the screen the guide walks on */
export const SECTIONS = [
  { id: 'hero', selector: '.hero', bounds: '.highlights', side: 1, items: '.hero-title, .avatar-wrap, .hero-top' },
  { id: 'work', selector: '#work', side: -1, items: '.project' },
  { id: 'skills', selector: '#skills', side: 1, items: '.skill-row' },
  { id: 'experience', selector: '#experience', side: 1, items: '.tl-card' },
  { id: 'education', selector: '#education', side: 1, items: '.edu-entry, .cert-row' },
  { id: 'contact', selector: '#contact', bounds: '.contact-inner', side: -1, items: '.email-pill, .chip' },
];

export const describe = (section, element, t, lang) => {
  const copy = copyFor(lang);
  const scope = document.querySelector(section.selector);
  const indexOf = (selector) => Array.from(scope.querySelectorAll(selector)).indexOf(element);

  if (element.matches('.project')) {
    const p = t.projects[indexOf('.project')];
    if (p) return [p.title, `${p.date} · ${list(p.tags, 3)}`, p.stores ? `📲 ${p.storesLabel || copy.live}` : copy.screens];
  }
  if (element.matches('.skill-row')) {
    const g = t.skillsLayout.core[indexOf('.skill-row')];
    if (g) return [g.title, list(g.items, 4)];
  }
  if (element.matches('.tl-card')) {
    const e = t.experience[indexOf('.tl-card')];
    if (e) return [e.company, e.role, e.period];
  }
  if (element.matches('.edu-entry')) {
    const { esprit, lycee } = t.education;
    const e = [esprit, lycee][indexOf('.edu-entry')];
    if (e) return [e.school, e.program, e.note];
  }
  if (element.matches('.cert-row')) {
    const c = t.education.certs[indexOf('.cert-row')];
    if (c) return [c.name, `${copy.cert} · ${c.by}`];
  }
  if (element.matches('.email-pill')) return copy.email;
  if (element.matches('.chip-cv')) return copy.cv;
  if (element.matches('.chip-phone')) return copy.phone;
  if (element.matches('.chip')) return copy.link;
  return copy[section.id];
};
