import React from 'react';

const CornerRibbonIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    fill="currentColor"
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <polygon points="0,0 100,0 0,100" />
  </svg>
);

export default CornerRibbonIcon;
