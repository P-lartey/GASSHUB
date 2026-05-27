import React from 'react';
import './DashboardCard.css';

export function DashboardCard({ icon, title, description, onClick }) {
  return (
    <button type="button" className="dashboard-feature-card" onClick={onClick}>
      <span className="dashboard-feature-card__icon-wrap" aria-hidden>
        {icon}
      </span>
      <h3 className="dashboard-feature-card__title">{title}</h3>
      <p className="dashboard-feature-card__desc">{description}</p>
      <span className="dashboard-feature-card__cta">Open</span>
    </button>
  );
}
