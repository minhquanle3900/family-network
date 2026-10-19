import React, { useMemo, useEffect, useRef, useState } from 'react';
import { Person } from '../types';
import TimelineEventIcon from './TimelineEventIcon';
import UserIcon from './icons/UserIcon';
import SearchIcon from './icons/SearchIcon';
import XIcon from './icons/XIcon';
import { getWeddingDate } from '../utils/marriage';

type TimelineEventType = 'Sinh' | 'Mất' | 'Cưới';

interface TimelineEvent {
  date: Date;
  type: TimelineEventType;
  people: Person[];
  description: string;
  contextText?: string;
}

interface TimelineViewProps {
  peopleList: Person[];
  getPerson: (id: string | undefined) => Person | undefined;
  onViewPerson: (person: Person) => void;
  getChildren: (personId: string) => Person[];
}

const generateTimelineEvents = (peopleList: Person[], getPerson: (id: string | undefined) => Person | undefined): TimelineEvent[] => {
  const allEvents: TimelineEvent[] = [];
  const processedWeddings = new Set<string>();

  peopleList.forEach(person => {
    if (person.birthDate) {
      allEvents.push({
        date: new Date(person.birthDate),
        type: 'Sinh',
        people: [person],
        description: `chào đời`,
      });
    }

    if (person.deathDate) {
      allEvents.push({
        date: new Date(person.deathDate),
        type: 'Mất',
        people: [person],
        description: `từ trần`,
      });
    }

    // One wedding event per couple: only from the partner with the smaller id.
    person.spouseIds?.forEach(spouseId => {
          const spouse = getPerson(spouseId);
          const weddingDate = spouse && getWeddingDate(person, spouse);
          if (spouse && weddingDate && person.id < spouse.id) {
               allEvents.push({
                date: new Date(weddingDate),
                type: 'Cưới',
                people: [person, spouse],
                description: `kết hôn với`,
              });
          }
    });
  });

  return allEvents.sort((a, b) => a.date.getTime() - b.date.getTime());
};

const generateIndividualTimelineEvents = (
  person: Person,
  getPerson: (id: string | undefined) => Person | undefined,
  getChildren: (personId: string) => Person[]
): TimelineEvent[] => {
  const personEvents: TimelineEvent[] = [];

  if (person.birthDate) {
    personEvents.push({
      date: new Date(person.birthDate),
      type: 'Sinh',
      people: [person],
      description: 'chào đời',
    });
  }

  if (person.spouseIds) {
    person.spouseIds.forEach(spouseId => {
      const spouse = getPerson(spouseId);
      const weddingDate = spouse && getWeddingDate(person, spouse);
      if (spouse && weddingDate) {
        personEvents.push({
          date: new Date(weddingDate),
          type: 'Cưới',
          people: [person, spouse],
          description: 'kết hôn với',
        });
      }
    });
  }

  const children = getChildren(person.id);
  children.forEach(child => {
    if (child.birthDate) {
      personEvents.push({
        date: new Date(child.birthDate),
        type: 'Sinh',
        people: [child],
        description: 'chào đời',
        contextText: `(Con của ${person.name})`,
      });
    }
  });

  if (person.deathDate) {
    personEvents.push({
      date: new Date(person.deathDate),
      type: 'Mất',
      people: [person],
      description: 'từ trần',
    });
  }

  return personEvents.sort((a, b) => a.date.getTime() - b.date.getTime());
};


const formatDate = (date: Date) => {
  return date.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });
};

const TimelineView: React.FC<TimelineViewProps> = ({ peopleList, getPerson, onViewPerson, getChildren }) => {
  const [viewMode, setViewMode] = useState<'all' | 'branch' | 'individual'>('all');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [selectedIndividual, setSelectedIndividual] = useState<Person | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Person[]>([]);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const branches = useMemo(() => {
    const branchSet = new Set<string>();
    peopleList.forEach(p => {
        if (p.branch) branchSet.add(p.branch);
    });
    return Array.from(branchSet).sort();
  }, [peopleList]);

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setSearchResults([]);
      return;
    }
    const lowercasedQuery = searchQuery.toLowerCase();
    setSearchResults(peopleList.filter(p => p.name.toLowerCase().includes(lowercasedQuery)));
  }, [searchQuery, peopleList]);
  
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setSearchQuery('');
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const timelineEvents = useMemo(() => {
    if (viewMode === 'individual' && selectedIndividual) {
      return generateIndividualTimelineEvents(selectedIndividual, getPerson, getChildren);
    }
    const peopleToProcess = viewMode === 'branch' && selectedBranch !== 'all'
      ? peopleList.filter(p => p.branch === selectedBranch)
      : peopleList;
    return generateTimelineEvents(peopleToProcess, getPerson);
  }, [viewMode, selectedBranch, selectedIndividual, peopleList, getPerson, getChildren]);

  const eventsByYear = useMemo(() => {
    return timelineEvents.reduce((acc, event) => {
      const year = event.date.getFullYear();
      if (!acc[year]) acc[year] = [];
      acc[year].push(event);
      return acc;
    }, {} as Record<number, TimelineEvent[]>);
  }, [timelineEvents]);

  const sortedYears = Object.keys(eventsByYear).map(Number).sort((a, b) => a - b);
  const yearRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    const currentYear = new Date().getFullYear();
    let targetYear: number | null = null;
    const futureOrCurrentYears = sortedYears.filter(year => year >= currentYear);
    targetYear = futureOrCurrentYears.length > 0 ? Math.min(...futureOrCurrentYears) : (sortedYears.length > 0 ? sortedYears[sortedYears.length - 1] : null);
    
    const targetElement = targetYear ? yearRefs.current[targetYear] : null;
    if (targetElement) {
        const timer = setTimeout(() => targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
        return () => clearTimeout(timer);
    }
  }, [sortedYears, viewMode, selectedBranch, selectedIndividual]);


  const PersonLink: React.FC<{ person: Person, className?: string }> = ({ person, className }) => (
    <button onClick={() => onViewPerson(person)} className={`font-bold hover:underline ${className}`}>
      {person.name}
    </button>
  );

  const eventStyles: Record<TimelineEventType, { bg: string, text: string, border: string }> = {
    'Sinh': { bg: 'bg-cyan-50', text: 'text-cyan-800', border: 'border-cyan-200' },
    'Mất': { bg: 'bg-slate-100', text: 'text-slate-800', border: 'border-slate-200' },
    'Cưới': { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200' },
  };
  
  const handleViewModeChange = (mode: 'all' | 'branch' | 'individual') => {
      setViewMode(mode);
      setSelectedBranch('all');
      setSelectedIndividual(null);
      setSearchQuery('');
  };

  const getTitle = () => {
      if(viewMode === 'branch' && selectedBranch !== 'all') return `Dòng Thời Gian: ${selectedBranch}`;
      if(viewMode === 'individual' && selectedIndividual) return `Dòng Thời Gian: ${selectedIndividual.name}`;
      return 'Dòng Thời Gian Toàn Gia Tộc';
  }

  let eventCounter = 0;

  return (
    <div className="bg-white p-4 sm:p-6 rounded-lg">
      <h1 className="text-3xl font-bold text-gray-800 mb-4 text-center">{getTitle()}</h1>
      
      <div className="mb-8 p-3 bg-gray-50 rounded-lg flex flex-col sm:flex-row items-center justify-center gap-4 sticky top-[88px] z-20 shadow-xs">
        <div className="bg-gray-200 p-1 rounded-lg flex items-center shrink-0">
            {([['all', 'Toàn Gia Tộc'], ['branch', 'Theo Chi/Phái'], ['individual', 'Cá Nhân']] as const).map(([mode, label]) => (
                <button
                    key={mode}
                    onClick={() => handleViewModeChange(mode)}
                    className={`px-3 py-1.5 text-sm font-semibold rounded-md transition-colors ${viewMode === mode ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                >{label}</button>
            ))}
        </div>

        {viewMode === 'branch' && (
            <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="w-full sm:w-auto h-10 border border-gray-300 rounded-lg bg-white px-3 focus:outline-hidden focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50 transition"
            >
                <option value="all">Tất cả các chi</option>
                {branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}
            </select>
        )}

        {viewMode === 'individual' && (
            <div className="relative w-full sm:w-64" ref={searchContainerRef}>
                {selectedIndividual ? (
                    <div className="flex items-center justify-between h-10 pl-3 pr-1 border border-gray-300 rounded-lg bg-gray-100">
                        <span className="font-semibold text-gray-700">{selectedIndividual.name}</span>
                        <button onClick={() => setSelectedIndividual(null)} className="p-1 text-gray-500 hover:text-gray-800 hover:bg-gray-200 rounded-full">
                            <XIcon className="w-4 h-4" />
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <SearchIcon className="h-5 w-5 text-gray-400" />
                        </div>
                        <input
                            type="text"
                            placeholder="Tìm và chọn một người..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 pl-10 pr-3 border border-gray-300 rounded-lg bg-white focus:outline-hidden focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50 transition"
                        />
                         {searchQuery && (
                            <div className="absolute mt-1 w-full rounded-md bg-white shadow-lg z-10 max-h-60 overflow-auto border">
                                <ul>
                                    {searchResults.length > 0 ? searchResults.map(p => (
                                        <li key={p.id} onClick={() => { setSelectedIndividual(p); setSearchQuery(''); }} className="px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 cursor-pointer flex items-center gap-2">
                                            {p.photoUrl ? (
                                                <img src={p.photoUrl} alt={p.name} className="w-7 h-7 rounded-full object-cover" />
                                            ) : (
                                                <span className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center"><UserIcon className="w-4 h-4 text-gray-500" /></span>
                                            )}
                                            <span>{p.name}</span>
                                        </li>
                                    )) : <li className="px-3 py-2 text-sm text-gray-500">Không tìm thấy.</li>}
                                </ul>
                            </div>
                        )}
                    </>
                )}
            </div>
        )}
      </div>

      {timelineEvents.length === 0 ? (
          <div className="text-center bg-gray-50 p-12 rounded-lg">
            <h2 className="text-2xl font-semibold mb-4 text-gray-700">Dòng thời gian trống</h2>
            <p className="text-gray-500">
                {viewMode === 'individual' && !selectedIndividual && 'Vui lòng chọn một người để xem dòng thời gian của họ.'}
                {viewMode !== 'individual' && 'Không có sự kiện nào phù hợp với lựa chọn của bạn.'}
            </p>
          </div>
      ) : (
        <div className="relative wrap p-2 md:p-10">
            <div className="absolute border-2 border-gray-200 rounded-full" style={{ left: '50%', transform: 'translateX(-1px)', top: '4rem', bottom: '0' }}></div>
            {sortedYears.map((year) => (
            <React.Fragment key={year}>
                <div ref={el => { yearRefs.current[year] = el; }} className="mb-8 flex justify-center items-center w-full">
                <div className="z-10 bg-white text-gray-700 font-bold text-lg rounded-full px-6 py-2 shadow-md border-2 border-gray-200">
                    Năm {year}
                </div>
                </div>

                {eventsByYear[year].map((event) => {
                const isCardOnLeft = eventCounter % 2 === 0;
                eventCounter++;
                const styles = eventStyles[event.type];

                return (
                    <div key={`${event.type}-${event.date.toISOString()}-${event.people.map(p => p.id).join('-')}-${event.contextText ?? ''}`} className={`mb-8 flex items-center w-full ${isCardOnLeft ? 'justify-start' : 'justify-end'}`}>
                    <div className={`w-1/2 ${isCardOnLeft ? 'pr-8' : 'pl-8'}`}>
                        <div className={`relative p-4 rounded-xl shadow-lg border cursor-pointer hover:shadow-xl transition-shadow ${styles.bg} ${styles.border}`} onClick={() => onViewPerson(event.people[0])}>
                            <div className={`absolute h-4 w-4 top-1/2 -mt-2 transform rotate-45 ${styles.bg} ${isCardOnLeft ? 'right-0 -mr-2' : 'left-0 -ml-2'}`}></div>
                            <div className="flex items-center mb-2">
                                {event.people.map((p, idx) => (
                                p.photoUrl ? (
                                    <img key={p.id} src={p.photoUrl} alt={p.name} title={p.name} className={`w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm ${idx > 0 ? '-ml-3' : ''} ${p.deathDate ? 'grayscale' : ''}`} />
                                ) : (
                                    <div key={p.id} title={p.name} className={`w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center border-2 border-white shadow-sm ${idx > 0 ? '-ml-3' : ''} ${p.deathDate ? 'grayscale' : ''}`}>
                                    <UserIcon className="w-6 h-6 text-gray-500" />
                                    </div>
                                )
                                ))}
                            </div>
                            <p className="text-xs font-semibold text-gray-500 mb-2">{formatDate(event.date)}</p>
                            <p className={`text-base leading-tight ${styles.text}`}>
                                {event.type === 'Cưới' ? (
                                <>
                                    <PersonLink person={event.people[0]} className={styles.text} /> {event.description}{' '}
                                    <PersonLink person={event.people[1]} className={styles.text} />.
                                </>
                                ) : (
                                <>
                                    <PersonLink person={event.people[0]} className={styles.text} /> {event.description}.
                                </>
                                )}
                                {event.contextText && <span className="text-sm italic ml-1 opacity-80">{event.contextText}</span>}
                            </p>
                        </div>
                    </div>
                    <div className="z-20 flex items-center" style={{ [isCardOnLeft ? 'marginLeft' : 'marginRight']: '-24px' }}>
                        <TimelineEventIcon type={event.type} />
                    </div>
                    </div>
                );
                })}
            </React.Fragment>
            ))}
        </div>
      )}
    </div>
  );
};

export default TimelineView;
