import React from 'react';
import { useT } from '../../context/LanguageContext';

/* The key facts a recruiter looks for, readable at a glance under the hero. */
export const Highlights = () => {
  const { t } = useT();

  return (
    <ul className="highlights">
      {t.highlights.map((h) => (
        <li key={h.label} className="highlight">
          <strong>{h.value}</strong>
          <span>{h.label}</span>
        </li>
      ))}
    </ul>
  );
};
