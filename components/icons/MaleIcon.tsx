import React from 'react';

const MaleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="11" cy="13" r="4" />
    <path d="m19 5-8.5 8.5" />
    <path d="M19 5h-6" />
    <path d="M19 5v6" />
  </svg>
);

export default MaleIcon;