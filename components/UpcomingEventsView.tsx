import React, { useMemo } from 'react';
import { Person, Gender } from '../types';
import EventTypeIcon from './EventTypeIcon';
import MaleIcon from './icons/MaleIcon';
import FemaleIcon from './icons/FemaleIcon';

type EventType = 'Sinh nhật' | 'Giỗ' | 'Ngày cưới' | 'Mừng thọ' | 'Đầy tháng' | '100 ngày mất';

interface UpcomingEvent {
  date: Date;
  person: Person;
  type: EventType;
  description: string;
}

interface UpcomingEventsViewProps {
  peopleList: Person[];
  getPerson: (id: string | undefined) => Person | undefined;
  onViewPerson: (person: Person) => void;
}

const generateEvents = (peopleList: Person[], getPerson: (id: string | undefined) => Person | undefined): UpcomingEvent[] => {
  const allEvents: UpcomingEvent[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const oneYearFromNow = new Date(today);
  oneYearFromNow.setFullYear(today.getFullYear() + 1);

  peopleList.forEach(person => {
    // 1. Birthday for living people
    if (person.birthDate && !person.deathDate) {
      const birthDate = new Date(person.birthDate);
      const thisYearBirthday = new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate());
      
      const nextBirthday = thisYearBirthday < today
        ? new Date(today.getFullYear() + 1, birthDate.getMonth(), birthDate.getDate())
        : thisYearBirthday;
      
      if (nextBirthday < oneYearFromNow) {
        const age = nextBirthday.getFullYear() - birthDate.getFullYear();
        allEvents.push({ date: nextBirthday, person, type: 'Sinh nhật', description: `Mừng sinh nhật lần thứ ${age}` });
      }
    }

    // 2. Longevity for living people
    if (person.birthDate && !person.deathDate) {
        const birthDate = new Date(person.birthDate);
        const longevityAges = [70, 80, 90, 100];
        longevityAges.forEach(age => {
            const longevityYear = birthDate.getFullYear() + age;
            if (longevityYear >= today.getFullYear() && longevityYear <= oneYearFromNow.getFullYear()) {
                const longevityDate = new Date(longevityYear, birthDate.getMonth(), birthDate.getDate());
                if(longevityDate >= today && longevityDate < oneYearFromNow) {
                    allEvents.push({ date: longevityDate, person, type: 'Mừng thọ', description: `Mừng thọ ${age} tuổi` });
                }
            }
        });
    }

    // 3. Death Anniversary
    if (person.deathDate) {
      const deathDate = new Date(person.deathDate);
      const thisYearAnniversary = new Date(today.getFullYear(), deathDate.getMonth(), deathDate.getDate());
      
      const nextAnniversary = thisYearAnniversary < today
        ? new Date(today.getFullYear() + 1, deathDate.getMonth(), deathDate.getDate())
        : thisYearAnniversary;

      if (nextAnniversary < oneYearFromNow) {
        const years = nextAnniversary.getFullYear() - deathDate.getFullYear();
        allEvents.push({ date: nextAnniversary, person, type: 'Giỗ', description: `Giỗ ${years} năm` });
      }
    }
    
    // 4. 100 days after death
    if (person.deathDate) {
        const deathDate = new Date(person.deathDate);
        const oneHundredDaysDate = new Date(deathDate);
        oneHundredDaysDate.setDate(deathDate.getDate() + 99);
        if (oneHundredDaysDate >= today && oneHundredDaysDate < oneYearFromNow) {
            allEvents.push({ date: oneHundredDaysDate, person, type: '100 ngày mất', description: `Lễ 100 ngày mất` });
        }
    }

    // 5. Full month celebration
    if (person.birthDate && !person.deathDate) {
        const birthDate = new Date(person.birthDate);
        const fullMonthDate = new Date(birthDate);
        fullMonthDate.setMonth(birthDate.getMonth() + 1);
        if (fullMonthDate >= today && fullMonthDate < oneYearFromNow) {
            allEvents.push({ date: fullMonthDate, person, type: 'Đầy tháng', description: `Lễ đầy tháng` });
        }
    }

    // 6. Wedding Anniversary
    if (person.weddingDate && !person.deathDate) {
        const spouses = person.spouseIds?.map(id => getPerson(id)).filter((p): p is Person => !!p) ?? [];
        const livingSpouses = spouses.filter(s => !s.deathDate);
        const shouldCalculate = !spouses.some(s => s.id < person.id);

        if (livingSpouses.length > 0 && shouldCalculate) {
            const weddingDate = new Date(person.weddingDate);
            const thisYearAnniversary = new Date(today.getFullYear(), weddingDate.getMonth(), weddingDate.getDate());

            const nextAnniversary = thisYearAnniversary < today
                ? new Date(today.getFullYear() + 1, weddingDate.getMonth(), weddingDate.getDate())
                : thisYearAnniversary;

            if (nextAnniversary < oneYearFromNow) {
                const years = nextAnniversary.getFullYear() - weddingDate.getFullYear();
                allEvents.push({
                  date: nextAnniversary,
                  person,
                  type: 'Ngày cưới',
                  description: `Kỷ niệm ${years} năm ngày cưới`,
                });
            }
        }
    }
  });

  return allEvents.sort((a, b) => a.date.getTime() - b.date.getTime());
};

const formatDate = (date: Date) => {
    return date.toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

const UpcomingEventsView: React.FC<UpcomingEventsViewProps> = ({ peopleList, getPerson, onViewPerson }) => {
    const events = useMemo(() => generateEvents(peopleList, getPerson), [peopleList, getPerson]);

    if (events.length === 0) {
        return (
            <div className="text-center bg-white p-12 rounded-lg shadow-md">
                <h2 className="text-2xl font-semibold mb-4">Không có sự kiện nào sắp tới</h2>
                <p className="text-gray-600">Không có ngày kỷ niệm nào trong vòng một năm tới.</p>
            </div>
        );
    }
    
    const today = new Date();
    today.setHours(0,0,0,0);
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    
    const endOfThisMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const endOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 2, 0);

    const groupEvents = (events: UpcomingEvent[]) => {
        return {
            next7Days: events.filter(e => e.date >= today && e.date < nextWeek),
            thisMonth: events.filter(e => e.date >= nextWeek && e.date <= endOfThisMonth),
            nextMonth: events.filter(e => e.date > endOfThisMonth && e.date <= endOfNextMonth),
            later: events.filter(e => e.date > endOfNextMonth)
        };
    };
    
    const groupedEvents = groupEvents(events);

    const EventGroup: React.FC<{title: string, events: UpcomingEvent[]}> = ({ title, events }) => {
        if (events.length === 0) return null;
        return (
            <div className="mb-8">
                <h2 className="text-xl font-bold text-gray-700 mb-4 pb-2 border-b-2 border-gray-200">{title}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {events.map((event, index) => (
                        <div key={index} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer" onClick={() => onViewPerson(event.person)}>
                            <div className="flex items-start space-x-4">
                                <EventTypeIcon type={event.type} />
                                <div className="flex-1">
                                    <p className="font-bold text-gray-800 flex items-center gap-1.5">
                                      <span>{event.person.name}</span>
                                      <div title="Nam">{event.person.gender === Gender.Male && <MaleIcon className="w-4 h-4 text-blue-500" />}</div>
                                      <div title="Nữ">{event.person.gender === Gender.Female && <FemaleIcon className="w-4 h-4 text-pink-500" />}</div>
                                    </p>
                                    <p className="text-sm text-gray-600">{event.description}</p>
                                    <p className="text-sm font-semibold text-blue-600 mt-1">{formatDate(event.date)}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        )
    }

    return (
        <div className="bg-gray-50 p-4 sm:p-6 rounded-lg">
             <h1 className="text-3xl font-bold text-gray-800 mb-6">Sự kiện & Kỷ niệm sắp tới</h1>
             <EventGroup title="Trong tuần tới" events={groupedEvents.next7Days} />
             <EventGroup title="Trong tháng này" events={groupedEvents.thisMonth} />
             <EventGroup title="Tháng sau" events={groupedEvents.nextMonth} />
             <EventGroup title="Các tháng tiếp theo" events={groupedEvents.later} />
        </div>
    );
};

export default UpcomingEventsView;