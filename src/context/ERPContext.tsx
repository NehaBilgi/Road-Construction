import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  WorkType,
  UserRole,
  User,
  Project,
  Site,
  RoadSection,
  BuildingFloor,
  MaterialItem,
  StockLedgerEntry,
  MaterialConsumptionRecord,
  VehicleTrip,
  MachineryRecord,
  MachineryLog,
  DieselLog,
  Worker,
  AttendanceRecord,
  LabourPaymentSheet,
  DailyRoadProduction,
  DailyBuildingProduction,
  BOQItem,
  MeasurementBookEntry,
  BBSItem,
  AuditLogEntry,
  ERPNotification,
  ApprovalStatus,
  SiteMatrixSheet,
  SiteMatrixRow,
  SiteExpenseRecord
} from '../types/erp';
import {
  INITIAL_PROJECTS,
  INITIAL_ROAD_SECTIONS,
  INITIAL_BUILDING_FLOORS,
  INITIAL_MATERIALS,
  INITIAL_STOCK_LEDGER,
  INITIAL_CONSUMPTION_RECORDS,
  INITIAL_VEHICLE_TRIPS,
  INITIAL_MACHINERY_LOGS,
  INITIAL_DIESEL_LOGS,
  INITIAL_WORKERS,
  INITIAL_ATTENDANCE,
  INITIAL_ROAD_PRODUCTION,
  INITIAL_BUILDING_PRODUCTION,
  INITIAL_BOQ,
  INITIAL_MEASUREMENTS,
  INITIAL_BBS,
  INITIAL_NOTIFICATIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_SITE_SHEETS,
  INITIAL_SITE_EXPENSES,
  INITIAL_HAULAGE_TRIPS,
  INITIAL_DIESEL_LOGS_SAMPLE,
  INITIAL_SITE_EXPENSES_SAMPLE
} from '../data/initialData';
import { CLOUD_SYNC_EVENT, markNextSaveAsReplace } from '../lib/cloudStorage';

export type AllowedModuleScope = 'ROAD_ONLY' | 'BUILDING_ONLY' | 'BOTH_ROAD_AND_BUILDING';
export type AppDomainType = 'ROAD' | 'BUILDING' | 'BOTH';

export interface ManagedUser extends User {
  username: string;
  password?: string;
  fullName?: string;
  department?: string;
  phone?: string;
  allowedScope?: AllowedModuleScope;
  status: 'Active' | 'Inactive' | 'ACTIVE' | 'INACTIVE';
}

const STORAGE_USERS_KEY = 'PAVETRACK_AUTHORIZED_PERSONNEL_V2';
const LEGACY_USERS_KEY = 'CONSTRUCTION_PRO_ERP_STORAGE_V7_USER_ACCOUNTS';
const STORAGE_SESSION_KEY = 'PAVETRACK_ACTIVE_SESSION_V2';

// Change username/password here if you want a different default admin account
const DEFAULT_MANAGED_USERS: ManagedUser[] = [
  {
    id: 'usr-1',
    fullName: 'Habibulla Bilgi',
    name: 'Habibulla Bilgi',
    username: 'admin',
    password: 'Password@123',
    email: 'habibullabilgiabu@gmail.com',
    role: 'SUPER_ADMIN' as any,
    allowedScope: 'BOTH_ROAD_AND_BUILDING',
    department: 'Operations',
    status: 'Active'
  }
];

export interface AddRoadSiteInput {
  projectId?: string;
  siteName: string;
  siteCode?: string;
  location: string;
  supervisor: string;
  startChainageKm?: number;
  endChainageKm?: number;
  carriagewayWidthMeters?: number;
  carriagewayType?: string;
  vehicles?: string[];
  projectType?: 'ROAD' | 'BUILDING';
  category?: 'ROAD' | 'BUILDING' | string;
  buildingFloors?: string;
}

interface ERPContextType {
  isAuthenticated: boolean;
  login: (username: string, password?: string) => { success: boolean; message?: string; user?: ManagedUser };
  logout: () => void;
  currentUser: User & { allowedScope?: AllowedModuleScope; fullName?: string; username?: string };
  setCurrentUser: (user: User & { allowedScope?: AllowedModuleScope; fullName?: string; username?: string }) => void;
  userRole: UserRole | string;
  setUserRole: (role: UserRole | string) => void;

  appDomain: AppDomainType;
  setAppDomain: (domain: AppDomainType) => void;

  usersList: ManagedUser[];
  addManagedUser: (user: Omit<ManagedUser, 'id'> & { id?: string }) => void;
  updateManagedUser: (id: string, user: Partial<ManagedUser>) => void;
  deleteManagedUser: (id: string) => void;

  workType: WorkType | null;
  setWorkType: (type: WorkType | null) => void;

  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  selectedSiteId: string;
  setSelectedSiteId: (id: string) => void;
  currentProject: Project | undefined;
  currentSite: Site | undefined;

  projects: Project[];
  addProject: (proj: Partial<Project>) => Project;
  updateProject: (id: string, proj: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  addSiteToProject: (projectId: string, siteName: string, location: string, supervisor: string) => void;
  deleteSite: (siteId: string) => void;
  addRoadSiteSection: (input: AddRoadSiteInput) => string;
  deleteRoadSiteSection: (siteId: string) => void;

  roadSections: RoadSection[];
  updateRoadLayerProgress: (sectionId: string, layerId: string, completedMeters: number, actualQty: number) => void;
  buildingFloors: BuildingFloor[];
  updateBuildingFloor: (floorId: string, data: Partial<BuildingFloor>) => void;
  addBuildingFloor: (floor: Partial<BuildingFloor>) => void;

  materials: MaterialItem[];
  addMaterial: (item: Omit<MaterialItem, 'id'>) => void;
  updateMaterial: (id: string, data: Partial<MaterialItem>) => void;
  deleteMaterial: (id: string) => void;

  stockLedger: StockLedgerEntry[];
  addStockTransaction: (entry: Omit<StockLedgerEntry, 'id'>) => void;
  consumptionRecords: MaterialConsumptionRecord[];
  addConsumptionRecord: (rec: Omit<MaterialConsumptionRecord, 'id'>) => void;

  vehicleTrips: VehicleTrip[];
  addVehicleTrip: (trip: Omit<VehicleTrip, 'id'>) => void;
  deleteVehicleTrip: (tripId: string) => void;
  updateVehicleTripStatus: (tripId: string, status: ApprovalStatus) => void;

  siteSheets: SiteMatrixSheet[];
  setSiteSheets: React.Dispatch<React.SetStateAction<SiteMatrixSheet[]>>;
  updateSiteCellValue: (siteId: string, tabKey: string, rowId: string, vehicle: string, value: number) => void;
  updateSiteRowRate: (siteId: string, tabKey: string, rowId: string, rate: number) => void;
  addSiteSheetRow: (siteId: string, tabKey: string, date: string, item: string) => void;
  addSiteSheetVehicle: (siteId: string, vehicleNumber: string) => void;
  deleteSiteSheetVehicle: (siteId: string, vehicleNumber: string) => void;
  addSiteSheetTab: (siteId: string, tabKey: string, label: string, defaultRate: number, unit: string) => void;

  siteExpenses: SiteExpenseRecord[];
  addSiteExpense: (exp: Omit<SiteExpenseRecord, 'id' | 'createdAt'>) => void;
  deleteSiteExpense: (id: string) => void;
  updateSiteExpenseStatus: (id: string, status: 'PAID' | 'PENDING' | 'APPROVED') => void;

  machinery: MachineryRecord[];
  addMachinery: (machine: Omit<MachineryRecord, 'id'>) => void;
  deleteMachinery: (id: string) => void;
  clearAllMachinery: () => void;
  machineryLogs: MachineryLog[];
  addMachineryLog: (log: Omit<MachineryLog, 'id'>) => void;

  dieselLogs: DieselLog[];
  addDieselLog: (log: Omit<DieselLog, 'id'>) => void;
  deleteDieselLog: (logId: string) => void;

  workers: Worker[];
  attendanceRecords: AttendanceRecord[];
  addAttendanceRecord: (rec: Omit<AttendanceRecord, 'id'>) => void;
  bulkAddAttendance: (records: Omit<AttendanceRecord, 'id'>[]) => void;
  markAttendancePaid: (attendanceId: string, ref: string) => void;
  paymentSheets: LabourPaymentSheet[];

  roadProductions: DailyRoadProduction[];
  addRoadProduction: (prod: Omit<DailyRoadProduction, 'id'>) => void;
  buildingProductions: DailyBuildingProduction[];
  addBuildingProduction: (prod: Omit<DailyBuildingProduction, 'id'>) => void;
  boqItems: BOQItem[];
  addBOQItem: (item: Omit<BOQItem, 'id'>) => void;
  updateBOQItem: (id: string, data: Partial<BOQItem>) => void;
  measurements: MeasurementBookEntry[];
  addMeasurementEntry: (entry: Omit<MeasurementBookEntry, 'id'>) => void;
  bbsItems: BBSItem[];
  addBBSItem: (item: Omit<BBSItem, 'id'>) => void;
  deleteBBSItem: (id: string) => void;

  notifications: ERPNotification[];
  markNotificationRead: (id: string) => void;
  auditLogs: AuditLogEntry[];
  addAuditLog: (module: string, transactionId: string, action: AuditLogEntry['action'], details: string, prev?: string, next?: string) => void;
  clearAllData: () => void;
  resetToSampleData: () => void;
  exportDatabaseJSON: () => string;
  importDatabaseJSON: (jsonStr: string) => boolean;
  mobileSiteMode: boolean;
  setMobileSiteMode: (active: boolean) => void;
}

const ERPContext = createContext<ERPContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'CONSTRUCTION_PRO_ERP_STORAGE_V7';
const DELETED_SITES_KEY = 'CONSTRUCTION_PRO_DELETED_SITE_IDS_V7';

const safeGetJSON = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
};

const normalizeManagedUser = (u: any): ManagedUser => {
  const cleanUsername = String(u.username || (u.email ? u.email.split('@')[0] : 'user'))
    .trim()
    .toLowerCase();
  const displayName = String(u.fullName || u.name || cleanUsername || 'User').trim();
  const cleanPassword =
    typeof u.password === 'string' && u.password.trim().length > 0 ? u.password.trim() : undefined;

  return {
    ...u,
    id: u.id || `usr-${Math.random().toString(36).substring(2, 7)}`,
    fullName: displayName,
    name: displayName,
    username: cleanUsername,
    password: cleanPassword,
    email: u.email || `${cleanUsername}@erp.internal`,
    role: u.role || 'SITE_SUPERVISOR',
    allowedScope: u.allowedScope || 'BOTH_ROAD_AND_BUILDING',
    department: u.department || 'Operations',
    status: u.status || 'Active'
  };
};

const parseStoredUsers = (key: string): ManagedUser[] | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizeManagedUser);
    }
    return null;
  } catch {
    return null;
  }
};

export const ERPProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // 1. Registered User Accounts (falls back cleanly across both storage keys and defaults)
  const [usersList, setUsersList] = useState<ManagedUser[]>(() => {
    const fromPrimary = parseStoredUsers(STORAGE_USERS_KEY);
    if (fromPrimary) return fromPrimary;

    const fromLegacy = parseStoredUsers(LEGACY_USERS_KEY);
    if (fromLegacy) return fromLegacy;

    return DEFAULT_MANAGED_USERS;
  });

  useEffect(() => {
    try {
      const serialized = JSON.stringify(usersList);
      localStorage.setItem(STORAGE_USERS_KEY, serialized);
      localStorage.setItem(LEGACY_USERS_KEY, serialized);
    } catch (err) {
      console.error(err);
    }
  }, [usersList]);

  // 2. Active Session Authentication (uses sessionStorage so closing the app requires login)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const activeSession = sessionStorage.getItem(STORAGE_SESSION_KEY);
      return !!activeSession;
    } catch {
      return false;
    }
  });

  const [currentUser, setCurrentUser] = useState<User & { allowedScope?: AllowedModuleScope; fullName?: string; username?: string }>(() => {
    if (typeof window !== 'undefined') {
      try {
        const session = sessionStorage.getItem(STORAGE_SESSION_KEY);
        if (session) return JSON.parse(session);
      } catch {}
    }
    return null as any;
  });

  const [userRole, setUserRole] = useState<UserRole | string>(() => currentUser?.role || 'SUPER_ADMIN');

  // 3. Domain Synchronization
  const [appDomain, setAppDomainState] = useState<AppDomainType>(() => {
    const scope = currentUser?.allowedScope;
    if (scope === 'BUILDING_ONLY') return 'BUILDING';
    if (scope === 'ROAD_ONLY') return 'ROAD';
    return 'BOTH';
  });

  const [workType, setWorkTypeState] = useState<WorkType | null>(() => {
    if (appDomain === 'BUILDING') return 'BUILDING';
    if (appDomain === 'ROAD') return 'ROAD';
    return null;
  });

  const setAppDomain = (domain: AppDomainType) => {
    setAppDomainState(domain);
    if (domain === 'BUILDING') {
      setWorkTypeState('BUILDING');
    } else if (domain === 'ROAD') {
      setWorkTypeState('ROAD');
    } else {
      setWorkTypeState(null);
    }
  };

  const setWorkType = (type: WorkType | null) => {
    setWorkTypeState(type);
    if (type === 'BUILDING') {
      setAppDomainState('BUILDING');
    } else if (type === 'ROAD') {
      setAppDomainState('ROAD');
    }
  };

  useEffect(() => {
    if (currentUser) {
      const scope = currentUser.allowedScope;
      if (scope === 'BUILDING_ONLY') {
        setAppDomain('BUILDING');
      } else if (scope === 'ROAD_ONLY') {
        setAppDomain('ROAD');
      } else {
        setAppDomain('BOTH');
      }
    }
  }, [currentUser]);

  // 4. Login & Logout
  const login = (username: string, password?: string): { success: boolean; message?: string; user?: ManagedUser } => {
    const cleanUser = (username || '').trim().toLowerCase();
    const cleanPass = (password || '').trim();

    if (!cleanUser) {
      return { success: false, message: 'Please enter a username.' };
    }

    // Never allow an empty/corrupt localStorage key to wipe out fallback users during login
    const currentStoredUsers: ManagedUser[] =
      parseStoredUsers(STORAGE_USERS_KEY) ||
      parseStoredUsers(LEGACY_USERS_KEY) ||
      (usersList.length > 0 ? usersList.map(normalizeManagedUser) : DEFAULT_MANAGED_USERS);

    const matchedUser = currentStoredUsers.find((u) => {
      const uName = String(u.username || '').trim().toLowerCase();
      const uEmail = String(u.email || '').trim().toLowerCase();
      const uDisplay = String(u.name || '').trim().toLowerCase();
      const uFull = String(u.fullName || '').trim().toLowerCase();
      return (
        uName === cleanUser ||
        uEmail === cleanUser ||
        uDisplay === cleanUser ||
        uFull === cleanUser
      );
    });

    if (!matchedUser) {
      return { success: false, message: 'User not registered. Please contact administrator.' };
    }

    const normalizedStatus = String(matchedUser.status || 'Active').trim().toUpperCase();
    if (normalizedStatus === 'INACTIVE') {
      return { success: false, message: 'Your account is deactivated. Contact administrator.' };
    }

    const storedPassword = String(matchedUser.password || '').trim();
    if (storedPassword && cleanPass !== storedPassword) {
      return { success: false, message: 'Incorrect password. Please try again.' };
    }

    const scope =
      matchedUser.allowedScope ||
      (matchedUser.role === 'SUPER_ADMIN' ? 'BOTH_ROAD_AND_BUILDING' : 'ROAD_ONLY');

    const usr: User & { allowedScope?: AllowedModuleScope; fullName?: string; username?: string } = {
      id: matchedUser.id,
      name: matchedUser.fullName || matchedUser.name || 'User',
      fullName: matchedUser.fullName || matchedUser.name || 'User',
      username: matchedUser.username,
      email: matchedUser.email || `${matchedUser.username}@erp.internal`,
      role: (matchedUser.role || 'SUPER_ADMIN') as any,
      allowedScope: scope
    };

    if (scope === 'BUILDING_ONLY') {
      setAppDomain('BUILDING');
    } else if (scope === 'ROAD_ONLY') {
      setAppDomain('ROAD');
    } else {
      setAppDomain('BOTH');
    }

    setCurrentUser(usr);
    setUserRole(matchedUser.role as any);
    setIsAuthenticated(true);

    sessionStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(usr));
    sessionStorage.setItem(LOCAL_STORAGE_KEY + '_AUTH', JSON.stringify(true));

    return { success: true, user: matchedUser };
  };

  const logout = () => {
    setIsAuthenticated(false);
    setCurrentUser(null as any);
    sessionStorage.removeItem(STORAGE_SESSION_KEY);
    sessionStorage.removeItem(LOCAL_STORAGE_KEY + '_AUTH');
    sessionStorage.removeItem('CONSTRUCTION_PRO_DOMAIN_SESSION');
    sessionStorage.removeItem('CONSTRUCTION_PRO_SITE_CHOSEN_SESSION');
  };

  const addManagedUser = (userData: Omit<ManagedUser, 'id'> & { id?: string }) => {
    const normalized = normalizeManagedUser({
      ...userData,
      id: userData.id || `usr-${Date.now().toString().slice(-4)}`
    });
    setUsersList((prev) => {
      const exists = prev.some(
        (u) => u.id === normalized.id || u.username.trim().toLowerCase() === normalized.username
      );
      if (exists) return prev;
      return [normalized, ...prev];
    });
  };

  const updateManagedUser = (id: string, updated: Partial<ManagedUser>) => {
    setUsersList((prev) =>
      prev.map((u) => {
        if (u.id !== id) return u;
        const nextPassword =
          typeof updated.password === 'string' && updated.password.trim()
            ? updated.password.trim()
            : u.password;
        const nextUsername =
          typeof updated.username === 'string' && updated.username.trim()
            ? updated.username.trim().toLowerCase()
            : u.username;
        return {
          ...u,
          ...updated,
          username: nextUsername,
          password: nextPassword
        };
      })
    );

    if (currentUser?.id === id) {
      const mergedSession = {
        ...currentUser,
        name: updated.fullName || updated.name || currentUser.name,
        fullName: updated.fullName || updated.name || currentUser.fullName,
        username:
          typeof updated.username === 'string' && updated.username.trim()
            ? updated.username.trim().toLowerCase()
            : currentUser.username,
        role: (updated.role || currentUser.role) as any,
        allowedScope: updated.allowedScope || currentUser.allowedScope
      };
      setCurrentUser(mergedSession);
      if (updated.role) setUserRole(updated.role as any);
      try {
        sessionStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(mergedSession));
      } catch {}
    }
  };

  const deleteManagedUser = (id: string) => {
    setUsersList((prev) => prev.filter((u) => u.id !== id));
  };

  const [mobileSiteMode, setMobileSiteMode] = useState<boolean>(false);

  const [deletedSiteIds, setDeletedSiteIds] = useState<string[]>(() =>
    safeGetJSON(DELETED_SITES_KEY, [])
  );

  const [projects, setProjects] = useState<Project[]>(() => {
    const purged: string[] = safeGetJSON(DELETED_SITES_KEY, []);
    const base: Project[] = safeGetJSON(LOCAL_STORAGE_KEY + '_PROJECTS', INITIAL_PROJECTS);
    return base.map((p) => ({
      ...p,
      sites: (p.sites || []).filter((s) => !purged.includes(s.id))
    }));
  });

  const [siteSheets, setSiteSheets] = useState<SiteMatrixSheet[]>(() => {
    const purged: string[] = safeGetJSON(DELETED_SITES_KEY, []);
    const base: SiteMatrixSheet[] = safeGetJSON(LOCAL_STORAGE_KEY + '_SITE_SHEETS', INITIAL_SITE_SHEETS);
    return base.filter((s) => !purged.includes(s.siteId));
  });

  const [selectedProjectId, setSelectedProjectId] = useState<string>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_SELECTED_PROJ', projects[0]?.id || 'proj-ongoing-1')
  );

  const [selectedSiteId, setSelectedSiteId] = useState<string>(() => {
    const saved = safeGetJSON(LOCAL_STORAGE_KEY + '_SELECTED_SITE', '');
    if (saved && siteSheets.some((s) => s.siteId === saved)) return saved;
    return siteSheets[0]?.siteId || 'site-ongoing-1';
  });

  const [roadSections, setRoadSections] = useState<RoadSection[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_ROAD_SECTIONS', INITIAL_ROAD_SECTIONS)
  );

  const [buildingFloors, setBuildingFloors] = useState<BuildingFloor[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_BUILDING_FLOORS', INITIAL_BUILDING_FLOORS)
  );

  const [materials, setMaterials] = useState<MaterialItem[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_MATERIALS', INITIAL_MATERIALS)
  );

  const addMaterial = (itemData: Omit<MaterialItem, 'id'>) => {
    const newId = `mat-${Date.now()}`;
    setMaterials((prev) => [{ ...itemData, id: newId }, ...prev]);
  };

  const updateMaterial = (id: string, data: Partial<MaterialItem>) => {
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, ...data } : m)));
  };

  const deleteMaterial = (id: string) => {
    setMaterials((prev) => prev.filter((m) => m.id !== id));
  };

  const [stockLedger, setStockLedger] = useState<StockLedgerEntry[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_STOCK_LEDGER', INITIAL_STOCK_LEDGER)
  );

  const [consumptionRecords, setConsumptionRecords] = useState<MaterialConsumptionRecord[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_CONSUMPTION', INITIAL_CONSUMPTION_RECORDS)
  );

  const [vehicleTrips, setVehicleTrips] = useState<VehicleTrip[]>(() => {
    const fallback = INITIAL_HAULAGE_TRIPS as unknown as VehicleTrip[];
    const saved = safeGetJSON<VehicleTrip[]>(LOCAL_STORAGE_KEY + '_TRIPS', fallback);
    return Array.isArray(saved) && saved.length > 0 ? saved : fallback;
  });

  const [machinery, setMachinery] = useState<MachineryRecord[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_MACHINERY', [])
  );

  const addMachinery = (machineData: Omit<MachineryRecord, 'id'>) => {
    const newId = `mch-${Date.now()}`;
    setMachinery((prev) => [{ ...machineData, id: newId }, ...prev]);
  };

  const deleteMachinery = (machineId: string) => {
    setMachinery((prev) => prev.filter((m) => m.id !== machineId));
  };

  const clearAllMachinery = () => {
    setMachinery([]);
    localStorage.setItem(LOCAL_STORAGE_KEY + '_MACHINERY', JSON.stringify([]));
  };

  const [machineryLogs, setMachineryLogs] = useState<MachineryLog[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_MACHINERY_LOGS', INITIAL_MACHINERY_LOGS)
  );

  const [dieselLogs, setDieselLogs] = useState<DieselLog[]>(() => {
    const fallback = INITIAL_DIESEL_LOGS_SAMPLE as unknown as DieselLog[];
    const saved = safeGetJSON<DieselLog[]>(LOCAL_STORAGE_KEY + '_DIESEL_LOGS', fallback);
    return Array.isArray(saved) && saved.length > 0 ? saved : fallback;
  });

  const [workers, setWorkers] = useState<Worker[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_WORKERS', INITIAL_WORKERS)
  );

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_ATTENDANCE', INITIAL_ATTENDANCE)
  );

  const [paymentSheets, setPaymentSheets] = useState<LabourPaymentSheet[]>([]);

  const [roadProductions, setRoadProductions] = useState<DailyRoadProduction[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_ROAD_PROD', INITIAL_ROAD_PRODUCTION)
  );

  const [buildingProductions, setBuildingProductions] = useState<DailyBuildingProduction[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_BLDG_PROD', INITIAL_BUILDING_PRODUCTION)
  );

  const [boqItems, setBOQItems] = useState<BOQItem[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_BOQ', INITIAL_BOQ)
  );

  const [measurements, setMeasurements] = useState<MeasurementBookEntry[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_MEASUREMENTS', INITIAL_MEASUREMENTS)
  );

  const [bbsItems, setBBSItems] = useState<BBSItem[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_BBS', INITIAL_BBS)
  );

  const [notifications, setNotifications] = useState<ERPNotification[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_NOTIFS', INITIAL_NOTIFICATIONS)
  );

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    safeGetJSON(LOCAL_STORAGE_KEY + '_AUDIT', INITIAL_AUDIT_LOGS)
  );

  const [siteExpenses, setSiteExpenses] = useState<SiteExpenseRecord[]>(() => {
    const saved = safeGetJSON(LOCAL_STORAGE_KEY + '_SITE_EXPENSES', INITIAL_SITE_EXPENSES_SAMPLE);
    return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_SITE_EXPENSES_SAMPLE;
  });

  const currentProject = projects.find((p) => p.id === selectedProjectId) || projects[0];
  const currentSite = currentProject?.sites?.find((s) => s.id === selectedSiteId) || currentProject?.sites?.[0];

  const handleSelectProjectId = (id: string) => {
    setSelectedProjectId(id);
    const p = projects.find((x) => x.id === id);
    if (p) {
      if (p.sites?.length > 0) {
        setSelectedSiteId(p.sites[0].id);
      }
      if (workType && p.type !== workType) {
        setWorkType(p.type);
      }
    }
  };

  const saveKeySafe = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Failed to sync ${key} to localStorage`, e);
    }
  };

  // Track keys updated directly from cloud so the matching persistence effect
  // does not echo the exact same snapshot back to localStorage/Supabase.
  const cloudUpdatedKeysRef = React.useRef<Set<string>>(new Set());

  const persistIfLocal = (key: string, value: unknown) => {
    if (cloudUpdatedKeysRef.current.has(key)) {
      cloudUpdatedKeysRef.current.delete(key);
      return;
    }
    saveKeySafe(key, value);
  };

  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_PROJECTS', projects), [projects]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_ROAD_SECTIONS', roadSections), [roadSections]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_BUILDING_FLOORS', buildingFloors), [buildingFloors]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_MATERIALS', materials), [materials]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_STOCK_LEDGER', stockLedger), [stockLedger]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_CONSUMPTION', consumptionRecords), [consumptionRecords]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_TRIPS', vehicleTrips), [vehicleTrips]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_MACHINERY', machinery), [machinery]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_MACHINERY_LOGS', machineryLogs), [machineryLogs]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_DIESEL_LOGS', dieselLogs), [dieselLogs]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_WORKERS', workers), [workers]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_ATTENDANCE', attendanceRecords), [attendanceRecords]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_ROAD_PROD', roadProductions), [roadProductions]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_BLDG_PROD', buildingProductions), [buildingProductions]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_BOQ', boqItems), [boqItems]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_MEASUREMENTS', measurements), [measurements]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_BBS', bbsItems), [bbsItems]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_NOTIFS', notifications), [notifications]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_AUDIT', auditLogs), [auditLogs]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_SITE_SHEETS', siteSheets), [siteSheets]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_SITE_EXPENSES', siteExpenses), [siteExpenses]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_SELECTED_PROJ', selectedProjectId), [selectedProjectId]);
  useEffect(() => persistIfLocal(LOCAL_STORAGE_KEY + '_SELECTED_SITE', selectedSiteId), [selectedSiteId]);
  useEffect(() => persistIfLocal(DELETED_SITES_KEY, deletedSiteIds), [deletedSiteIds]);

  // Apply remote updates pushed via Supabase Realtime, focus refresh, or polling
  useEffect(() => {
    const applyCloudKeys = (changedKeys: string[]) => {
      const keySet = new Set(changedKeys);
      const purged: string[] = safeGetJSON(DELETED_SITES_KEY, []);

      const markAndRun = (key: string, updater: () => void) => {
        if (!keySet.has(key)) return;
        cloudUpdatedKeysRef.current.add(key);
        updater();
      };

      markAndRun(DELETED_SITES_KEY, () => setDeletedSiteIds(purged));

      if (keySet.has(LOCAL_STORAGE_KEY + '_PROJECTS') || keySet.has(DELETED_SITES_KEY)) {
        cloudUpdatedKeysRef.current.add(LOCAL_STORAGE_KEY + '_PROJECTS');
        const nextProjects: Project[] = safeGetJSON(LOCAL_STORAGE_KEY + '_PROJECTS', INITIAL_PROJECTS);
        setProjects(
          nextProjects.map((p) => ({
            ...p,
            sites: (p.sites || []).filter((s) => !purged.includes(s.id))
          }))
        );
      }

      if (keySet.has(LOCAL_STORAGE_KEY + '_SITE_SHEETS') || keySet.has(DELETED_SITES_KEY)) {
        cloudUpdatedKeysRef.current.add(LOCAL_STORAGE_KEY + '_SITE_SHEETS');
        const nextSheets: SiteMatrixSheet[] = safeGetJSON(LOCAL_STORAGE_KEY + '_SITE_SHEETS', INITIAL_SITE_SHEETS);
        const filtered = nextSheets.filter((s) => !purged.includes(s.siteId));
        setSiteSheets(filtered);
        setSelectedSiteId((curr) => {
          if (curr && filtered.some((s) => s.siteId === curr)) return curr;
          return filtered[0]?.siteId || '';
        });
      }

      markAndRun(LOCAL_STORAGE_KEY + '_ROAD_SECTIONS', () =>
        setRoadSections(safeGetJSON(LOCAL_STORAGE_KEY + '_ROAD_SECTIONS', INITIAL_ROAD_SECTIONS))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_BUILDING_FLOORS', () =>
        setBuildingFloors(safeGetJSON(LOCAL_STORAGE_KEY + '_BUILDING_FLOORS', INITIAL_BUILDING_FLOORS))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_MATERIALS', () =>
        setMaterials(safeGetJSON(LOCAL_STORAGE_KEY + '_MATERIALS', INITIAL_MATERIALS))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_STOCK_LEDGER', () =>
        setStockLedger(safeGetJSON(LOCAL_STORAGE_KEY + '_STOCK_LEDGER', INITIAL_STOCK_LEDGER))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_CONSUMPTION', () =>
        setConsumptionRecords(safeGetJSON(LOCAL_STORAGE_KEY + '_CONSUMPTION', INITIAL_CONSUMPTION_RECORDS))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_TRIPS', () =>
        setVehicleTrips(safeGetJSON(LOCAL_STORAGE_KEY + '_TRIPS', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_MACHINERY', () =>
        setMachinery(safeGetJSON(LOCAL_STORAGE_KEY + '_MACHINERY', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_MACHINERY_LOGS', () =>
        setMachineryLogs(safeGetJSON(LOCAL_STORAGE_KEY + '_MACHINERY_LOGS', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_DIESEL_LOGS', () =>
        setDieselLogs(safeGetJSON(LOCAL_STORAGE_KEY + '_DIESEL_LOGS', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_WORKERS', () =>
        setWorkers(safeGetJSON(LOCAL_STORAGE_KEY + '_WORKERS', INITIAL_WORKERS))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_ATTENDANCE', () =>
        setAttendanceRecords(safeGetJSON(LOCAL_STORAGE_KEY + '_ATTENDANCE', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_ROAD_PROD', () =>
        setRoadProductions(safeGetJSON(LOCAL_STORAGE_KEY + '_ROAD_PROD', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_BLDG_PROD', () =>
        setBuildingProductions(safeGetJSON(LOCAL_STORAGE_KEY + '_BLDG_PROD', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_BOQ', () =>
        setBOQItems(safeGetJSON(LOCAL_STORAGE_KEY + '_BOQ', INITIAL_BOQ))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_MEASUREMENTS', () =>
        setMeasurements(safeGetJSON(LOCAL_STORAGE_KEY + '_MEASUREMENTS', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_BBS', () =>
        setBBSItems(safeGetJSON(LOCAL_STORAGE_KEY + '_BBS', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_NOTIFS', () =>
        setNotifications(safeGetJSON(LOCAL_STORAGE_KEY + '_NOTIFS', []))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_AUDIT', () =>
        setAuditLogs(safeGetJSON(LOCAL_STORAGE_KEY + '_AUDIT', INITIAL_AUDIT_LOGS))
      );
      markAndRun(LOCAL_STORAGE_KEY + '_SITE_EXPENSES', () =>
        setSiteExpenses(safeGetJSON(LOCAL_STORAGE_KEY + '_SITE_EXPENSES', []))
      );
    };

    const onCloudSync = (event: Event) => {
      const detail = (event as CustomEvent<{ keys?: string[] }>).detail;
      if (detail?.keys && Array.isArray(detail.keys) && detail.keys.length > 0) {
        applyCloudKeys(detail.keys);
      }
    };

    window.addEventListener(CLOUD_SYNC_EVENT, onCloudSync);
    return () => window.removeEventListener(CLOUD_SYNC_EVENT, onCloudSync);
  }, []);

  const addAuditLog = (
    module: string,
    transactionId: string,
    action: AuditLogEntry['action'],
    details: string,
    prev?: string,
    next?: string
  ) => {
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const entry: AuditLogEntry = {
      id: 'aud-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      timestamp: now,
      userEmail: currentUser?.email || 'admin@site.com',
      userName: currentUser?.name || 'Administrator',
      module,
      transactionId,
      action,
      previousValue: prev,
      newValue: next,
      details
    };
    setAuditLogs((prevLogs) => [entry, ...prevLogs]);
  };

  const addStockTransaction = (entryData: Omit<StockLedgerEntry, 'id'>) => {
    const newId = 'stk-' + Date.now();
    const newEntry: StockLedgerEntry = { ...entryData, id: newId };
    setStockLedger((prev) => [newEntry, ...prev]);

    setMaterials((prevMats) =>
      prevMats.map((mat) => {
        if (mat.id === entryData.materialId) {
          const qtyDiff = (entryData.quantityIn || 0) - (entryData.quantityOut || 0);
          const updatedStock = Math.max(0, (mat.currentStockTotal || 0) + qtyDiff);
          return { ...mat, currentStockTotal: updatedStock };
        }
        return mat;
      })
    );
    addAuditLog('Inventory Ledger', newId, 'CREATE', `Stock ${entryData.type}: ${entryData.materialName}`);
  };

  const addConsumptionRecord = (rec: Omit<MaterialConsumptionRecord, 'id'>) => {
    const newId = 'con-' + Date.now();
    const newRec: MaterialConsumptionRecord = { ...rec, id: newId };
    setConsumptionRecords((prev) => [newRec, ...prev]);
  };

  const addProject = (projData: Partial<Project>): Project => {
    const newId = 'proj-' + Date.now();
    const newProj: Project = {
      id: newId,
      name: projData.name || 'New Construction Project',
      code: projData.code || 'PRJ-' + Math.floor(1000 + Math.random() * 9000),
      type: projData.type || workType || 'ROAD',
      client: projData.client || 'Government Infra',
      location: projData.location || 'Site Location, India',
      startDate: projData.startDate || new Date().toISOString().substring(0, 10),
      expectedCompletion: projData.expectedCompletion || '2027-12-31',
      contractValue: projData.contractValue || 85000000,
      estimatedCost: projData.estimatedCost || 72000000,
      actualCost: 0,
      forecastFinalCost: projData.estimatedCost || 72000000,
      profitOrLoss: (projData.contractValue || 85000000) - (projData.estimatedCost || 72000000),
      progressPercent: 0,
      projectManager: projData.projectManager || 'Er. Anand Patil',
      siteEngineer: projData.siteEngineer || 'Er. Habibulla Bilgi',
      supervisor: projData.supervisor || 'Ibrahim',
      status: 'Active',
      sites: projData.sites && projData.sites.length > 0 ? projData.sites : [
        { id: 'site-' + Date.now(), projectId: newId, name: 'Ongoing Highway Site', code: 'S1', location: 'Main Stretch', supervisor: 'Supervisor' }
      ],
      totalRoadKm: projData.type === 'ROAD' ? (projData.totalRoadKm || 15) : undefined,
      totalBuiltUpSqFt: projData.type === 'BUILDING' ? (projData.totalBuiltUpSqFt || 50000) : undefined,
      description: projData.description || 'Project created in ERP.'
    };

    setProjects((prev) => [newProj, ...prev]);
    setSelectedProjectId(newId);
    if (newProj.sites.length > 0) {
      setSelectedSiteId(newProj.sites[0].id);
    }
    return newProj;
  };

  const updateProject = (id: string, data: Partial<Project>) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...data } : p)));
  };

  const deleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const addSiteToProject = (projectId: string, siteName: string, location: string, supervisor: string) => {
    const newSiteId = 'site-' + Date.now();
    const newSite: Site = {
      id: newSiteId,
      projectId,
      name: siteName,
      code: 'ST-' + Math.floor(100 + Math.random() * 900),
      location,
      supervisor
    };
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, sites: [...p.sites, newSite] } : p)));
  };

  const deleteSite = (siteId: string) => {
    deleteRoadSiteSection(siteId);
  };

  const deleteRoadSiteSection = (siteId: string) => {
    const updatedDeleted = Array.from(new Set([...deletedSiteIds, siteId]));
    setDeletedSiteIds(updatedDeleted);
    localStorage.setItem(DELETED_SITES_KEY, JSON.stringify(updatedDeleted));

    setSiteSheets((prev) => {
      const remaining = prev.filter((s) => s.siteId !== siteId);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY + '_SITE_SHEETS', JSON.stringify(remaining));
      } catch (err) {
        console.error(err);
      }
      return remaining;
    });

    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        sites: (p.sites || []).filter((s) => s.id !== siteId)
      }))
    );

    setRoadSections((prev) => prev.filter((s) => s.siteId !== siteId));
    setBuildingFloors((prev) => prev.filter((f) => f.siteId !== siteId));
    setSiteExpenses((prev) => prev.filter((e) => e.siteId !== siteId));
    setVehicleTrips((prev) => prev.filter((t) => t.siteId !== siteId));

    if (selectedSiteId === siteId) {
      const nextRemaining = siteSheets.filter((s) => s.siteId !== siteId);
      if (nextRemaining.length > 0) {
        setSelectedSiteId(nextRemaining[0].siteId);
      } else {
        setSelectedSiteId('');
        sessionStorage.removeItem('CONSTRUCTION_PRO_SITE_CHOSEN_SESSION');
      }
    }
  };

  const addRoadSiteSection = (input: AddRoadSiteInput): string => {
    const targetProjId = input.projectId || selectedProjectId || (projects[0]?.id || 'proj-ongoing-1');
    const newSiteId = 'site-' + Date.now();
    const vehicleList = input.vehicles?.length ? input.vehicles : ['8797', '7352', '7353', '9579', '9580'];

    const newSite: Site = {
      id: newSiteId,
      projectId: targetProjId,
      name: input.siteName,
      code: input.siteCode || 'ST-' + Math.floor(100 + Math.random() * 900),
      location: input.location,
      supervisor: input.supervisor
    };

    setProjects((prev) => {
      const updated = prev.map((p) => (p.id === targetProjId ? { ...p, sites: [...p.sites, newSite] } : p));
      saveKeySafe(LOCAL_STORAGE_KEY + '_PROJECTS', updated);
      return updated;
    });

    const resolvedType = (input.projectType || input.category || 'ROAD').toUpperCase() === 'BUILDING' ? 'BUILDING' : 'ROAD';

    const newSheet: any = {
      siteId: newSiteId,
      siteName: input.siteName,
      location: input.location,
      supervisor: input.supervisor,
      startChainageKm: input.startChainageKm || 0,
      endChainageKm: input.endChainageKm || 0,
      projectType: resolvedType,
      category: resolvedType,
      buildingFloors: input.buildingFloors || '',
      monthTitle: 'AUGUST',
      year: 2026,
      vehicles: vehicleList,
      tabs: []
    };

    setSiteSheets((prev) => {
      const updated = [...prev, newSheet];
      saveKeySafe(LOCAL_STORAGE_KEY + '_SITE_SHEETS', updated);
      return updated;
    });
    setSelectedSiteId(newSiteId);
    return newSiteId;
  };

  const updateRoadLayerProgress = (sectionId: string, layerId: string, completedMeters: number, actualQty: number) => {
    setRoadSections((prev) =>
      prev.map((sec) => {
        if (sec.id === sectionId) {
          return {
            ...sec,
            layers: sec.layers.map((lay) =>
              lay.id === layerId
                ? {
                    ...lay,
                    completedLengthMeters: completedMeters,
                    progressPercent: Math.min(100, Math.round((completedMeters / sec.totalLengthMeters) * 100)),
                    actualQtyUsed: actualQty
                  }
                : lay
            )
          };
        }
        return sec;
      })
    );
  };

  const updateBuildingFloor = (floorId: string, data: Partial<BuildingFloor>) => {
    setBuildingFloors((prev) => prev.map((f) => (f.id === floorId ? { ...f, ...data } : f)));
  };

  const addBuildingFloor = (floorData: Partial<BuildingFloor>) => {
    const newId = 'fl-' + Date.now();
    const newFloor: BuildingFloor = {
      id: newId,
      projectId: floorData.projectId || selectedProjectId,
      siteId: floorData.siteId || selectedSiteId,
      buildingName: floorData.buildingName || 'Tower A',
      floorLevel: floorData.floorLevel || 'Floor Level',
      levelIndex: floorData.levelIndex || 1,
      builtUpAreaSqFt: floorData.builtUpAreaSqFt || 10000,
      plannedCost: floorData.plannedCost || 15000000,
      actualCost: 0,
      progressPercent: 0,
      status: 'Not Started',
      rccElementsCount: floorData.rccElementsCount || 20
    };
    setBuildingFloors((prev) => [...prev, newFloor]);
  };

  const addVehicleTrip = (tripData: Omit<VehicleTrip, 'id'>) => {
    const newId = 'trip-' + Date.now();
    setVehicleTrips((prev) => [{ ...tripData, id: newId }, ...prev]);
  };

  const deleteVehicleTrip = (tripId: string) => {
    setVehicleTrips((prev) => prev.filter((t) => t.id !== tripId));
  };

  const updateVehicleTripStatus = (tripId: string, status: ApprovalStatus) => {
    setVehicleTrips((prev) => prev.map((t) => (t.id === tripId ? { ...t, approvalStatus: status } : t)));
  };

  const addMachineryLog = (logData: Omit<MachineryLog, 'id'>) => {
    const newId = 'mlog-' + Date.now();
    setMachineryLogs((prev) => [{ ...logData, id: newId }, ...prev]);
  };

  const addDieselLog = (logData: Omit<DieselLog, 'id'>) => {
    const newId = 'dsl-' + Date.now();
    setDieselLogs((prev) => [{ ...logData, id: newId }, ...prev]);
  };

  const deleteDieselLog = (logId: string) => {
    setDieselLogs((prev) => prev.filter((d) => d.id !== logId));
  };

  const addAttendanceRecord = (recData: Omit<AttendanceRecord, 'id'>) => {
    const newId = 'att-' + Date.now();
    setAttendanceRecords((prev) => [{ ...recData, id: newId }, ...prev]);
  };

  const bulkAddAttendance = (records: Omit<AttendanceRecord, 'id'>[]) => {
    const newEntries = records.map((r, idx) => ({ ...r, id: `att-${Date.now()}-${idx}` }));
    setAttendanceRecords((prev) => [...newEntries, ...prev]);
  };

  const markAttendancePaid = (attendanceId: string, ref: string) => {
    setAttendanceRecords((prev) =>
      prev.map((a) => (a.id === attendanceId ? { ...a, isPaid: true, paymentRef: ref } : a))
    );
  };

  const addRoadProduction = (prodData: Omit<DailyRoadProduction, 'id'>) => {
    setRoadProductions((prev) => [{ ...prodData, id: 'prod-rd-' + Date.now() }, ...prev]);
  };

  const addBuildingProduction = (prodData: Omit<DailyBuildingProduction, 'id'>) => {
    setBuildingProductions((prev) => [{ ...prodData, id: 'prod-bg-' + Date.now() }, ...prev]);
  };

  const addBOQItem = (itemData: Omit<BOQItem, 'id'>) => {
    setBOQItems((prev) => [{ ...itemData, id: 'boq-' + Date.now() }, ...prev]);
  };

  const updateBOQItem = (id: string, data: Partial<BOQItem>) => {
    setBOQItems((prev) => prev.map((b) => (b.id === id ? { ...b, ...data } : b)));
  };

  const addMeasurementEntry = (entryData: Omit<MeasurementBookEntry, 'id'>) => {
    setMeasurements((prev) => [{ ...entryData, id: 'mb-' + Date.now() }, ...prev]);
  };

  const addBBSItem = (itemData: Omit<BBSItem, 'id'>) => {
    setBBSItems((prev) => [{ ...itemData, id: 'bbs-' + Date.now() }, ...prev]);
  };

  const deleteBBSItem = (id: string) => {
    setBBSItems((prev) => prev.filter((b) => b.id !== id));
  };

  const updateSiteCellValue = (siteId: string, tabKey: string, rowId: string, vehicle: string, value: number) => {
    setSiteSheets((prevSheets) =>
      (prevSheets || []).map((sheet) => {
        if (sheet.siteId !== siteId) return sheet;
        return {
          ...sheet,
          tabs: sheet.tabs.map((tab) => {
            if (tab.tabKey !== tabKey) return tab;
            return {
              ...tab,
              rows: tab.rows.map((row) => {
                if (row.id !== rowId) return row;
                const vVals = { ...row.vehicleValues, [vehicle]: Math.max(0, value) };
                const total = Object.values(vVals).reduce<number>((a, b) => a + (Number(b) || 0), 0);
                return { ...row, vehicleValues: vVals, total };
              })
            };
          })
        };
      })
    );
  };

  const updateSiteRowRate = (siteId: string, tabKey: string, rowId: string, rate: number) => {
    setSiteSheets((prevSheets) =>
      (prevSheets || []).map((sheet) => {
        if (sheet.siteId !== siteId) return sheet;
        return {
          ...sheet,
          tabs: sheet.tabs.map((tab) => {
            if (tab.tabKey !== tabKey) return tab;
            return {
              ...tab,
              rows: tab.rows.map((row) => (row.id === rowId ? { ...row, ratePerUnitOrTrip: rate } : row))
            };
          })
        };
      })
    );
  };

  const addSiteSheetRow = (siteId: string, tabKey: string, date: string, item: string) => {
    setSiteSheets((prevSheets) =>
      (prevSheets || []).map((sheet) => {
        if (sheet.siteId !== siteId) return sheet;
        return {
          ...sheet,
          tabs: sheet.tabs.map((tab) => {
            if (tab.tabKey !== tabKey) return tab;
            const vVals: Record<string, number> = {};
            (sheet.vehicles || []).forEach((v) => {
              vVals[v] = 0;
            });
            const newRow: SiteMatrixRow = {
              id: `row-${siteId}-${tabKey}-${Date.now()}`,
              dayNumber: tab.rows.length + 1,
              date,
              item: item || tab.label,
              vehicleValues: vVals,
              total: 0,
              ratePerUnitOrTrip: tab.defaultRate,
              unit: tab.unit
            };
            return { ...tab, rows: [...tab.rows, newRow] };
          })
        };
      })
    );
  };

  const addSiteSheetVehicle = (siteId: string, vehicleNumber: string) => {
    const cleanNum = vehicleNumber.trim().toUpperCase();
    if (!cleanNum) return;
    setSiteSheets((prevSheets) =>
      (prevSheets || []).map((sheet) => {
        if (sheet.siteId !== siteId || sheet.vehicles.includes(cleanNum)) return sheet;
        return {
          ...sheet,
          vehicles: [...sheet.vehicles, cleanNum],
          tabs: sheet.tabs.map((tab) => ({
            ...tab,
            rows: tab.rows.map((row) => ({
              ...row,
              vehicleValues: { ...row.vehicleValues, [cleanNum]: 0 }
            }))
          }))
        };
      })
    );
  };

  const deleteSiteSheetVehicle = (siteId: string, vehicleNumber: string) => {
    const cleanNum = vehicleNumber.trim().toUpperCase();
    setSiteSheets((prevSheets) =>
      (prevSheets || []).map((sheet) => {
        if (sheet.siteId !== siteId) return sheet;
        return {
          ...sheet,
          vehicles: sheet.vehicles.filter((v) => v !== cleanNum),
          tabs: sheet.tabs.map((tab) => ({
            ...tab,
            rows: tab.rows.map((row) => {
              const updatedValues = { ...row.vehicleValues };
              delete updatedValues[cleanNum];
              return {
                ...row,
                vehicleValues: updatedValues
              };
            })
          }))
        };
      })
    );
  };

  const addSiteSheetTab = (siteId: string, tabKey: string, label: string, defaultRate: number, unit: string) => {
    setSiteSheets((prevSheets) =>
      (prevSheets || []).map((sheet) => {
        if (sheet.siteId !== siteId || sheet.tabs.some((t) => t.tabKey === tabKey)) return sheet;
        return {
          ...sheet,
          tabs: [...sheet.tabs, { id: `tab-${Date.now()}`, tabKey, label, unit, defaultRate, rows: [] }]
        };
      })
    );
  };

  const addSiteExpense = (expData: Omit<SiteExpenseRecord, 'id' | 'createdAt'>) => {
    const newId = 'exp-' + Date.now();
    const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
    setSiteExpenses((prev) => [{ ...expData, id: newId, createdAt: now }, ...prev]);
  };

  const deleteSiteExpense = (id: string) => {
    setSiteExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const updateSiteExpenseStatus = (id: string, status: 'PAID' | 'PENDING' | 'APPROVED') => {
    setSiteExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const clearAllData = () => {
    setStockLedger([]);
    setConsumptionRecords([]);
    setVehicleTrips([]);
    setMachinery([]);
    setDieselLogs([]);
    setMachineryLogs([]);
    setAttendanceRecords([]);
    setPaymentSheets([]);
    setRoadProductions([]);
    setBuildingProductions([]);
    setMeasurements([]);
    setBBSItems([]);
    setSiteExpenses([]);
    setNotifications([]);

    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_TRIPS');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_MACHINERY');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_DIESEL_LOGS');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_SITE_EXPENSES');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_STOCK_LEDGER');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_CONSUMPTION');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_ATTENDANCE');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_ROAD_PROD');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_BLDG_PROD');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_MEASUREMENTS');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_BBS');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_NOTIFS');
      localStorage.removeItem(LOCAL_STORAGE_KEY + '_MACHINERY_LOGS');
    } catch {
      // ignore
    }
  };

  const resetToSampleData = () => {
    markNextSaveAsReplace([
      DELETED_SITES_KEY,
      LOCAL_STORAGE_KEY + '_PROJECTS',
      LOCAL_STORAGE_KEY + '_SITE_SHEETS'
    ]);
    localStorage.removeItem(DELETED_SITES_KEY);
    setDeletedSiteIds([]);
    setProjects(INITIAL_PROJECTS);
    setRoadSections(INITIAL_ROAD_SECTIONS);
    setBuildingFloors(INITIAL_BUILDING_FLOORS);
    setMaterials(INITIAL_MATERIALS);
    setStockLedger(INITIAL_STOCK_LEDGER);
    setConsumptionRecords(INITIAL_CONSUMPTION_RECORDS);
    setVehicleTrips(INITIAL_HAULAGE_TRIPS as unknown as VehicleTrip[]);
    setMachinery([]);
    setMachineryLogs(INITIAL_MACHINERY_LOGS);
    setDieselLogs(INITIAL_DIESEL_LOGS_SAMPLE as unknown as DieselLog[]);
    setWorkers(INITIAL_WORKERS);
    setAttendanceRecords(INITIAL_ATTENDANCE);
    setRoadProductions(INITIAL_ROAD_PRODUCTION);
    setBuildingProductions(INITIAL_BUILDING_PRODUCTION);
    setBOQItems(INITIAL_BOQ);
    setMeasurements(INITIAL_MEASUREMENTS);
    setBBSItems(INITIAL_BBS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setSiteSheets(INITIAL_SITE_SHEETS);
    setSiteExpenses(INITIAL_SITE_EXPENSES_SAMPLE);
  };

  const exportDatabaseJSON = () => {
    return JSON.stringify(
      {
        exportDate: new Date().toISOString(),
        projects,
        roadSections,
        materials,
        stockLedger,
        vehicleTrips,
        machinery,
        dieselLogs,
        siteSheets,
        siteExpenses,
        deletedSiteIds,
        usersList
      },
      null,
      2
    );
  };

  const importDatabaseJSON = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);
      if (data.projects) setProjects(data.projects);
      if (data.siteSheets) setSiteSheets(data.siteSheets);
      if (data.materials) setMaterials(data.materials);
      if (data.deletedSiteIds) setDeletedSiteIds(data.deletedSiteIds);
      if (data.usersList) setUsersList(data.usersList);
      if (data.machinery) setMachinery(data.machinery);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <ERPContext.Provider
      value={{
        isAuthenticated,
        login,
        logout,
        currentUser,
        setCurrentUser,
        userRole,
        setUserRole,
        appDomain,
        setAppDomain,
        usersList,
        addManagedUser,
        updateManagedUser,
        deleteManagedUser,
        workType,
        setWorkType,
        selectedProjectId,
        setSelectedProjectId: handleSelectProjectId,
        selectedSiteId,
        setSelectedSiteId,
        currentProject,
        currentSite,
        projects,
        addProject,
        updateProject,
        deleteProject,
        addSiteToProject,
        deleteSite,
        addRoadSiteSection,
        deleteRoadSiteSection,
        roadSections,
        updateRoadLayerProgress,
        buildingFloors,
        updateBuildingFloor,
        addBuildingFloor,
        materials,
        addMaterial,
        updateMaterial,
        deleteMaterial,
        stockLedger,
        addStockTransaction,
        consumptionRecords,
        addConsumptionRecord,
        vehicleTrips,
        addVehicleTrip,
        deleteVehicleTrip,
        updateVehicleTripStatus,
        siteSheets,
        setSiteSheets,
        updateSiteCellValue,
        updateSiteRowRate,
        addSiteSheetRow,
        addSiteSheetVehicle,
        deleteSiteSheetVehicle,
        addSiteSheetTab,
        siteExpenses,
        addSiteExpense,
        deleteSiteExpense,
        updateSiteExpenseStatus,
        machinery,
        addMachinery,
        deleteMachinery,
        clearAllMachinery,
        machineryLogs,
        addMachineryLog,
        dieselLogs,
        addDieselLog,
        deleteDieselLog,
        workers,
        attendanceRecords,
        addAttendanceRecord,
        bulkAddAttendance,
        markAttendancePaid,
        paymentSheets,
        roadProductions,
        addRoadProduction,
        buildingProductions,
        addBuildingProduction,
        boqItems,
        addBOQItem,
        updateBOQItem,
        measurements,
        addMeasurementEntry,
        bbsItems,
        addBBSItem,
        deleteBBSItem,
        notifications,
        markNotificationRead,
        auditLogs,
        addAuditLog,
        clearAllData,
        resetToSampleData,
        exportDatabaseJSON,
        importDatabaseJSON,
        mobileSiteMode,
        setMobileSiteMode
      }}
    >
      {children}
    </ERPContext.Provider>
  );
};

export const useERP = () => {
  const context = useContext(ERPContext);
  if (!context) {
    throw new Error('useERP must be used within an ERPProvider');
  }
  return context;
};

export default ERPContext;
