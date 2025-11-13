import React from 'react';

type TimelineEventType = 'Sinh' | 'Mất' | 'Cưới';

const iconConfig: Record<TimelineEventType, { color: string, icon: React.ReactElement }> = {
    'Sinh': {
        color: 'bg-cyan-100 text-cyan-700',
        icon: (
             <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 3.5a1.5 1.5 0 013 0V4a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-.5a1.5 1.5 0 000 3h.5a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-.5a1.5 1.5 0 00-3 0v.5a1 1 0 01-1 1H6a1 1 0 01-1-1v-3a1 1 0 00-1-1h-.5a1.5 1.5 0 010-3h.5a1 1 0 001-1V6a1 1 0 011-1h3a1 1 0 001-1v-.5z" />
            </svg>
        )
    },
    'Mất': {
        color: 'bg-slate-100 text-slate-600',
        icon: (
             <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4 4a2 2 0 012-2h8a2 2 0 012 2v12a1 1 0 110 2h-3a1 1 0 01-1-1v-2a1 1 0 00-1-1H9a1 1 0 00-1 1v2a1 1 0 01-1 1H4a1 1 0 110-2V4zm3 1a1 1 0 011-1h2a1 1 0 110 2H8a1 1 0 01-1-1z" clipRule="evenodd" />
            </svg>
        )
    },
    'Cưới': {
        color: 'bg-red-100 text-red-600',
        icon: (
             <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
            </svg>
        )
    }
};

interface TimelineEventIconProps {
  type: TimelineEventType;
}

const TimelineEventIcon: React.FC<TimelineEventIconProps> = ({ type }) => {
  const config = iconConfig[type];
  
  return (
    <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${config.color} border-4 border-white shadow-md`}>
      {config.icon}
    </div>
  );
};

export default TimelineEventIcon;