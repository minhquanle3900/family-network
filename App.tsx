import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useFamilyTree } from './hooks/useFamilyTree';
import { Person } from './types';
import MemberFormModal from './components/MemberFormModal';
import MemberDetailsModal from './components/MemberDetailsModal';
import RelationshipModal from './components/RelationshipModal';
import PlusIcon from './components/icons/PlusIcon';
import SearchIcon from './components/icons/SearchIcon';
import UserIcon from './components/icons/UserIcon';
import ListIcon from './components/icons/ListIcon';
import UsersIcon from './components/icons/UsersIcon';
import ListView from './components/ListView';
import SettingsIcon from './components/icons/SettingsIcon';
import LinkIcon from './components/icons/LinkIcon';
import SubtreeIcon from './components/icons/SubtreeIcon';
import UpcomingEventsView from './components/UpcomingEventsView';
import GiftIcon from './components/icons/GiftIcon';
import ClockIcon from './components/icons/ClockIcon';
import TimelineView from './components/TimelineView';
import ChartBarIcon from './components/icons/ChartBarIcon';
import DashboardView from './components/DashboardView';
import DownloadIcon from './components/icons/DownloadIcon';
import { exportToGedcom, importFromGedcom } from './utils/gedcom';
import { createBackup, downloadFile, parseBackup } from './utils/backup';
import ReactFlowFamilyTree from './components/ReactFlowFamilyTree';

const App: React.FC = () => {
  const { people, rootId, addPerson, updatePerson, deletePerson, getPerson, getChildren, getBranchFounders, findRelationship, peopleList, replaceData, storageError } = useFamilyTree();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isRelationshipModalOpen, setIsRelationshipModalOpen] = useState(false);
  
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [viewingPerson, setViewingPerson] = useState<Person | null>(null);
  const [defaultParentIds, setDefaultParentIds] = useState<{ fatherId?: string; motherId?: string } | undefined>(undefined);
  
  const [searchQuery, setSearchQuery] = useState('');
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<'tree' | 'list' | 'events' | 'timeline' | 'dashboard'>('tree');
  const [displayRootId, setDisplayRootId] = useState(rootId);

  const [displayOptions, setDisplayOptions] = useState({
    showSpouses: true,
    showAvatars: true,
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const [isDataMenuOpen, setIsDataMenuOpen] = useState(false);
  const dataMenuRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const importKindRef = useRef<'json' | 'gedcom'>('json');
  
  // State for "Find Relationship" feature
  const [isLinkingMode, setIsLinkingMode] = useState(false);
  const [linkingState, setLinkingState] = useState<{ person1: Person | null; person2: Person | null }>({ person1: null, person2: null });
  const [relationshipResult, setRelationshipResult] = useState('');
  
  const rootPerson = getPerson(rootId);

  useEffect(() => {
    setDisplayRootId(rootId);
  }, [rootId]);

  const normalizeString = (str: string | undefined): string => {
    if (!str) return '';
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  };

  // Derived with useMemo rather than effect + setState, which re-rendered App in an endless loop.
  const searchResults = useMemo<Person[]>(() => {
    if (searchQuery.trim() === '') {
      return [];
    }

    const normalizedQuery = normalizeString(searchQuery);

    const scoredResults = peopleList
      .map((person) => {
        let score = 0;
        const normalizedName = normalizeString(person.name);

        // Name scoring (accent-insensitive)
        if (normalizedName.includes(normalizedQuery)) {
          if (normalizedName === normalizedQuery) {
            score += 20; // Exact match
          } else if (normalizedName.startsWith(normalizedQuery)) {
            score += 10; // Starts with match
          } else {
            score += 5; // Contains match
          }
        }

        // Date scoring (case-sensitive)
        if (person.birthDate?.includes(searchQuery)) {
          score += 3;
        }
        if (person.deathDate?.includes(searchQuery)) {
          score += 3;
        }

        // Bio scoring (accent-insensitive)
        if (normalizeString(person.bio).includes(normalizedQuery)) {
          score += 1;
        }

        return { person, score };
      })
      .filter((result) => result.score > 0)
      .sort((a, b) => b.score - a.score);

    return scoredResults.map((result) => result.person);
  }, [searchQuery, peopleList]);


  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
        if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
            setSearchQuery('');
        }
        if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
            setIsSettingsOpen(false);
        }
        if (dataMenuRef.current && !dataMenuRef.current.contains(event.target as Node)) {
            setIsDataMenuOpen(false);
        }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
        document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleCloseModals = useCallback(() => {
    setIsFormOpen(false);
    setIsDetailsOpen(false);
    setIsRelationshipModalOpen(false);
    setEditingPerson(null);
    setViewingPerson(null);
    setDefaultParentIds(undefined);
    // Reset linking state and mode after relationship modal is closed
    setLinkingState({ person1: null, person2: null });
    setIsLinkingMode(false);
  }, []);

  const handleOpenAddForm = useCallback(() => {
    setEditingPerson(null);
    setDefaultParentIds(undefined);
    setIsFormOpen(true);
  }, []);
  
  const handleAddChild = useCallback((fatherId?: string, motherId?: string) => {
    setEditingPerson(null);
    setDefaultParentIds({ fatherId, motherId });
    setIsFormOpen(true);
  }, []);

  const handleOpenEditForm = useCallback((person: Person) => {
    setEditingPerson(person);
    setDefaultParentIds(undefined);
    setIsFormOpen(true);
  }, []);

  const handleNodeSelectionForRelationship = useCallback((person: Person) => {
    setLinkingState(prev => {
        if (!prev.person1) {
            return { person1: person, person2: null };
        }
        if (prev.person1.id === person.id) {
            return prev;
        }

        const resultText = findRelationship(person.id, prev.person1.id);
        setRelationshipResult(resultText);
        setIsRelationshipModalOpen(true);
        return { ...prev, person2: person };
    });
  }, [findRelationship]);

  const handleNodeClick = useCallback((person: Person) => {
     if (isLinkingMode) {
        handleNodeSelectionForRelationship(person);
    } else {
        setViewingPerson(person);
        setIsDetailsOpen(true);
    }
  }, [isLinkingMode, handleNodeSelectionForRelationship]);
  
  const handleFormSubmit = useCallback((personData: Omit<Person, 'id'> | (Partial<Person> & { id: string })) => {
    if ('id' in personData) {
      updatePerson(personData.id, personData);
    } else {
      addPerson(personData);
    }
    handleCloseModals();
  }, [addPerson, updatePerson, handleCloseModals]);
  
  const handleDelete = useCallback((id: string) => {
    deletePerson(id);
    handleCloseModals();
  }, [deletePerson, handleCloseModals]);

  const handleDisplayOptionChange = useCallback((option: keyof typeof displayOptions) => {
    setDisplayOptions(prev => ({
        ...prev,
        [option]: !prev[option]
    }));
  }, []);
  
  const handleStartLinking = useCallback(() => {
    setIsLinkingMode(true);
    setLinkingState({ person1: null, person2: null });
  }, []);
  
  const handleSetDisplayRoot = useCallback((id: string) => {
    setDisplayRootId(id);
    setViewMode('tree');
  }, []);

  const cancelLinking = useCallback(() => {
    setIsLinkingMode(false);
    setLinkingState({ person1: null, person2: null });
  }, []);
  
  const today = () => new Date().toISOString().slice(0, 10);

  const handleExportGedcom = useCallback(() => {
    setIsDataMenuOpen(false);
    downloadFile(exportToGedcom(people), `gia_pha_${today()}.ged`, 'text/plain;charset=utf-8');
  }, [people]);

  const handleBackup = useCallback(() => {
    setIsDataMenuOpen(false);
    downloadFile(createBackup({ people, rootId }), `gia_pha_sao_luu_${today()}.json`, 'application/json;charset=utf-8');
  }, [people, rootId]);

  const handleChooseImport = useCallback((kind: 'json' | 'gedcom') => {
    setIsDataMenuOpen(false);
    importKindRef.current = kind;
    if (importInputRef.current) {
      importInputRef.current.accept = kind === 'json' ? '.json,application/json' : '.ged,.gedcom,text/plain';
      importInputRef.current.value = '';
      importInputRef.current.click();
    }
  }, []);

  const handleImportFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const kind = importKindRef.current;
      const result = kind === 'json' ? { ...parseBackup(content), warnings: [] as string[] } : importFromGedcom(content);
      const count = Object.keys(result.people).length;
      if (count === 0) throw new Error('Tệp không có thành viên nào.');
      const message = `Nhập ${count} thành viên từ "${file.name}".\n\n`
        + `Toàn bộ dữ liệu hiện tại (${peopleList.length} thành viên) sẽ bị thay thế. Nên sao lưu trước khi tiếp tục.\n\nTiếp tục?`;
      if (!window.confirm(message)) return;
      replaceData({ people: result.people, rootId: result.rootId });
      handleCloseModals();
      setViewMode('tree');
      if (result.warnings.length > 0) {
        alert(`Đã nhập với ${result.warnings.length} cảnh báo:\n${result.warnings.slice(0, 10).join('\n')}`);
      }
    } catch (error) {
      console.error('Import failed:', error);
      alert(`Không thể nhập tệp: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [peopleList.length, replaceData, handleCloseModals]);

  const branchFounders = getBranchFounders();
  const isCustomRoot = displayRootId && displayRootId !== rootId && !branchFounders.some(f => f.id === displayRootId);
  const customRootPerson = isCustomRoot ? getPerson(displayRootId) : null;


  return (
    <div className="min-h-screen bg-gray-100 text-gray-800 font-sans">
      <div className="bg-white shadow-xs sticky top-0 z-30">
        <div className="max-w-full mx-auto p-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="relative w-full md:max-w-md" ref={searchContainerRef}>
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <SearchIcon className="h-5 w-5 text-gray-400" />
            </div>
            <input
              type="text"
              placeholder="Tìm kiếm thành viên..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg bg-white focus:outline-hidden focus:border-blue-400 focus:ring-3 focus:ring-blue-300/50 transition duration-150 ease-in-out"
            />
            {searchQuery && (
              <div className="absolute mt-1 w-full rounded-md bg-white shadow-lg z-10 max-h-60 overflow-auto">
                <ul className="py-1">
                  {searchResults.length > 0 ? (
                    searchResults.map(person => (
                      <li
                        key={person.id}
                        onClick={() => {
                          handleNodeClick(person);
                          setSearchQuery('');
                        }}
                        className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 cursor-pointer flex items-center"
                      >
                        {person.photoUrl ? (
                          <img src={person.photoUrl} alt={person.name} className="w-8 h-8 rounded-full object-cover mr-3 shrink-0" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center mr-3 shrink-0">
                              <UserIcon className="w-5 h-5 text-gray-500" />
                          </div>
                        )}
                        <div>
                          <p className="font-semibold">{person.name}</p>
                          <p className="text-xs text-gray-500">{person.birthDate}</p>
                        </div>
                      </li>
                    ))
                  ) : (
                    <li className="px-4 py-2 text-sm text-gray-500">Không tìm thấy kết quả nào.</li>
                  )}
                </ul>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
              <button
                  onClick={isLinkingMode ? cancelLinking : handleStartLinking}
                  className={`font-semibold px-4 py-3 rounded-lg transition-colors flex items-center justify-center whitespace-nowrap ${isLinkingMode ? 'bg-purple-600 text-white hover:bg-purple-700' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`}
                  title="Tìm mối quan hệ"
              >
                  <LinkIcon className="w-5 h-5" />
              </button>
              <div className="relative" ref={settingsRef}>
                  <button
                      onClick={() => setIsSettingsOpen(prev => !prev)}
                      className="bg-gray-200 text-gray-600 font-semibold px-4 py-3 rounded-lg hover:bg-gray-300 transition-colors flex items-center justify-center whitespace-nowrap"
                      title="Tùy chỉnh hiển thị"
                  >
                      <SettingsIcon className="w-5 h-5" />
                  </button>
                  {isSettingsOpen && (
                      <div className="absolute right-0 mt-2 w-56 rounded-md shadow-lg bg-white ring-1 ring-black/5 z-30">
                      <div className="py-2 px-2" role="menu" aria-orientation="vertical" aria-labelledby="options-menu">
                          <label className="flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md cursor-pointer">
                              <input type="checkbox" className="h-4 w-4 text-blue-600 border-gray-300 rounded-sm focus:ring-blue-500" checked={displayOptions.showSpouses} onChange={() => handleDisplayOptionChange('showSpouses')} />
                              <span className="ml-3">Hiển thị Vợ/Chồng</span>
                          </label>
                           <label className="flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md cursor-pointer">
                              <input type="checkbox" className="h-4 w-4 text-blue-600 border-gray-300 rounded-sm focus:ring-blue-500" checked={displayOptions.showAvatars} onChange={() => handleDisplayOptionChange('showAvatars')} />
                              <span className="ml-3">Hiển thị Ảnh</span>
                          </label>
                      </div>
                      </div>
                  )}
              </div>
              <div className="bg-gray-200 p-1 rounded-lg flex items-center">
                  <button
                      onClick={() => setViewMode('tree')}
                      className={`px-3 py-2 text-sm font-semibold rounded-md transition-colors ${viewMode === 'tree' ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                      title="Chế độ Cây"
                  >
                      <UsersIcon className="w-5 h-5 inline mr-1.5" />
                      Cây
                  </button>
                  <button
                      onClick={() => setViewMode('list')}
                      className={`px-3 py-2 text-sm font-semibold rounded-md transition-colors ${viewMode === 'list' ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                      title="Chế độ Danh sách"
                  >
                      <ListIcon className="w-5 h-5 inline mr-1.5" />
                      Danh sách
                  </button>
                  <button
                      onClick={() => setViewMode('events')}
                      className={`px-3 py-2 text-sm font-semibold rounded-md transition-colors ${viewMode === 'events' ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                      title="Sự kiện sắp tới"
                  >
                      <GiftIcon className="w-5 h-5 inline mr-1.5" />
                      Sự kiện
                  </button>
                   <button
                      onClick={() => setViewMode('timeline')}
                      className={`px-3 py-2 text-sm font-semibold rounded-md transition-colors ${viewMode === 'timeline' ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                      title="Dòng thời gian"
                  >
                      <ClockIcon className="w-5 h-5 inline mr-1.5" />
                      Thời gian
                  </button>
                  <button
                      onClick={() => setViewMode('dashboard')}
                      className={`px-3 py-2 text-sm font-semibold rounded-md transition-colors ${viewMode === 'dashboard' ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-gray-600 hover:bg-gray-300'}`}
                      title="Bảng tin"
                  >
                      <ChartBarIcon className="w-5 h-5 inline mr-1.5" />
                      Bảng tin
                  </button>
              </div>

              <div className="relative" ref={dataMenuRef}>
                  <button
                      onClick={() => setIsDataMenuOpen(prev => !prev)}
                      className="bg-gray-200 text-gray-600 font-semibold px-4 py-3 rounded-lg hover:bg-gray-300 transition-colors flex items-center justify-center whitespace-nowrap"
                      title="Sao lưu, khôi phục, nhập/xuất dữ liệu"
                      aria-haspopup="menu"
                      aria-expanded={isDataMenuOpen}
                  >
                      <DownloadIcon className="w-5 h-5" />
                  </button>
                  {isDataMenuOpen && (
                      <div className="absolute right-0 mt-2 w-64 rounded-md shadow-lg bg-white ring-1 ring-black/5 z-30 py-2" role="menu">
                          <p className="px-4 pt-1 pb-2 text-xs font-semibold text-gray-400 uppercase">Sao lưu</p>
                          <button role="menuitem" onClick={handleBackup} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Tải bản sao lưu (.json)</button>
                          <button role="menuitem" onClick={() => handleChooseImport('json')} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Khôi phục từ bản sao lưu…</button>
                          <p className="px-4 pt-3 pb-2 text-xs font-semibold text-gray-400 uppercase border-t mt-1">GEDCOM</p>
                          <button role="menuitem" onClick={handleExportGedcom} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Xuất tệp GEDCOM (.ged)</button>
                          <button role="menuitem" onClick={() => handleChooseImport('gedcom')} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">Nhập từ tệp GEDCOM…</button>
                      </div>
                  )}
                  <input ref={importInputRef} type="file" className="hidden" onChange={handleImportFile} aria-hidden="true" tabIndex={-1} />
              </div>

              <button
                  onClick={handleOpenAddForm}
                  className="bg-blue-600 text-white font-semibold px-4 py-3 rounded-lg shadow-md hover:bg-blue-700 transition-colors flex items-center justify-center whitespace-nowrap"
              >
                  <PlusIcon className="w-5 h-5 mr-2" />
                  Thêm
              </button>
          </div>
        </div>
      </div>
      
      <div className="p-4 md:p-8">
        <div className="max-w-full mx-auto">
          <header className="text-center mb-8">
            <h1 className="text-4xl md:text-5xl font-bold text-gray-700">
              {rootPerson ? `Gia Phả Dòng Họ ${rootPerson.name}` : 'Gia Phả Dòng Họ'}
            </h1>
            <p className="text-lg text-gray-500 mt-2">Cây gia phả của toàn bộ dòng họ</p>
          </header>

          {storageError && (
              <div className="mb-4 bg-red-50 border border-red-300 text-red-800 p-3 rounded-lg shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3" role="alert">
                  <p className="font-semibold">{storageError}</p>
                  <button onClick={handleBackup} className="bg-red-600 hover:bg-red-700 text-white font-bold py-1.5 px-3 rounded-md whitespace-nowrap">Tải bản sao lưu</button>
              </div>
          )}

          {isLinkingMode && (
              <div className="mb-4 bg-purple-100 border border-purple-300 text-purple-800 p-3 rounded-lg shadow-md flex justify-between items-center">
                  <p className="font-semibold">
                      {linkingState.person1
                        ? <>Đã chọn <span className="font-bold">{linkingState.person1.name}</span>. Vui lòng chọn người thứ hai.</>
                        : 'Chế độ Tìm Quan Hệ: Vui lòng chọn người đầu tiên trên cây.'}
                  </p>
                  <button onClick={cancelLinking} className="bg-purple-200 hover:bg-purple-300 text-purple-900 font-bold py-1 px-3 rounded-md">Hủy</button>
              </div>
          )}

          {viewMode === 'tree' && (
            <nav className="mb-8 flex flex-wrap items-center justify-center gap-2 bg-white p-3 rounded-lg shadow-xs">
              <span className="font-semibold text-gray-600 mr-2">Xem cây từ:</span>
              <button
                onClick={() => setDisplayRootId(rootId)}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${displayRootId === rootId ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'}`}
              >
                Toàn bộ Gia phả
              </button>
              {branchFounders.map(founder => (
                <button
                  key={founder.id}
                  onClick={() => setDisplayRootId(founder.id)}
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${displayRootId === founder.id ? 'bg-indigo-600 text-white shadow-sm' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'}`}
                >
                  {founder.branch}: {founder.name}
                </button>
              ))}
              {customRootPerson && (
                 <button
                  onClick={() => setDisplayRootId(customRootPerson.id)}
                  className="px-4 py-2 text-sm font-medium rounded-md transition-colors bg-cyan-600 text-white shadow-sm flex items-center"
                >
                  <SubtreeIcon className="w-4 h-4 mr-2" />
                  Cây con: {customRootPerson.name}
                </button>
              )}
            </nav>
          )}

          <main className="w-full">
              {viewMode === 'tree' && (
                displayRootId ? (
                   <div className="w-full h-[70vh] bg-dots-pattern rounded-lg border shadow-inner">
                        <ReactFlowFamilyTree
                            rootId={displayRootId}
                            people={people}
                            getPerson={getPerson}
                            onNodeClick={handleNodeClick}
                            onEdit={handleOpenEditForm}
                            onDelete={handleDelete}
                            onAddChild={handleAddChild}
                            onSetRoot={handleSetDisplayRoot}
                            displayOptions={displayOptions}
                            isLinkingActive={isLinkingMode}
                            selectedLinkingId={linkingState.person1?.id}
                            findRelationship={findRelationship}
                        />
                   </div>
                ) : (
                  <div className="text-center bg-white p-12 rounded-lg shadow-md">
                    <h2 className="text-2xl font-semibold mb-4">Chưa có thành viên nào</h2>
                    <p className="text-gray-600 mb-6">Hãy bắt đầu bằng cách thêm thành viên đầu tiên vào cây gia phả của bạn.</p>
                  </div>
                )
              )}
              {viewMode === 'list' && (
                  <ListView
                      peopleList={peopleList}
                      getPerson={getPerson}
                      onView={handleNodeClick}
                      onEdit={handleOpenEditForm}
                      onDelete={handleDelete}
                  />
              )}
               {viewMode === 'events' && (
                  <UpcomingEventsView 
                      peopleList={peopleList} 
                      getPerson={getPerson}
                      onViewPerson={handleNodeClick}
                  />
              )}
              {viewMode === 'timeline' && (
                  <TimelineView
                      peopleList={peopleList}
                      getPerson={getPerson}
                      onViewPerson={handleNodeClick}
                      getChildren={getChildren}
                  />
              )}
              {viewMode === 'dashboard' && (
                  <DashboardView
                      peopleList={peopleList}
                      getPerson={getPerson}
                      onViewPerson={handleNodeClick}
                      rootId={rootId}
                  />
              )}
          </main>
        </div>
      </div>


      <MemberFormModal
        isOpen={isFormOpen}
        onClose={handleCloseModals}
        onSubmit={handleFormSubmit}
        initialData={editingPerson}
        people={people}
        defaultParentIds={defaultParentIds}
      />
      
      <MemberDetailsModal
        isOpen={isDetailsOpen}
        onClose={handleCloseModals}
        person={viewingPerson}
        getPerson={getPerson}
      />

      {linkingState.person1 && linkingState.person2 && (
         <RelationshipModal
            isOpen={isRelationshipModalOpen}
            onClose={handleCloseModals}
            person1={linkingState.person1}
            person2={linkingState.person2}
            relationshipText={relationshipResult}
          />
      )}
    </div>
  );
};

export default App;