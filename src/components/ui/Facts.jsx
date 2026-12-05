import React from 'react';

/* Three headline numbers for a project */
export const Facts = ({ items }) =>
  items ? (
    <dl className="facts">
      {items.map(([value, label]) => (
        <div key={label}>
          <dt>{value}</dt>
          <dd>{label}</dd>
        </div>
      ))}
    </dl>
  ) : null;
