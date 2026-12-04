import React from 'react';
import { COVERS, LOGOS } from '../../data/brands';

/* The large visual at the top of a project card: a brand plate for company work, real screens for the rest. */
export const ProjectCover = ({ id, title }) => {
  const cover = COVERS[id];
  if (!cover) return null;

  return (
    <div className={`cover cover-${cover.kind}`} style={{ background: cover.background }}>
      {(cover.kind === 'logo' || cover.kind === 'bleed') && (
        <div className={`cover-plate cover-plate-${cover.logo}`}>
          <img src={LOGOS[cover.logo]} alt={title} />
        </div>
      )}

      {cover.kind === 'browser' && (
        <div className="cover-window">
          <div className="cover-window-bar"><i /><i /><i /></div>
          <img src={cover.image} alt={title} loading="lazy" />
        </div>
      )}

      {cover.kind === 'robot' && (
        <>
          <img className="cover-photo" src={cover.image} alt={title} loading="lazy" />
          <img className="cover-phone cover-phone-side" src={cover.phone} alt="" loading="lazy" />
        </>
      )}

      {cover.kind === 'phones' &&
        cover.phones.map((src, i) => (
          <img key={src} className={`cover-phone cover-phone-${i}`} src={src} alt={i ? title : ''} loading="lazy" />
        ))}

      {cover.school && (
        <span className="cover-school">
          <img src={LOGOS[cover.school]} alt="ESPRIT" />
        </span>
      )}
    </div>
  );
};
