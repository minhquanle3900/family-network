import React, { useMemo } from 'react';
import { Person, Gender } from '../types';
import { calculateAge, isPresumedLiving, MAX_PLAUSIBLE_AGE } from '../utils/calculateAge';
import UserIcon from './icons/UserIcon';
import SimplePieChart from './SimplePieChart';

interface DashboardViewProps {
    peopleList: Person[];
    getPerson: (id: string | undefined) => Person | undefined;
    onViewPerson: (person: Person) => void;
    rootId: string | null;
}

const StatCard: React.FC<{ title: string; value: string | number; description?: string, children?: React.ReactNode }> = ({ title, value, description, children }) => (
    <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100">
        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">{title}</h3>
        <p className="text-3xl font-bold text-gray-800 mt-2">{value}</p>
        {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
        {children}
    </div>
);

const PersonHighlightCard: React.FC<{ title: string, person: Person | null, onViewPerson: (person: Person) => void, detail: string }> = ({ title, person, onViewPerson, detail }) => (
     <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100">
        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">{title}</h3>
        {person ? (
            <div className="flex items-center mt-3 cursor-pointer" onClick={() => onViewPerson(person)}>
                {person.photoUrl ? (
                    <img src={person.photoUrl} alt={person.name} className="w-12 h-12 rounded-full object-cover"/>
                ) : (
                    <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
                        <UserIcon className="w-7 h-7 text-gray-500" />
                    </div>
                )}
                <div className="ml-4">
                    <p className="font-bold text-gray-800 hover:text-blue-600">{person.name}</p>
                    <p className="text-sm text-gray-500">{detail}</p>
                </div>
            </div>
        ) : (
            <p className="text-gray-500 mt-3">Không có dữ liệu</p>
        )}
     </div>
);

const DashboardView: React.FC<DashboardViewProps> = ({ peopleList, getPerson, onViewPerson, rootId }) => {

    const stats = useMemo(() => {
        const totalMembers = peopleList.length;
        const livingMembers = peopleList.filter(isPresumedLiving);
        const deceasedMembers = peopleList.filter(p => !!p.deathDate);
        
        const maleCount = peopleList.filter(p => p.gender === Gender.Male).length;
        const femaleCount = peopleList.filter(p => p.gender === Gender.Female).length;
        
        const agesAtDeath = deceasedMembers
            .map(p => calculateAge(p.birthDate, p.deathDate))
            .filter((age): age is number => age !== null && age > 0);
        
        const averageLifespan = agesAtDeath.length > 0
            ? Math.round(agesAtDeath.reduce((sum, age) => sum + age, 0) / agesAtDeath.length)
            : 0;

        const oldestLiving = livingMembers.reduce((oldest, current) => {
            const oldestAge = calculateAge(oldest?.birthDate);
            const currentAge = calculateAge(current.birthDate);
            if (currentAge === null) return oldest;
            if (oldestAge === null || currentAge > oldestAge) return current;
            return oldest;
        }, null as Person | null);

        const longestLived = deceasedMembers.reduce((longest, current) => {
             const longestAge = calculateAge(longest?.birthDate, longest?.deathDate);
             const currentAge = calculateAge(current.birthDate, current.deathDate);
             if (currentAge === null) return longest;
             if (longestAge === null || currentAge > longestAge) return current;
             return longest;
        }, null as Person | null);


        const branches = peopleList.reduce((acc, p) => {
            if (p.branch) {
                acc[p.branch] = (acc[p.branch] || 0) + 1;
            }
            return acc;
        }, {} as Record<string, number>);
        
        const branchData = Object.entries(branches as Record<string, number>).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

        const getGenerationCount = () => {
             if (!rootId) return 0;
             let maxDepth = 0;
             const queue: { id: string; depth: number }[] = [{ id: rootId, depth: 1 }];
             const visited = new Set<string>();
             
             while(queue.length > 0) {
                 const { id, depth } = queue.shift()!;
                 if (visited.has(id)) continue;
                 visited.add(id);

                 maxDepth = Math.max(maxDepth, depth);

                 const person = getPerson(id);
                 if (!person) continue;

                 const children = peopleList.filter(p => p.fatherId === id || p.motherId === id);
                 children.forEach(child => queue.push({ id: child.id, depth: depth + 1 }));
             }
             return maxDepth;
        }
        
        const commonNames = peopleList
            // Given name = last word, ignoring notes in parentheses such as "(Chi 1)" and bare numbers.
            .map(p => p.name.replace(/\([^)]*\)/g, '').trim().split(/\s+/).filter(word => !/^\d+$/.test(word)).pop())
            .reduce((acc, name) => {
                if (name) acc[name] = (acc[name] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);

        const topNames = Object.entries(commonNames as Record<string, number>).sort((a,b) => b[1] - a[1]).slice(0, 5);
        

        return {
            totalMembers,
            livingCount: livingMembers.length,
            unknownCount: totalMembers - livingMembers.length - deceasedMembers.length,
            deceasedCount: deceasedMembers.length,
            maleCount,
            femaleCount,
            averageLifespan,
            oldestLiving,
            longestLived,
            branchData,
            generationCount: getGenerationCount(),
            topNames
        };
    }, [peopleList, getPerson, rootId]);

    const maxBranchCount = Math.max(...stats.branchData.map(b => b.count), 0);

    return (
        <div className="bg-gray-50 p-4 sm:p-6 rounded-lg">
            <h1 className="text-3xl font-bold text-gray-800 mb-6">Bảng tin Dòng họ</h1>
            
            {/* Main Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
                <StatCard title="Tổng thành viên" value={stats.totalMembers} />
                <StatCard title="Số thế hệ" value={stats.generationCount} description="Tính từ đời tổ" />
                <StatCard title="Số Chi/Phái" value={stats.branchData.length} />
                <StatCard title="Tuổi thọ trung bình" value={stats.averageLifespan > 0 ? `${stats.averageLifespan}` : "N/A"} description="Dựa trên người đã mất" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Demographics & Longevity */}
                <div className="lg:col-span-1 space-y-6">
                     <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Nhân khẩu học</h3>
                        <div className="flex items-center justify-around">
                            <SimplePieChart data={[
                                { value: stats.maleCount, color: '#3b82f6', label: 'Nam' },
                                { value: stats.femaleCount, color: '#ec4899', label: 'Nữ' }
                            ]} />
                            <div className="space-y-2">
                                <p className="font-bold text-lg">{stats.livingCount} <span className="text-sm font-normal text-gray-500">người còn sống</span></p>
                                <p className="font-bold text-lg">{stats.deceasedCount} <span className="text-sm font-normal text-gray-500">người đã mất</span></p>
                                {stats.unknownCount > 0 && (
                                    <p className="font-bold text-lg" title={`Không có ngày mất nhưng đã quá ${MAX_PLAUSIBLE_AGE} tuổi`}>{stats.unknownCount} <span className="text-sm font-normal text-gray-500">chưa rõ ngày mất</span></p>
                                )}
                            </div>
                        </div>
                    </div>
                     <PersonHighlightCard 
                        title="Người cao tuổi nhất" 
                        person={stats.oldestLiving} 
                        onViewPerson={onViewPerson} 
                        detail={`${calculateAge(stats.oldestLiving?.birthDate)} tuổi`}
                    />
                     <PersonHighlightCard 
                        title="Người sống thọ nhất" 
                        person={stats.longestLived} 
                        onViewPerson={onViewPerson} 
                        detail={`Thọ ${calculateAge(stats.longestLived?.birthDate, stats.longestLived?.deathDate)} tuổi`}
                    />
                </div>

                {/* Branch & Name stats */}
                 <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Phân bổ các Chi/Phái</h3>
                        <div className="space-y-3">
                           {stats.branchData.map(branch => (
                                <div key={branch.name} className="flex items-center">
                                    <span className="w-24 text-sm font-semibold text-gray-600 truncate">{branch.name}</span>
                                    <div className="flex-1 bg-gray-200 rounded-full h-5 mr-2">
                                        <div 
                                            className="bg-indigo-500 h-5 rounded-full flex items-center justify-end pr-2"
                                            style={{ width: `${maxBranchCount > 0 ? (branch.count / maxBranchCount) * 100 : 0}%` }}
                                        >
                                           
                                        </div>
                                    </div>
                                    <span className="w-8 text-sm font-bold text-gray-700">{branch.count}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Tên phổ biến nhất</h3>
                        <ol className="list-decimal list-inside space-y-2 text-gray-700">
                            {stats.topNames.map(([name, count]) => (
                                <li key={name}>
                                    <span className="font-semibold">{name}</span> - <span className="text-sm text-gray-500">{count} lần</span>
                                </li>
                            ))}
                        </ol>
                    </div>
                 </div>
            </div>

        </div>
    );
};

export default DashboardView;
