import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, Suspense, lazy } from 'react';
import { TreeSource, useFamilyTree } from './hooks/useFamilyTree';
import { useDialogs } from './components/ui/DialogProvider';
import { Gender, Person } from './types';
import MemberFormModal from './components/MemberFormModal';
import MemberDetailsModal from './components/MemberDetailsModal';
import PlusIcon from './components/icons/PlusIcon';
import SearchIcon from './components/icons/SearchIcon';
import ListIcon from './components/icons/ListIcon';
import UsersIcon from './components/icons/UsersIcon';
import ListView from './components/ListView';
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
import PersonAvatar from './components/PersonAvatar';
import { getGenerations } from './utils/relationshipPath';
import { computeFamilyRoles } from './utils/familyRoles';
import MapIcon from './components/icons/MapIcon';
import WelcomeScreen from './components/WelcomeScreen';
import Banner from './components/ui/Banner';
import UndoIcon from './components/icons/UndoIcon';
import KinIcon from './components/icons/KinIcon';
import KinView from './components/KinView';
import { useMe } from './hooks/useMe';
import { computeKinship } from './utils/kinship';
import { lifeYears } from './utils/dates';
import { registerServiceWorker } from './utils/pwa';
import AccountMenu from './components/auth/AccountMenu';
import type { FamilyTab } from './components/family/FamilyPanel';
import { ReadOnlyContext } from './components/family/access';
import { useAuth } from './hooks/useAuth';
import { summarizeChanges } from './utils/changes';
import { describeMembership } from './utils/permissions';

// Leaflet is loaded only when the map view is opened.
const MapView = lazy(() => import('./components/map/MapView'));
// Only members of a family on the server need these.
const FamilyPanel = lazy(() => import('./components/family/FamilyPanel'));
const ProposalDialog = lazy(() => import('./components/family/ProposalDialog'));

type ViewMode = 'tree' | 'kin' | 'list' | 'events' | 'timeline' | 'dashboard' | 'map';

/** Pages with their own slot in the phone's bottom bar; the rest sit under "Khác". */
const MOBILE_MAIN: ViewMode[] = ['tree', 'kin', 'events', 'list'];

const MoreIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
  </svg>
);

const SlidersIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
    <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
  </svg>
);

const NAV_ITEMS: { mode: ViewMode; label: string; shortLabel: string; Icon: React.FC<{ className?: string }> }[] = [
  { mode: 'tree', label: 'Cây gia phả', shortLabel: 'Cây', Icon: UsersIcon },
  { mode: 'kin', label: 'Họ hàng của tôi', shortLabel: 'Họ hàng', Icon: KinIcon },
  { mode: 'list', label: 'Danh sách', shortLabel: 'Danh sách', Icon: ListIcon },
  { mode: 'events', label: 'Sự kiện', shortLabel: 'Sự kiện', Icon: GiftIcon },
  { mode: 'timeline', label: 'Dòng thời gian', shortLabel: 'Thời gian', Icon: ClockIcon },
  { mode: 'map', label: 'Bản đồ', shortLabel: 'Bản đồ', Icon: MapIcon },
  { mode: 'dashboard', label: 'Thống kê', shortLabel: 'Thống kê', Icon: ChartBarIcon },
];

interface AppProps {
  /** The tree to show: this browser's (default), a family on the server, or a share link. */
  source?: TreeSource;
  /** Changes whenever the source is opened again, so this browser's copy is read afresh. */
  loadKey?: string;
  onSwitchSource?: (source: TreeSource) => void;
  /** Opens the family panel at this tab once loaded (link in a proposal email). */
  initialPanelTab?: FamilyTab | null;
}

const LOCAL: TreeSource = { kind: 'local' };

const App: React.FC<AppProps> = ({ source = LOCAL, loadKey = 'default', onSwitchSource = () => {}, initialPanelTab = null }) => {
  const {
    people, places, placeList, rootId, peopleList, isSample, isLoading, loadError,
    addPerson, updatePerson, deletePerson, getPerson, getBranchFounders, findRelationship,
    addPlace, updatePlace, deletePlace, setGraveLocation, loadSampleBurials,
    replaceData, loadSampleData, startEmpty, canReplace,
    undo, canUndo, undoLabel,
    storageError, storageNotice, dismissStorageNotice, readStoredCopy,
    lastBackupAt, markBackedUp, backupReminder, snoozeBackup,
    remoteInfo, draft, draftBase, submitDraft, discardDraft, syncNow, renameRemote, shareInfo,
  } = useFamilyTree(source, loadKey);

  const auth = useAuth();
  const { confirm, notify } = useDialogs();
  const readOnly = source.kind === 'share';
  /** Open tab of the family panel (members, proposals, history…), null when closed. */
  const [panelTab, setPanelTab] = useState<FamilyTab | null>(null);
  const [isProposalOpen, setIsProposalOpen] = useState(false);
  const panelOpened = useRef(false);
  useEffect(() => {
    if (remoteInfo && initialPanelTab && !panelOpened.current) {
      panelOpened.current = true;
      setPanelTab(initialPanelTab);
    }
  }, [remoteInfo, initialPanelTab]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  /** Tab and second person for the profile modal when it opens from the relationship finder. */
  const [detailsTab, setDetailsTab] = useState<'overview' | 'relation'>('overview');
  const [relationTargetId, setRelationTargetId] = useState<string | undefined>(undefined);
  /** Chain of people highlighted on the tree by the relationship finder. */
  const [highlightPath, setHighlightPath] = useState<string[] | null>(null);
  
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [viewingPerson, setViewingPerson] = useState<Person | null>(null);
  const [defaultParentIds, setDefaultParentIds] = useState<{ fatherId?: string; motherId?: string } | undefined>(undefined);
  /** Set while adding the father or mother of someone (from their profile). */
  const [parentOf, setParentOf] = useState<{ child: Person; role: 'father' | 'mother' } | undefined>(undefined);
  /** Set while adding the husband or wife of someone (from their profile). */
  const [spouseOf, setSpouseOf] = useState<Person | undefined>(undefined);
  
  const [searchQuery, setSearchQuery] = useState('');
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  /** Phones: the search box takes over the top bar while open. */
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  /** Phones: the "Khác" sheet with the pages that have no slot in the bottom bar. */
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isDisplayMenuOpen, setIsDisplayMenuOpen] = useState(false);
  const displayMenuRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('tree');
  const [mapFocusPersonId, setMapFocusPersonId] = useState<string | null>(null);
  /** Person whose grave the map should start marking ("Đánh dấu mộ trên bản đồ"). */
  const [mapMarkPersonId, setMapMarkPersonId] = useState<string | null>(null);
  const [displayRootId, setDisplayRootId] = useState(rootId);

  const [displayOptions, setDisplayOptions] = useState({
    showGenerations: true,
    showKinship: true,
    showSpouses: true,
    showAvatars: true,
  });
  const [isDataMenuOpen, setIsDataMenuOpen] = useState(false);
  const dataMenuRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const importKindRef = useRef<'json' | 'gedcom'>('json');
  
  // State for "Find Relationship" feature
  const [isLinkingMode, setIsLinkingMode] = useState(false);
  const [linkingState, setLinkingState] = useState<{ person1: Person | null; person2: Person | null }>({ person1: null, person2: null });
  
  const rootPerson = getPerson(rootId ?? undefined);

  // "Me": who uses this browser, and everyone placed relative to them (xưng hô, side, distance).
  const { meId, setMe, promptDismissed, dismissPrompt } = useMe(people, source.kind === 'remote' ? `family.${source.familyId}` : source.kind === 'share' ? 'share' : undefined);
  const kinship = useMemo(() => (meId ? computeKinship(people, meId) : null), [people, meId]);

  useEffect(() => {
    setDisplayRootId(rootId);
  }, [rootId]);

  // Offline support in the production build; a new deploy is offered, never forced mid-edit.
  useEffect(() => {
    registerServiceWorker((applyUpdate) => notify({
      message: 'Đã có phiên bản mới của ứng dụng.',
      detail: 'Tải lại để dùng bản mới; dữ liệu gia phả vẫn giữ nguyên.',
      tone: 'info',
      sticky: true,
      action: { label: 'Tải lại', onClick: applyUpdate },
    }));
  }, [notify]);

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
            setIsMobileSearchOpen(false);
        }
        if (displayMenuRef.current && !displayMenuRef.current.contains(event.target as Node)) {
            setIsDisplayMenuOpen(false);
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
    setDetailsTab('overview');
    setRelationTargetId(undefined);
    setEditingPerson(null);
    setViewingPerson(null);
    setDefaultParentIds(undefined);
    setParentOf(undefined);
    setSpouseOf(undefined);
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
    const first = linkingState.person1;
    if (!first) {
        setLinkingState({ person1: person, person2: null });
        return;
    }
    if (first.id === person.id) return;
    // Second pick: show both people in the profile's relationship tab.
    setLinkingState({ person1: null, person2: null });
    setIsLinkingMode(false);
    setViewingPerson(first);
    setRelationTargetId(person.id);
    setDetailsTab('relation');
    setIsDetailsOpen(true);
  }, [linkingState.person1]);

  const handleHighlightPath = useCallback((ids: string[]) => {
    setHighlightPath(ids);
    setDisplayRootId(rootId);
    setViewMode('tree');
  }, [rootId]);

  // The profile modal is rendered above the form, so it closes before the form opens.
  const handleEditFromDetails = useCallback((person: Person) => {
    setIsDetailsOpen(false);
    handleOpenEditForm(person);
  }, [handleOpenEditForm]);

  const handleAddChildFromDetails = useCallback((fatherId?: string, motherId?: string) => {
    setIsDetailsOpen(false);
    handleAddChild(fatherId, motherId);
  }, [handleAddChild]);

  const handleAddParent = useCallback((child: Person, role: 'father' | 'mother') => {
    setIsDetailsOpen(false);
    setEditingPerson(null);
    setDefaultParentIds(undefined);
    setParentOf({ child, role });
    setIsFormOpen(true);
  }, []);

  const handleAddSpouse = useCallback((person: Person) => {
    setIsDetailsOpen(false);
    setEditingPerson(null);
    setDefaultParentIds(undefined);
    setSpouseOf(person);
    setIsFormOpen(true);
  }, []);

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
      // A new father or mother: the gender chosen in the form decides which link it fills,
      // and an existing parent is never replaced. One change, so one undo.
      const { linked } = addPerson(personData, parentOf ? { parentOfId: parentOf.child.id } : undefined);
      if (parentOf && !linked) {
        notify({ message: `${parentOf.child.name} đã có ${personData.gender === Gender.Female ? 'mẹ' : 'cha'}; người mới chưa được nối.`, tone: 'info' });
      }
    }
    handleCloseModals();
  }, [addPerson, updatePerson, handleCloseModals, parentOf, notify]);

  const handleUndo = useCallback(() => {
    const label = undo();
    if (label) notify({ message: `Đã hoàn tác: ${label}`, tone: 'success' });
  }, [undo, notify]);

  // Ctrl+Z / ⌘Z undoes the last change, except while typing or with a dialog open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      handleUndo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo]);
  
  const handleDelete = useCallback(async (id: string) => {
    const person = people[id];
    const name = person?.name ?? 'thành viên';
    const ok = await confirm({
      title: `Xoá ${name}?`,
      message: 'Mọi liên kết cha mẹ, vợ chồng, con cái tới người này cũng bị gỡ. Có thể bấm "Hoàn tác" ngay sau khi xoá.',
      confirmText: 'Xoá',
      tone: 'danger',
    });
    if (!ok) return;
    const changeId = deletePerson(id);
    handleCloseModals();
    notify({
      message: `Đã xoá ${name}.`,
      tone: 'success',
      action: changeId !== null ? {
        label: 'Hoàn tác',
        onClick: () => notify(undo(changeId)
          ? { message: `Đã khôi phục ${name}.`, tone: 'success' }
          : { message: 'Không hoàn tác được', detail: 'Gia phả đã thay đổi sau khi xoá; dùng nút ↶ để hoàn tác lần lượt.', tone: 'error' }),
      } : undefined,
    });
  }, [people, confirm, notify, deletePerson, undo, handleCloseModals]);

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
    downloadFile(exportToGedcom(people, places), `gia_pha_${today()}.ged`, 'text/plain;charset=utf-8');
  }, [people, places]);

  const handleBackup = useCallback(() => {
    setIsDataMenuOpen(false);
    downloadFile(createBackup({ people, places, rootId, ...(isSample ? { isSample } : {}) }), `gia_pha_sao_luu_${today()}.json`, 'application/json;charset=utf-8');
    markBackedUp();
  }, [people, places, rootId, isSample, markBackedUp]);

  const handleDownloadStoredCopy = useCallback(async (key: string) => {
    const raw = await readStoredCopy(key);
    if (raw === null) {
      notify({ message: 'Không còn bản gốc trong trình duyệt.', tone: 'error' });
      return;
    }
    downloadFile(raw, `gia_pha_ban_goc_${today()}.json`, 'application/json;charset=utf-8');
  }, [readStoredCopy, notify]);

  const handleLeaveSample = useCallback(async () => {
    const ok = await confirm({
      title: 'Bắt đầu gia phả của bạn?',
      message: `Gia phả mẫu (${peopleList.length} thành viên) sẽ bị xoá, kể cả những gì bạn đã sửa trên đó.`,
      confirmText: 'Xoá mẫu, bắt đầu',
      tone: 'danger',
    });
    if (!ok) return;
    startEmpty();
    handleCloseModals();
    setViewMode('tree');
  }, [confirm, peopleList.length, startEmpty, handleCloseModals]);

  const handleMarkGrave = useCallback((person: Person) => {
    handleCloseModals();
    setMapFocusPersonId(null);
    setMapMarkPersonId(person.id);
    setViewMode('map');
  }, [handleCloseModals]);

  const handleShowOnMap = useCallback((person: Person) => {
    handleCloseModals();
    setMapMarkPersonId(null);
    setMapFocusPersonId(person.id);
    setViewMode('map');
  }, [handleCloseModals]);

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
      // Nothing to lose while the tree is empty.
      const ok = peopleList.length === 0 || await confirm({
        title: `Nhập ${count} thành viên từ "${file.name}"?`,
        message: isSample
          ? `Gia phả mẫu (${peopleList.length} thành viên) sẽ được thay bằng dữ liệu trong tệp.`
          : source.kind === 'remote'
            ? `Toàn bộ gia phả trên máy chủ (${peopleList.length} thành viên) sẽ bị thay thế cho mọi thành viên. Việc này được ghi vào nhật ký và hoàn tác được ở đó.`
            : `Toàn bộ dữ liệu hiện tại (${peopleList.length} thành viên) sẽ bị thay thế. Nên tải bản sao lưu trước khi tiếp tục.`,
        confirmText: 'Thay thế dữ liệu',
        tone: 'danger',
      });
      if (!ok) return;
      replaceData({ people: result.people, places: result.places, rootId: result.rootId, ...('isSample' in result && result.isSample ? { isSample: true } : {}) });
      handleCloseModals();
      setViewMode('tree');
      notify(result.warnings.length > 0
        ? { message: `Đã nhập ${count} thành viên, có ${result.warnings.length} cảnh báo`, detail: result.warnings.slice(0, 6).join('\n'), tone: 'info' }
        : { message: `Đã nhập ${count} thành viên.`, tone: 'success' });
    } catch (error) {
      console.error('Import failed:', error);
      notify({ message: 'Không thể nhập tệp', detail: error instanceof Error ? error.message : String(error), tone: 'error' });
    }
  }, [peopleList.length, isSample, replaceData, handleCloseModals, confirm, notify, source.kind]);

  useEffect(() => {
    if (isMobileSearchOpen) searchInputRef.current?.focus();
  }, [isMobileSearchOpen]);

  const closeSearch = () => {
    setSearchQuery('');
    setIsMobileSearchOpen(false);
  };

  /** Switches page; leaving the tree also ends the "pick two people" relationship mode. */
  const goToView = (mode: ViewMode) => {
    setIsMoreOpen(false);
    if (mode === 'map') { setMapFocusPersonId(null); setMapMarkPersonId(null); }
    if (mode !== 'tree' && isLinkingMode) cancelLinking();
    setViewMode(mode);
  };

  const branchFounders = getBranchFounders();
  const generations = useMemo(() => getGenerations(people, rootId), [people, rootId]);
  const generationCount = generations.size > 0 ? Math.max(...generations.values()) : 0;
  const familyRoles = useMemo(() => computeFamilyRoles(people, rootId), [people, rootId]);

  const handlePrintBook = useCallback(async () => {
    setIsDataMenuOpen(false);
    // Loaded on first use, like the tree picture.
    const [{ buildFamilyBook }, { printHtml }] = await Promise.all([import('./utils/familyBook'), import('./utils/print')]);
    printHtml(buildFamilyBook({ people, places, rootId }, familyRoles));
  }, [people, places, rootId, familyRoles]);
  const treeBoxRef = useRef<HTMLDivElement>(null);
  const [treeTop, setTreeTop] = useState<number | null>(null);
  const hasPeople = peopleList.length > 0;
  useLayoutEffect(() => {
    const el = treeBoxRef.current;
    if (!el) return;
    const measure = () => setTreeTop(Math.round(el.getBoundingClientRect().top + window.scrollY));
    measure();
    // Banners and toolbar rows come and go above the tree; re-measure when the page changes size.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [viewMode, hasPeople, isLoading, displayRootId]);

  // At most one tip at a time, so the tree stays in view on a phone.
  const showMePrompt = !meId && !promptDismissed && peopleList.length >= 3 && viewMode === 'tree';
  const tip: 'backup' | 'sample' | 'me' | null = backupReminder && !storageError ? 'backup' : isSample ? 'sample' : showMePrompt ? 'me' : null;
  const activeMoreItem = MOBILE_MAIN.includes(viewMode) ? null : NAV_ITEMS.find(item => item.mode === viewMode) ?? null;

  const isCustomRoot = displayRootId && displayRootId !== rootId && !branchFounders.some(f => f.id === displayRootId);
  const customRootPerson = isCustomRoot ? getPerson(displayRootId) : null;


  return (
    <ReadOnlyContext.Provider value={readOnly}>
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      {/* Top bar: brand, sections, search, data menu, add. */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="relative h-14 md:h-16 px-3 md:px-6 flex items-center gap-1.5 md:gap-3">
          <button onClick={() => setViewMode('tree')} className="flex items-center gap-2.5 shrink-0 group" title="Về cây gia phả">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white flex items-center justify-center shadow-sm shadow-teal-900/15 group-hover:shadow-md transition">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="5" r="2.3" /><circle cx="6.5" cy="18" r="2.3" /><circle cx="17.5" cy="18" r="2.3" />
                <path d="M12 7.3V12m0 0H6.5v3.7M12 12h5.5v3.7" />
              </svg>
            </span>
            <span className="hidden 2xl:block text-left leading-tight">
              <span className="block font-bold tracking-tight text-slate-900">Gia phả</span>
              <span className="block text-xs text-slate-500 max-w-[10rem] truncate">{rootPerson ? `Dòng họ ${rootPerson.name}` : 'Dòng họ'}</span>
            </span>
          </button>

          {hasPeople && <nav className="hidden md:flex items-center gap-0.5 bg-slate-100/90 border border-slate-200/60 rounded-xl p-1 ml-1" aria-label="Các trang">
            {NAV_ITEMS.map(({ mode, label, shortLabel, Icon }) => (
              <button
                key={mode}
                onClick={() => goToView(mode)}
                aria-current={viewMode === mode ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-2.5 xl:px-2.5 2xl:px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${viewMode === mode ? 'bg-white text-teal-700 shadow-xs ring-1 ring-slate-200/70' : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'}`}
                title={label}
                aria-label={label}
              >
                <Icon className="w-4.5 h-4.5" />
                {/* Short names from 1280 px, full names where there is room for seven of them. */}
                <span className="hidden xl:inline 2xl:hidden">{shortLabel}</span>
                <span className="hidden 2xl:inline">{label}</span>
              </button>
            ))}
          </nav>}

          <div className="flex-1" />

          {hasPeople && (
          <div
            className={isMobileSearchOpen ? 'absolute inset-0 z-40 bg-white flex items-center gap-2 px-3' : 'relative hidden sm:block'}
            ref={searchContainerRef}
          >
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <SearchIcon className="h-4 w-4 text-gray-400" />
              </div>
              <input
                ref={searchInputRef}
                type="search"
                placeholder={`Tìm trong ${peopleList.length} người…`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') closeSearch(); }}
                className={`${isMobileSearchOpen ? 'w-full' : 'w-48 focus:w-64 md:focus:w-72'} pl-9 pr-3 py-2 text-sm rounded-xl bg-slate-100/90 border border-transparent focus:bg-white focus:border-teal-500 focus:outline-hidden focus:ring-3 focus:ring-teal-500/20 transition-all`}
                aria-label="Tìm thành viên"
              />
            </div>
            {isMobileSearchOpen && (
              <button onClick={closeSearch} className="px-2 py-2 text-sm font-semibold text-gray-600 rounded-lg hover:bg-gray-100">Đóng</button>
            )}
            {searchQuery && (
              <div className={`absolute mt-2 rounded-xl bg-white shadow-xl border z-40 max-h-80 overflow-auto modal-panel-in ${isMobileSearchOpen ? 'left-3 right-3 top-full' : 'right-0 w-[min(90vw,22rem)]'}`}>
                <ul className="py-1">
                  {searchResults.length > 0 ? (
                    searchResults.slice(0, 12).map(person => (
                      <li key={person.id}>
                        <button
                          onClick={() => { handleNodeClick(person); closeSearch(); }}
                          className="w-full px-3 py-2 text-sm text-left hover:bg-teal-50/70 flex items-center gap-3 transition-colors"
                        >
                          <PersonAvatar person={person} size="sm" />
                          <span className="min-w-0">
                            <span className="block font-semibold text-gray-900 truncate">{person.name}</span>
                            <span className="block text-xs text-gray-500">
                              {person.id === meId ? <b className="text-emerald-700">Bạn · </b> : kinship?.get(person.id)?.call && <b className="text-violet-700">{kinship.get(person.id)!.call} · </b>}
                              {lifeYears(person)}{person.branch && ` · ${person.branch}`}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className="px-4 py-3 text-sm text-gray-500">Không tìm thấy ai.</li>
                  )}
                </ul>
              </div>
            )}
          </div>
          )}
          {hasPeople && (
            <button
              onClick={() => setIsMobileSearchOpen(true)}
              className="sm:hidden p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition"
              aria-label="Tìm thành viên"
              title="Tìm thành viên"
            >
              <SearchIcon className="w-5 h-5" />
            </button>
          )}

          <button
            onClick={handleUndo}
            disabled={!canUndo}
            className="p-2 md:p-2.5 rounded-xl text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent transition"
            title={undoLabel ? `Hoàn tác: ${undoLabel} (Ctrl+Z)` : 'Chưa có thay đổi để hoàn tác'}
            aria-label={undoLabel ? `Hoàn tác: ${undoLabel}` : 'Hoàn tác'}
          >
            <UndoIcon className="w-5 h-5" />
          </button>

          <div className="relative" ref={dataMenuRef}>
            <button
              onClick={() => setIsDataMenuOpen(prev => !prev)}
              className={`p-2 md:p-2.5 rounded-xl transition ${isDataMenuOpen ? 'bg-gray-200 text-gray-900' : 'text-gray-600 hover:bg-gray-100'}`}
              title="Sao lưu, khôi phục, nhập/xuất dữ liệu"
              aria-label="Dữ liệu"
              aria-haspopup="menu"
              aria-expanded={isDataMenuOpen}
            >
              <DownloadIcon className="w-5 h-5" />
            </button>
            {isDataMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl shadow-xl bg-white border z-40 p-1.5 modal-panel-in" role="menu">
                <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wide">Sao lưu</p>
                <button role="menuitem" onClick={handleBackup} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-gray-100">
                  <span className="block font-semibold text-gray-800">Tải bản sao lưu</span>
                  <span className="block text-xs text-gray-500">
                    Tệp .json chứa toàn bộ gia phả · {lastBackupAt ? `lần gần nhất ${lastBackupAt.toLocaleDateString('vi-VN')}` : 'chưa sao lưu lần nào'}
                  </span>
                </button>
                {canReplace && (
                  <button role="menuitem" onClick={() => handleChooseImport('json')} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-gray-100">
                    <span className="block font-semibold text-gray-800">Khôi phục từ bản sao lưu…</span>
                    <span className="block text-xs text-gray-500">{source.kind === 'remote' ? 'Thay cả gia phả trên máy chủ (quản trị viên)' : 'Thay thế dữ liệu hiện tại'}</span>
                  </button>
                )}
                <p className="px-3 pt-3 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wide border-t mt-1">In ấn</p>
                <button role="menuitem" onClick={handlePrintBook} className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-gray-100">
                  <span className="block font-semibold text-gray-800">In sổ gia phả…</span>
                  <span className="block text-xs text-gray-500">Từng đời, ngày giỗ, vợ chồng, con cái, mộ phần · lưu được PDF</span>
                </button>
                <p className="px-3 pt-3 pb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wide border-t mt-1">GEDCOM · phần mềm gia phả khác</p>
                <button role="menuitem" onClick={handleExportGedcom} className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-gray-800 hover:bg-gray-100">Xuất tệp GEDCOM (.ged)</button>
                {canReplace && <button role="menuitem" onClick={() => handleChooseImport('gedcom')} className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-gray-800 hover:bg-gray-100">Nhập từ tệp GEDCOM…</button>}
              </div>
            )}
            <input ref={importInputRef} type="file" className="hidden" onChange={handleImportFile} aria-hidden="true" tabIndex={-1} />
          </div>

          {auth.status === 'ready' && (
            <AccountMenu
              source={source}
              onSwitchSource={onSwitchSource}
              localData={source.kind === 'local' ? { people, places, rootId, isSample } : null}
              suggestedName={rootPerson ? `Gia phả dòng họ ${rootPerson.name}` : 'Gia phả dòng họ'}
            />
          )}

          {!readOnly && (
            <button
              onClick={handleOpenAddForm}
              className="bg-teal-600 text-white font-semibold p-2 md:p-2.5 lg:px-4 lg:py-2 rounded-xl shadow-xs shadow-teal-900/10 hover:bg-teal-700 active:scale-[0.98] transition flex items-center gap-1.5 whitespace-nowrap"
              title="Thêm thành viên"
            >
              <PlusIcon className="w-5 h-5" />
              <span className="hidden lg:inline text-sm">Thêm thành viên</span>
            </button>
          )}
        </div>
      </header>

      {/* Bottom navigation on phones: four pages, the rest under "Khác" ("Thêm" would read as "add"). */}
      {hasPeople && (
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]" aria-label="Các trang">
        {NAV_ITEMS.filter(item => MOBILE_MAIN.includes(item.mode)).map(({ mode, shortLabel, Icon }) => (
          <button
            key={mode}
            onClick={() => goToView(mode)}
            aria-current={viewMode === mode ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold whitespace-nowrap ${viewMode === mode ? 'text-teal-700' : 'text-slate-500'}`}
          >
            <span className={`px-3.5 py-1 rounded-full transition-colors ${viewMode === mode ? 'bg-teal-50' : ''}`}><Icon className="w-5 h-5" /></span>
            {shortLabel}
          </button>
        ))}
        <button
          onClick={() => setIsMoreOpen(prev => !prev)}
          aria-expanded={isMoreOpen}
          aria-haspopup="menu"
          aria-current={activeMoreItem ? 'page' : undefined}
          className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold whitespace-nowrap ${activeMoreItem || isMoreOpen ? 'text-teal-700' : 'text-slate-500'}`}
        >
          <span className={`px-3.5 py-1 rounded-full transition-colors ${activeMoreItem ? 'bg-teal-50' : ''}`}>
            {activeMoreItem ? <activeMoreItem.Icon className="w-5 h-5" /> : <MoreIcon className="w-5 h-5" />}
          </span>
          {activeMoreItem ? activeMoreItem.shortLabel : 'Khác'}
        </button>
      </nav>
      )}
      {isMoreOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-20 bg-black/20 modal-backdrop-in" onClick={() => setIsMoreOpen(false)} aria-hidden="true" />
          <div className="md:hidden fixed right-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 w-60 bg-white rounded-2xl shadow-xl border p-1.5 modal-panel-in" role="menu" aria-label="Các trang khác">
            {NAV_ITEMS.filter(item => !MOBILE_MAIN.includes(item.mode)).map(({ mode, label, Icon }) => (
              <button
                key={mode}
                role="menuitem"
                onClick={() => goToView(mode)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold ${viewMode === mode ? 'bg-teal-50 text-teal-700' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                <Icon className="w-5 h-5" />
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="px-3 pt-4 pb-24 md:px-8 md:py-5">
        <div className="max-w-full mx-auto">
          {/* The welcome screen has its own heading while the tree is empty. */}
          {peopleList.length > 0 && (
            <header className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900">
                {rootPerson ? `Gia phả dòng họ ${rootPerson.name}` : 'Gia phả dòng họ'}
              </h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-white border border-slate-200/80 px-2.5 py-0.5 rounded-full">
                {peopleList.length} thành viên · {generationCount} đời{branchFounders.length > 0 && ` · ${branchFounders.length} chi`}
              </span>
            </header>
          )}

          {remoteInfo && (
            <div className="mb-3.5 flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-900 border border-teal-200/80 font-semibold max-w-full">
                <span aria-hidden="true">☁</span>
                <span className="truncate">{remoteInfo.name}</span>
                <span className="font-normal text-teal-700 whitespace-nowrap">· {describeMembership(remoteInfo.membership)}</span>
              </span>
              <button onClick={() => setPanelTab('members')} className="px-3 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 transition">Thành viên</button>
              <button onClick={() => setPanelTab('proposals')} className="px-3 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 transition">
                Đề xuất
                {remoteInfo.pendingProposals > 0 && remoteInfo.membership.role !== 'viewer' && <span className="ml-1.5 px-1.5 rounded-full bg-amber-500 text-white text-xs">{remoteInfo.pendingProposals}</span>}
              </button>
              <button onClick={() => setPanelTab('history')} className="px-3 py-1 rounded-full border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 transition">Nhật ký</button>
              {remoteInfo.membership.role === 'viewer' && <span className="text-xs text-slate-500">Bạn có quyền xem; thay đổi sẽ được gửi thành đề xuất để duyệt.</span>}
            </div>
          )}

          {storageError && (
            <Banner tone="red" role="alert" primary={{ label: 'Tải bản sao lưu', onClick: handleBackup }}>
              <b>{storageError}</b>
            </Banner>
          )}

          {storageNotice && (
            <Banner
              tone={storageNotice.tone === 'error' ? 'red' : 'amber'}
              role="alert"
              primary={storageNotice.rawKey ? { label: 'Tải bản gốc', onClick: () => handleDownloadStoredCopy(storageNotice.rawKey!) } : undefined}
              secondary={storageNotice.tone === 'warning' ? { label: 'Ẩn', onClick: dismissStorageNotice } : undefined}
            >
              <b>{storageNotice.message}</b>
            </Banner>
          )}

          {shareInfo && (
            <Banner tone="sky" primary={{ label: 'Mở gia phả của tôi', onClick: () => onSwitchSource({ kind: 'local' }) }}>
              <b>Đang xem "{shareInfo.name}" qua link chia sẻ.</b> Chỉ xem được; số điện thoại, địa chỉ và ngày sinh chi tiết của người còn sống được ẩn.
            </Banner>
          )}

          {draft && draftBase && (
            <Banner
              tone="amber"
              role="status"
              primary={{ label: 'Xem và gửi', onClick: () => setIsProposalOpen(true) }}
              secondary={{
                label: 'Bỏ',
                onClick: async () => {
                  if (await confirm({ title: 'Bỏ các thay đổi chưa gửi?', message: 'Những thay đổi trong đề xuất sẽ mất.', confirmText: 'Bỏ thay đổi', tone: 'danger' })) discardDraft();
                },
              }}
            >
              <b>Đề xuất chưa gửi:</b> {summarizeChanges(draftBase, draft)}. Những thay đổi này mới chỉ hiện trên máy bạn, cho tới khi được duyệt.
            </Banner>
          )}

          {tip === 'backup' && (
            <Banner tone="amber" primary={{ label: 'Tải bản sao lưu', onClick: handleBackup }} secondary={{ label: 'Để sau', onClick: snoozeBackup }}>
              <b>{lastBackupAt ? 'Đã hơn 30 ngày chưa sao lưu.' : 'Chưa có bản sao lưu nào.'}</b>{' '}
              Gia phả chỉ nằm trong trình duyệt này; xoá dữ liệu duyệt web hay hỏng máy là mất hết.
            </Banner>
          )}

          {tip === 'sample' && (
            <Banner tone="indigo" primary={{ label: 'Bắt đầu gia phả của tôi', onClick: handleLeaveSample }}>
              <b>Đang xem gia phả mẫu.</b> Cứ sửa, xoá thoải mái để thử tính năng.
            </Banner>
          )}

          {tip === 'me' && (
            <Banner tone="violet" primary={{ label: 'Chọn tôi là…', onClick: () => goToView('kin') }} secondary={{ label: 'Để sau', onClick: dismissPrompt }}>
              <b>★ Bạn là ai trong gia phả?</b> Chọn chính mình để biết bạn gọi từng người là gì.
            </Banner>
          )}

          {viewMode === 'tree' && peopleList.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-white rounded-xl shadow-2xs border border-slate-200/90 p-1 w-full md:w-auto max-w-full overflow-x-auto no-scrollbar md:flex-wrap" role="tablist" aria-label="Nhánh đang xem">
                <button
                  onClick={() => setDisplayRootId(rootId)}
                  className={`px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${displayRootId === rootId ? 'bg-teal-600 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-100'}`}
                >
                  Toàn bộ
                </button>
                {branchFounders.map(founder => (
                  <button
                    key={founder.id}
                    onClick={() => setDisplayRootId(founder.id)}
                    title={`${founder.branch}: nhánh của ${founder.name}`}
                    className={`px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${displayRootId === founder.id ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-100'}`}
                  >
                    {founder.branch}
                    <span className={`ml-1 font-normal ${displayRootId === founder.id ? 'text-indigo-100' : 'text-slate-400'}`}>· {founder.name}</span>
                  </button>
                ))}
                {customRootPerson && (
                  <span className="flex items-center gap-1 pl-3 pr-1 py-1 text-sm font-semibold rounded-lg bg-teal-700 text-white">
                    <SubtreeIcon className="w-4 h-4" />
                    Nhánh: {customRootPerson.name}
                    <button onClick={() => setDisplayRootId(rootId)} className="ml-1 px-1.5 rounded hover:bg-teal-800" aria-label="Bỏ xem nhánh">✕</button>
                  </span>
                )}
              </div>
              <button
                onClick={isLinkingMode ? cancelLinking : handleStartLinking}
                className={`ml-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold border shadow-2xs transition ${isLinkingMode ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700' : 'bg-white text-indigo-700 border-indigo-200/90 hover:bg-indigo-50/70'}`}
                title="Bấm lần lượt 2 người trên cây để xem cách xưng hô và đường liên hệ"
              >
                <LinkIcon className="w-4 h-4" />
                {isLinkingMode ? 'Hủy chọn' : 'Xác định quan hệ'}
              </button>
              <div className="relative" ref={displayMenuRef}>
                <button
                  onClick={() => setIsDisplayMenuOpen(prev => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={isDisplayMenuOpen}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold border shadow-2xs transition ${isDisplayMenuOpen ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200/90 text-slate-700 hover:bg-slate-50'}`}
                  title="Chọn thông tin hiện trên thẻ"
                >
                  <SlidersIcon className="w-4 h-4" />
                  Hiển thị
                </button>
                {isDisplayMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl shadow-xl shadow-slate-900/10 bg-white border border-slate-200/90 z-40 p-1.5 modal-panel-in" role="menu" aria-label="Tuỳ chọn hiển thị">
                    <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Hiện trên cây</p>
                    {([['showSpouses', 'Vợ/chồng'], ['showAvatars', 'Ảnh đại diện'], ['showGenerations', 'Số đời'], ...(meId ? [['showKinship', 'Cách xưng hô']] as const : [])] as const).map(([key, label]) => (
                      <label key={key} role="menuitemcheckbox" aria-checked={displayOptions[key]} className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100 cursor-pointer">
                        <input type="checkbox" checked={displayOptions[key]} onChange={() => handleDisplayOptionChange(key)} className="w-4 h-4 accent-teal-600" />
                        {label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <main className="w-full">
              {loadError ? (
                  <div className="max-w-lg mx-auto my-16 bg-white border rounded-2xl shadow-sm p-6 text-center space-y-4" role="alert">
                      <p className="text-lg font-bold text-gray-900">
                        {loadError.code === 'unauthenticated' ? 'Hãy đăng nhập để mở gia phả này'
                          : loadError.code === 'not_found' ? (source.kind === 'share' ? 'Link chia sẻ không còn dùng được' : 'Không mở được gia phả này')
                            : 'Không mở được gia phả'}
                      </p>
                      <p className="text-sm text-gray-600">
                        {loadError.code === 'not_found' && source.kind === 'remote' ? 'Có thể bạn không còn là thành viên, hoặc gia phả đã bị xoá.' : loadError.message}
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        {loadError.code === 'unauthenticated' && auth.status === 'ready' && (
                          <button onClick={() => auth.openSignIn()} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg">Đăng nhập</button>
                        )}
                        {loadError.code !== 'unauthenticated' && loadError.code !== 'not_found' && (
                          <button onClick={() => onSwitchSource(source)} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg">Thử lại</button>
                        )}
                        <button onClick={() => onSwitchSource({ kind: 'local' })} className="bg-white border hover:bg-gray-50 font-bold py-2 px-4 rounded-lg">Mở gia phả trên máy này</button>
                      </div>
                  </div>
              ) : isLoading ? (
                  <div className="py-24 text-center text-gray-500" role="status">Đang mở gia phả…</div>
              ) : peopleList.length === 0 ? (
                  <WelcomeScreen
                      onCreate={handleOpenAddForm}
                      onRestore={canReplace ? () => handleChooseImport('json') : undefined}
                      onImportGedcom={canReplace ? () => handleChooseImport('gedcom') : undefined}
                      onLoadSample={canReplace ? loadSampleData : undefined}
                      onServer={source.kind === 'remote'}
                      onSignIn={source.kind === 'local' && auth.status === 'ready' && !auth.user ? () => auth.openSignIn() : undefined}
                  />
              ) : <>
              {viewMode === 'tree' && (
                displayRootId ? (
                   // Fills the rest of the screen under the toolbar; banners float over the canvas.
                   <div
                     ref={treeBoxRef}
                     className="relative w-full h-[calc(100dvh-330px)] md:h-[calc(100vh-200px)] min-h-[420px] rounded-xl border shadow-sm overflow-hidden [--tree-gap:5.25rem] md:[--tree-gap:1.25rem]"
                     style={treeTop !== null ? { height: `calc(100dvh - ${treeTop}px - var(--tree-gap))` } : undefined}
                   >
                        {(isLinkingMode || (highlightPath && highlightPath.length > 1)) && (
                          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 max-w-[90%] bg-purple-50/95 border border-purple-300 text-purple-900 px-4 py-2 rounded-full shadow-md flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
                            {isLinkingMode ? (
                              <>
                                <span>{linkingState.person1 ? <>Đã chọn <b>{linkingState.person1.name}</b> — bấm người thứ hai</> : 'Xác định quan hệ: bấm vào người thứ nhất'}</span>
                                <button onClick={cancelLinking} className="font-semibold underline">Hủy</button>
                              </>
                            ) : (
                              <>
                                <span>Đường liên hệ <b>{people[highlightPath![0]]?.name}</b> ↔ <b>{people[highlightPath![highlightPath!.length - 1]]?.name}</b> ({highlightPath!.length - 1} bước)</span>
                                <button onClick={() => setHighlightPath(null)} className="font-semibold underline">Bỏ tô sáng</button>
                              </>
                            )}
                          </div>
                        )}
                        <ReactFlowFamilyTree
                            rootId={displayRootId}
                            people={people}
                            onNodeClick={handleNodeClick}
                            onEdit={handleOpenEditForm}
                            onDelete={handleDelete}
                            onAddChild={handleAddChild}
                            onSetRoot={handleSetDisplayRoot}
                            displayOptions={displayOptions}
                            isLinkingActive={isLinkingMode}
                            selectedLinkingId={linkingState.person1?.id}
                            highlightPath={highlightPath ?? undefined}
                            rootGeneration={generations.get(displayRootId) ?? 1}
                            roles={familyRoles}
                            meId={meId}
                            kinship={displayOptions.showKinship ? kinship : null}
                        />
                   </div>
                ) : null
              )}
              {viewMode === 'list' && (
                  <ListView
                      peopleList={peopleList}
                      getPerson={getPerson}
                      onView={handleNodeClick}
                      onEdit={handleOpenEditForm}
                      onDelete={handleDelete}
                      roles={familyRoles}
                      generations={generations}
                      meId={meId}
                      kinship={kinship}
                  />
              )}
              {viewMode === 'kin' && (
                  <KinView
                      people={people}
                      peopleList={peopleList}
                      meId={meId}
                      kinship={kinship}
                      onSetMe={setMe}
                      onViewPerson={handleNodeClick}
                      onHighlightPath={handleHighlightPath}
                      findRelationship={findRelationship}
                  />
              )}
               {viewMode === 'events' && (
                  <UpcomingEventsView
                      peopleList={peopleList}
                      getPerson={getPerson}
                      onViewPerson={handleNodeClick}
                      places={places}
                      meId={meId}
                      kinship={kinship}
                  />
              )}
              {viewMode === 'timeline' && (
                  <TimelineView
                      peopleList={peopleList}
                      people={people}
                      onViewPerson={handleNodeClick}
                      findRelationship={findRelationship}
                  />
              )}
              {viewMode === 'dashboard' && (
                  <DashboardView
                      peopleList={peopleList}
                      getPerson={getPerson}
                      onViewPerson={handleNodeClick}
                      rootId={rootId}
                      generations={generations}
                      places={places}
                      roles={familyRoles}
                  />
              )}
              {viewMode === 'map' && (
                  <Suspense fallback={<div className="h-[75vh] rounded-lg bg-white shadow-md flex items-center justify-center text-gray-500">Đang tải bản đồ…</div>}>
                      <MapView
                          peopleList={peopleList}
                          places={places}
                          placeList={placeList}
                          getPerson={getPerson}
                          onViewPerson={handleNodeClick}
                          onEditPerson={handleOpenEditForm}
                          onAddPlace={addPlace}
                          onUpdatePlace={updatePlace}
                          onDeletePlace={deletePlace}
                          focusPersonId={mapFocusPersonId}
                          markPersonId={mapMarkPersonId}
                          onSetGraveLocation={setGraveLocation}
                          onLoadSampleBurials={loadSampleBurials}
                      />
                  </Suspense>
              )}
              </>}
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
        parentOf={parentOf}
        spouseOf={spouseOf}
        places={places}
        onAddPlace={addPlace}
      />

      <MemberDetailsModal
        isOpen={isDetailsOpen}
        onClose={handleCloseModals}
        // Look the person up again so the modal shows edits made while it was open.
        person={viewingPerson ? people[viewingPerson.id] ?? null : null}
        people={people}
        places={places}
        rootId={rootId}
        getPerson={getPerson}
        findRelationship={findRelationship}
        onEdit={handleEditFromDetails}
        onAddChild={handleAddChildFromDetails}
        onAddParent={handleAddParent}
        onAddSpouse={handleAddSpouse}
        onSetRoot={handleSetDisplayRoot}
        onShowOnMap={handleShowOnMap}
        onMarkGrave={handleMarkGrave}
        roles={familyRoles}
        onHighlightPath={handleHighlightPath}
        initialTab={detailsTab}
        initialRelationTargetId={relationTargetId}
        meId={meId}
        kinship={kinship}
        onSetMe={setMe}
      />

      <Suspense fallback={null}>
      {remoteInfo && panelTab && (
        <FamilyPanel
          open
          onClose={() => setPanelTab(null)}
          info={remoteInfo}
          data={{ people, places, rootId }}
          initialTab={panelTab}
          onSynced={syncNow}
          onRenamed={renameRemote}
          onLeft={() => { setPanelTab(null); onSwitchSource({ kind: 'local' }); }}
        />
      )}

      {draft && draftBase && (
        <ProposalDialog
          open={isProposalOpen}
          draft={draft}
          base={draftBase}
          onSubmit={submitDraft}
          onDiscard={discardDraft}
          onClose={() => setIsProposalOpen(false)}
        />
      )}
      </Suspense>
    </div>
    </ReadOnlyContext.Provider>
  );
};

export default App;