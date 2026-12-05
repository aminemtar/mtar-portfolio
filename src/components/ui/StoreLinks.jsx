import React from 'react';

/* Compact list of published apps with their store links */
export const StoreLinks = ({ stores }) => (
  <div className="store-links">
    {stores.map((app) => (
      <div key={app.name} className="store-link">
        <span className="store-link-name">{app.name}</span>
        {app.play && <a href={app.play} target="_blank" rel="noopener noreferrer">Google Play ↗</a>}
        {app.appStore && <a href={app.appStore} target="_blank" rel="noopener noreferrer">App Store ↗</a>}
      </div>
    ))}
  </div>
);
