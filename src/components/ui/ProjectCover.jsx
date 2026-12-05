import React from 'react';
import { COVERS, LOGOS } from '../../data/brands';

/* The large visual at the top of a project card: a brand plate for company work, real screens for the rest. */
export const ProjectCover = ({ id, title, chips }) => {
  const cover = COVERS[id];
  if (!cover) return null;

  return (
    <div className={`cover cover-${cover.kind}`} style={{ background: cover.background }}>
      {(cover.kind === 'logo' || cover.kind === 'bleed') && (
        <div className={`cover-plate cover-plate-${cover.logo}`}>
          <img src={LOGOS[cover.logo]} alt={title} />
        </div>
      )}

      {cover.kind === 'app' && (
        <div className="cover-app-body" style={{ '--accent': cover.accent }}>
          <img className="cover-app-icon" src={cover.icon} alt="" />
          <div className="cover-app-text">
            <span className="cover-app-name">{cover.name}</span>
            <span className="cover-app-chips">
              {chips?.map((chip) => <i key={chip}>{chip}</i>)}
            </span>
          </div>
        </div>
      )}

      {cover.kind === 'art' && (
        <>
          <img className="cover-art-img" src={cover.image} alt={title} loading="lazy" />
          {cover.wordmark && <span className="cover-wordmark">{cover.wordmark}</span>}
        </>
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
