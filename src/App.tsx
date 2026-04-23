import { useState, useEffect, useCallback, useRef, type FormEvent } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit, 
  onSnapshot, 
  addDoc, 
  deleteDoc,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
  getDocs,
  writeBatch
} from 'firebase/firestore';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip as RechartsTooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie,
  Legend,
  AreaChart,
  Area
} from 'recharts';
import { auth, db, googleProvider } from './lib/firebase';
import { cn } from './lib/utils';
import { 
  LayoutDashboard, 
  PlusCircle, 
  History, 
  LogOut, 
  User as UserIcon,
  Calendar,
  Building2,
  TrendingUp,
  Target,
  Users,
  Loader2,
  CheckCircle2,
  XCircle,
  Copy,
  Share2,
  AlertTriangle,
  Download,
  BarChart3,
  ShieldCheck,
  UserPlus,
  Trash2,
  ExternalLink,
  Info,
  AlertCircle,
  Star
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

declare global {
  interface Window {
    adsbygoogle: any[];
  }
}

// --- Types ---
interface SourcingRecord {
  id?: string;
  date: string;
  employeeName: string;
  employeeId: string;
  numBr: number;
  visitedBrCodes: string;
  ftdSourcingLakhs: number;
  mtdSourcingLakhs: number;
  ftdAaNops: number;
  mtdAaNops: number;
  ftd2kNops: number;
  mtd2kNops: number;
  ftd3kNops: number;
  mtd23kNops: number;
  newCustomersExplained: number;
  userId: string;
  createdAt: any;
}

interface Employee {
  id: string;
  name: string;
  role: string;
  grade: string;
  status: 'active' | 'resigned';
  targetFY?: number;
  addedAt: any;
  monthlyBudgets?: {
    [key: string]: {
      budget: number;
      achieved?: number;
    }
  };
}

const INITIAL_FORM_STATE = {
  date: new Date().toISOString().split('T')[0],
  employeeName: '',
  employeeId: '',
  numBr: 0,
  visitedBrCodes: '',
  ftdSourcingLakhs: 0,
  ftdAaNops: 0,
  ftd2kNops: 0,
  ftd3kNops: 0,
  newCustomersExplained: 0,
};

// --- Advertisement Component ---
const AdSlot = ({ type }: { type: 'horizontal' | 'sidebar' | 'footer' }) => {
  const adRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    // Small delay to ensure DOM is ready and avoid race conditions during transitions
    const timer = setTimeout(() => {
      try {
        if (adRef.current && window.adsbygoogle) {
          // Check if this specific unit is already initialized
          const isInitialized = adRef.current.getAttribute('data-adsbygoogle-status');
          if (!isInitialized) {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
          }
        }
      } catch (e) {
        // Silently catch the "already has ads" error as it's often benign in SPAs
        if (e instanceof Error && !e.message.includes('already have ads')) {
          console.error("AdSense push failed", e);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={cn(
      "overflow-hidden relative flex items-center justify-center bg-slate-50 border border-slate-100 rounded-2xl group transition-all",
      type === 'horizontal' && "w-full min-h-[90px] my-6",
      type === 'sidebar' && "w-full min-h-[250px]",
      type === 'footer' && "w-full min-h-[90px] mt-8"
    )}>
      {/* Google AdSense Unit */}
      <ins ref={adRef}
           className="adsbygoogle"
           style={{ display: 'block', width: '100%', height: '100%' }}
           data-ad-client="ca-pub-3760025698176685"
           data-ad-slot="AUTO_GENERATED_OR_MANUAL_SLOT_ID"
           data-ad-format="auto"
           data-full-width-responsive="true"></ins>
      
      {/* Sample Ad Visualization (Visible while AdSense is verifying/loading) */}
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100/50 backdrop-blur-[2px] transition-opacity group-hover:opacity-0 pointer-events-none">
        <img 
          src="/src/assets/images/sample_ad_banner_1776928438421.png" 
          alt="Sample Advertisement" 
          className="w-full h-full object-cover opacity-80"
          referrerPolicy="no-referrer"
        />
        <div className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-slate-800/20 backdrop-blur-sm rounded text-[8px] font-bold text-white uppercase tracking-widest">
          Sample Ad
        </div>
      </div>
      
      {/* Fallback indicator in development or if ads are blocked */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all">
        <Info className="w-5 h-5 text-slate-300" />
        <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest mt-1">AdSense Active</span>
      </div>
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<SourcingRecord[]>([]);
  const [activeEmpHistory, setActiveEmpHistory] = useState<SourcingRecord | null>(null);
  const [form, setForm] = useState(INITIAL_FORM_STATE);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'warning'; message: string; lastSubmitted?: SourcingRecord } | null>(null);
  const [view, setView] = useState<'entry' | 'manager'>('entry');
  const [allRecords, setAllRecords] = useState<SourcingRecord[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [managerSubView, setManagerSubView] = useState<'overview' | 'performance'>('overview');
  const [authorizedAdmins, setAuthorizedAdmins] = useState<string[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [targetWhatsApp, setTargetWhatsApp] = useState('');
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [masterEmployees, setMasterEmployees] = useState<Employee[]>([]);
  const [newEmployee, setNewEmployee] = useState({ 
    id: '', 
    name: ''
  });

  const PRIMARY_ADMIN = 'mohanparuchuri@gmail.com';
  const isPrimaryAdmin = user?.email === PRIMARY_ADMIN;

  const purgeTestData = async () => {
    if (!isPrimaryAdmin) return;
    if (!confirm("CRITICAL: This will permanently delete ALL sourcing records and clean the system. Proceed?")) return;
    
    try {
      setLoading(true);
      const snapshot = await getDocs(collection(db, 'sourcingRecords'));
      const deletePromises = snapshot.docs.map(d => deleteDoc(doc(db, 'sourcingRecords', d.id)));
      await Promise.all(deletePromises);
      setStatus({ type: 'success', message: 'System purged. All test records were removed.' });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to purge data.' });
    } finally {
      setLoading(false);
    }
  };

  const syncOfficialSalesPulseData = async () => {
    if (!isPrimaryAdmin) return;
    setIsSyncing(true);
    setStatus({ type: 'warning', message: 'Syncing official targets from master report...' });
    
    const data: any[] = [
      ["15251","Gadasu Mahesh",332,15.03,6.82,24.03,29.24,29.25,28.49,29.26,29.80,29.83,26.18,29.23,29.23,32.44],
      ["16608","Ma Aleemkhan",233,10.55,4.39,16.87,20.52,20.53,19.99,20.53,20.91,20.93,18.37,20.52,20.51,22.76],
      ["17485","Dheeravath Dheeravath",472,21.37,4.03,34.17,41.57,41.58,40.50,41.59,42.37,42.41,37.22,41.56,41.55,46.11],
      ["18175","Akhil Pendam",500,22.63,3.08,36.20,44.03,44.05,42.90,44.06,44.88,44.92,39.43,44.03,44.02,48.85],
      ["20502","Vengala Ranjith",407,18.42,3.92,29.46,35.84,35.85,34.92,35.86,36.53,36.57,32.10,35.84,35.83,39.76],
      ["21589","Vajiru Nagaraju",378,17.11,9.36,27.36,33.29,33.30,32.43,33.31,33.93,33.96,29.81,33.29,33.28,36.93],
      ["21755","Thota Kalakrishna",330,14.94,7.09,23.89,29.06,29.07,28.31,29.08,29.62,29.65,26.02,29.06,29.05,32.24],
      ["21840","Sarva Prasanna Kumar",363,16.43,11.29,26.28,31.97,31.98,31.15,31.99,32.58,32.61,28.63,31.96,31.96,35.46],
      ["22529","Dudekula Moulana",229,10.37,6.83,16.58,20.17,20.17,19.65,20.18,20.56,20.57,18.06,20.16,20.16,22.37],
      ["22532","Pillalamarri Naresh",384,17.38,2.59,27.80,33.82,33.83,32.95,33.84,34.47,34.50,30.28,33.81,33.81,37.52],
      ["22559","Bejjanki Krishnakumar",334,15.12,2.29,24.18,29.41,29.42,28.66,29.43,29.98,30.01,26.34,29.41,29.40,32.63],
      ["23588","Kollipaka Nagendra Babu",318,14.40,2.11,23.02,28.00,28.01,27.28,28.02,28.54,28.57,25.08,28.00,28.00,31.07],
      ["24926","Pittala Kumar",365,16.52,9.84,26.42,32.14,32.15,31.32,32.16,32.76,32.79,28.78,32.14,32.13,35.66],
      ["24954","Begari Abraham",445,20.14,2.06,32.22,39.19,39.20,38.18,39.21,39.94,39.98,35.09,39.18,39.18,43.48],
      ["24955","Maggidi Prashanth",465,21.05,7.06,33.66,40.95,40.96,39.90,40.97,41.74,41.78,36.67,40.95,40.94,45.43],
      ["25094","Gattipally Shyam Kumar Reddy",486,22.00,3.26,35.18,42.80,42.81,41.70,42.83,43.62,43.66,38.33,42.80,42.79,47.48],
      ["25487","Peddi Rekha",267,12.09,6.23,19.33,23.51,23.52,22.91,23.53,23.97,23.99,21.06,23.51,23.51,26.09],
      ["25493","M Naresh",500,22.63,3.62,36.20,44.03,44.05,42.90,44.06,44.88,44.92,39.43,44.03,44.02,48.85],
      ["25711","Ankushkar Nagaraj",340,15.39,1.34,24.61,29.94,29.95,29.17,29.96,30.52,30.55,26.81,29.94,29.93,33.22],
      ["25856","Ambadi Manish Kumar",403,18.24,9.69,29.17,35.49,35.50,34.58,35.51,36.17,36.21,31.78,35.49,35.48,39.37],
      ["27094","Arunkumar Bonkuri",306,13.85,5.45,22.15,26.95,26.96,26.26,26.96,27.47,27.49,24.13,26.95,26.94,29.90],
      ["27876","Shaik Arshad Ali",460,20.82,2.20,33.30,40.51,40.52,39.47,40.53,41.29,41.33,36.28,40.51,40.50,44.94],
      ["28735","Mekala Shivudu",225,10.19,3.19,16.29,19.81,19.82,19.31,19.83,20.20,20.21,17.74,19.81,19.81,21.98],
      ["29366","Bandamedi Babu",500,22.63,3.66,36.20,44.03,44.05,42.90,44.06,44.88,44.92,39.43,44.03,44.02,48.85],
      ["29480","Salendra Santhosh Kumar",413,18.70,4.00,29.90,36.37,36.38,35.44,36.39,37.07,37.10,32.57,36.37,36.36,40.35],
      ["29920","Hariprasad Kukkala",315,14.26,3.64,22.80,27.74,27.75,27.03,27.76,28.28,28.30,24.84,27.74,27.73,30.77],
      ["29951","Chalmaiah Gopagoni",471,21.32,3.23,34.10,41.48,41.49,40.41,41.50,42.28,42.32,37.14,41.47,41.47,46.02],
      ["30203","Rithish Mekiri",265,12.00,2.12,19.18,23.34,23.34,22.74,23.35,23.79,23.81,20.90,23.33,23.33,25.89],
      ["30271","Shanmukha Gangavarapu",225,10.19,1.28,16.29,19.81,19.82,19.31,19.83,20.20,20.21,17.74,19.81,19.81,21.98],
      ["30420","Vinod Kumar Anumula",500,22.63,6.63,36.20,44.03,44.05,42.90,44.06,44.88,44.92,39.43,44.03,44.02,48.85],
      ["31096","Preetam Padma",319,14.44,3.14,23.09,28.09,28.10,27.37,28.11,28.63,28.66,25.16,28.09,28.08,31.17],
      ["32172","Kandula Kumar",348,15.75,9.31,25.19,30.65,30.66,29.86,30.66,31.24,31.26,27.44,30.64,30.64,34.00],
      ["92346","Mohammed Nayeem",225,10.19,2.94,16.29,19.81,19.82,19.31,19.83,20.20,20.21,17.74,19.81,19.81,21.98],
      ["93627","Madaram Srikanth",297,13.45,2.83,21.50,26.16,26.16,25.48,26.17,26.66,26.68,23.42,26.15,26.15,29.02],
      ["93639","Ganneboina Gopa Raju",449,20.33,0.29,32.50,39.54,39.55,38.52,39.56,40.30,40.34,35.41,39.54,39.53,43.87],
      ["94016","Sandeep Nerella",289,13.08,4.56,20.92,25.45,25.46,24.80,25.47,25.94,25.96,22.79,25.45,25.44,28.23],
      ["32598","Rajkumar Satlawar",217.00,13.08,0.00,15.71,19.11,19.12,18.62,19.12,19.48,19.50,17.11,19.11,19.10,21.20],
      ["94106","Aitipamula Vinay",225.00,10.19,0.61,16.29,19.81,19.82,19.31,19.83,20.20,20.21,17.74,19.81,19.81,21.98],
      ["20703","Nandalapadu Jeelan Basha",3554.37,160.9,30.67,257.3,313.0,313.1,305.0,313.2,319.1,319.3,280.3,313.0,312.9,347.3],
      ["26602","Kavalla Sathiesh Kumar",3553.25,160.9,52.75,257.2,312.9,313.0,304.9,313.1,319.0,319.2,280.2,312.9,312.8,347.1],
      ["29703","Abdul Sameer",4736.5,214.4,68.67,342.9,417.1,417.3,406.4,417.4,425.2,425.5,373.5,417.1,417.0,462.7],
      ["32121","Panugulla Mallesham",1755.87,79.5,13.89,127.1,154.6,154.7,150.7,154.7,157.6,157.8,138.5,154.6,154.6,171.5]
    ];

    try {
      const batch = writeBatch(db);
      const months = ["2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12","2027-01","2027-02","2027-03"];
      
      data.forEach(row => {
        const [id, name, targetFY, aprBudget, aprAchvd, ...restBudgets] = row;
        const monthlyBudgets: any = {};
        
        monthlyBudgets["2026-04"] = { budget: Number(aprBudget), achieved: Number(aprAchvd) };
        restBudgets.forEach((b, i) => {
          if (months[i+1]) {
            monthlyBudgets[months[i+1]] = { budget: Number(b) };
          }
        });

        const docRef = doc(db, 'employees', String(id));
        batch.set(docRef, {
          id: String(id),
          name: String(name),
          targetFY: Number(targetFY),
          monthlyBudgets,
          status: 'active',
        }, { merge: true });
      });

      await batch.commit();
      setStatus({ type: 'success', message: `Successfully synced ${data.length} official employee records!` });
      setTimeout(() => setStatus(null), 5000);
    } catch (e) {
      console.error("Sync failed", e);
      setStatus({ type: 'error', message: 'Sync failed: ' + (e as Error).message });
    } finally {
      setIsSyncing(false);
    }
  };

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Quick check if primary admin
        if (currentUser.email === PRIMARY_ADMIN) {
          setIsAdmin(true);
        } else {
          // Check if in admins collection
          try {
            const adminDoc = await getDocs(query(collection(db, 'admins'), where('email', '==', currentUser.email)));
            setIsAdmin(!adminDoc.empty);
          } catch (e) {
            console.error("Admin check failed", e);
            setIsAdmin(false);
          }
        }
      } else {
        setIsAdmin(false);
      }
      setLoading(false);
    });

    // Global Settings Listener
    const unsubSettings = onSnapshot(doc(db, 'settings', 'config'), (snapshot) => {
      if (snapshot.exists()) {
        setTargetWhatsApp(snapshot.data().targetWhatsApp || '');
      }
    });

    // Master Employees Listener
    const unsubEmployees = onSnapshot(collection(db, 'employees'), (snapshot) => {
      const emps = snapshot.docs.map(doc => doc.data() as Employee);
      setMasterEmployees(emps);
    });

    return () => {
      unsubscribe();
      unsubSettings();
      unsubEmployees();
    };
  }, []);

  // Admin List Listener (Primary Admin only)
  useEffect(() => {
    if (!isAdmin) return;
    const unsubscribe = onSnapshot(collection(db, 'admins'), (snapshot) => {
      const admins = snapshot.docs.map(doc => doc.data().email as string);
      setAuthorizedAdmins(admins);
    });
    return unsubscribe;
  }, [isAdmin]);

  const addAdmin = async () => {
    if (!newAdminEmail || !newAdminEmail.includes('@')) return;
    try {
      // Use email as ID (sanitized) or just addDoc
      const emailId = newAdminEmail.toLowerCase().trim();
      await addDoc(collection(db, 'admins'), {
        email: emailId,
        addedAt: serverTimestamp(),
        addedBy: user?.email
      });
      setNewAdminEmail('');
      setStatus({ type: 'success', message: `Admin access granted to ${emailId}` });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to add admin. Permission denied.' });
    }
  };

  const removeAdmin = async (email: string) => {
    if (!isPrimaryAdmin) return;
    try {
      const q = query(collection(db, 'admins'), where('email', '==', email));
      const snapshot = await getDocs(q);
      const deletePromises = snapshot.docs.map(d => deleteDoc(doc(db, 'admins', d.id)));
      await Promise.all(deletePromises);
      setStatus({ type: 'success', message: `Admin access revoked for ${email}` });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      console.error("Failed to remove admin", e);
      setStatus({ type: 'error', message: 'Failed to revoke admin access.' });
    }
  };

  const updateSettings = async () => {
    if (!isAdmin) return;
    setIsUpdatingSettings(true);
    try {
      await setDoc(doc(db, 'settings', 'config'), {
        targetWhatsApp,
        updatedAt: serverTimestamp(),
        updatedBy: user?.email
      }, { merge: true });
      setStatus({ type: 'success', message: 'Reporting settings updated successfully!' });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to update settings.' });
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const addEmployee = async () => {
    if (!isAdmin || !newEmployee.id || !newEmployee.name) return;
    try {
      await setDoc(doc(db, 'employees', newEmployee.id), {
        ...newEmployee,
        role: 'Staff',
        grade: 'Member',
        targetFY: 0,
        status: 'active',
        addedAt: serverTimestamp()
      });
      setNewEmployee({ id: '', name: '' });
      setStatus({ type: 'success', message: `Employee ${newEmployee.name} registered successfully.` });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to register employee.' });
    }
  };

  const toggleEmployeeStatus = async (id: string, currentStatus: 'active' | 'resigned') => {
    if (!isAdmin) return;
    try {
      const newStatus = currentStatus === 'active' ? 'resigned' : 'active';
      await setDoc(doc(db, 'employees', id), {
        status: newStatus,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setStatus({ 
        type: 'warning', 
        message: `Employee ${id} marked as ${newStatus}.` 
      });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to update employee status.' });
    }
  };

  const removeEmployee = async (id: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, 'employees', id));
      setStatus({ type: 'success', message: 'Employee removed from system.' });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to remove employee.' });
    }
  };

  const deleteRecord = async (id: string) => {
    if (!isAdmin) return;
    if (!window.confirm("Are you sure you want to delete this report entry? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, 'sourcingRecords', id));
      setStatus({ type: 'warning', message: 'Record entry deleted from database.' });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Failed to delete record.' });
    }
  };

  const purgeTestRecords = async () => {
    if (!isPrimaryAdmin) return;
    setIsSyncing(true);
    setStatus({ type: 'warning', message: 'Purging specific test entries...' });
    try {
      const q = query(
        collection(db, 'sourcingRecords'),
        where('employeeId', 'in', ['10268', '11002'])
      );
      const snapshot = await getDocs(q);
      const toDelete = snapshot.docs.filter(d => {
        const data = d.data();
        if (data.employeeId === '10268' && data.date === '2026-04-23' && data.ftdSourcingLakhs === 5) return true;
        if (data.employeeId === '11002' && data.date === '2026-04-22' && data.ftdSourcingLakhs === 15) return true;
        if (data.employeeId === '10268' && data.date === '2026-04-22' && data.ftdSourcingLakhs === 10) return true;
        return false;
      });

      const batch = writeBatch(db);
      toDelete.forEach(d => batch.delete(d.ref));
      await batch.commit();
      
      setStatus({ type: 'success', message: `Purged ${toDelete.length} test records.` });
      setTimeout(() => setStatus(null), 3000);
    } catch (e) {
      setStatus({ type: 'error', message: 'Purge failed.' });
    } finally {
      setIsSyncing(false);
    }
  };

  // Records and Last Record Listener
  useEffect(() => {
    if (!user) return;

    // Personal Records
    const q = query(
      collection(db, 'sourcingRecords'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc'),
      limit(20)
    );

    const unsubscribePersonal = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SourcingRecord));
      // Local reinforcement: strictly order by date then createdAt if same date
      const sorted = [...data].sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
      });
      setRecords(sorted);
    });

    // Manager View: All Records
    let unsubscribeAll = () => {};
    if (isAdmin) {
      const qAll = query(
        collection(db, 'sourcingRecords'),
        orderBy('date', 'desc'),
        limit(100)
      );
      unsubscribeAll = onSnapshot(qAll, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SourcingRecord));
        const sortedAll = [...data].sort((a, b) => {
          if (b.date !== a.date) return b.date.localeCompare(a.date);
          return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
        });
        setAllRecords(sortedAll);
      });
    }

    return () => {
      unsubscribePersonal();
      unsubscribeAll();
    };
  }, [user, isAdmin]);

  // Auto-fill Employee Name from Directory
  useEffect(() => {
    const matched = masterEmployees.find(e => e.id === form.employeeId);
    if (matched) {
      if (matched.name !== form.employeeName) {
        setForm(prev => ({ 
          ...prev, 
          employeeName: matched.name
        }));
      }
    }
  }, [form.employeeId, masterEmployees]);

  // Derived Admin Data: Who submitted today?
  const today = new Date().toISOString().split('T')[0];
  const uniqueEmployees = Array.from(new Set(allRecords.map(r => r.employeeId)))
    .map(id => {
      const latest = allRecords.find(r => r.employeeId === id);
      return { id, name: latest?.employeeName || 'Unknown', hasSubmittedToday: allRecords.some(r => r.employeeId === id && r.date === today) };
    });
  
  const pendingCount = uniqueEmployees.filter(e => !e.hasSubmittedToday).length;
  const submittedCount = uniqueEmployees.filter(e => e.hasSubmittedToday).length;

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  
  const totalTeamBaseline = masterEmployees.reduce((sum, emp) => {
    if (emp.status === 'resigned') return sum;
    return sum + (emp.monthlyBudgets?.[currentMonthKey]?.achieved || 0);
  }, 0);

  // New aggregate totals for Admin View
  const totalFtdSourcing = allRecords
    .filter(r => r.date === today)
    .reduce((sum, r) => sum + (r.ftdSourcingLakhs || 0), 0);

  const totalMtdSourcing = masterEmployees.reduce((sum, emp) => {
    if (emp.status === 'resigned') return sum;
    const baseline = emp.monthlyBudgets?.[currentMonthKey]?.achieved || 0;
    
    const latestRecord = allRecords.find(r => r.employeeId === emp.id);
    if (latestRecord) {
      const recDate = new Date(latestRecord.date);
      if (recDate.getMonth() === now.getMonth() && recDate.getFullYear() === now.getFullYear()) {
        return sum + Math.max(latestRecord.mtdSourcingLakhs || 0, baseline);
      }
    }
    return sum + baseline;
  }, 0);

  const totalFtdAa = allRecords
    .filter(r => r.date === today)
    .reduce((sum, r) => sum + (r.ftdAaNops || 0), 0);

  const totalMtdAa = masterEmployees.reduce((sum, emp) => {
    if (emp.status === 'resigned') return sum;
    const latestRecord = allRecords.find(r => r.employeeId === emp.id);
    if (latestRecord) {
      const now = new Date();
      const recDate = new Date(latestRecord.date);
      if (recDate.getMonth() === now.getMonth() && recDate.getFullYear() === now.getFullYear()) {
        return sum + (latestRecord.mtdAaNops || 0);
      }
    }
    return sum;
  }, 0);

  // Fetch last record for specific employee if ID changes
  const fetchLastRecordForEmployee = useCallback(async (empId: string) => {
    if (!empId || !user) return;
    
    // Admins can see history across all users, regular users only their own
    let q;
    if (isAdmin) {
      q = query(
        collection(db, 'sourcingRecords'),
        where('employeeId', '==', empId),
        orderBy('date', 'desc'),
        limit(1)
      );
    } else {
      q = query(
        collection(db, 'sourcingRecords'),
        where('userId', '==', user.uid),
        where('employeeId', '==', empId),
        orderBy('date', 'desc'),
        limit(1)
      );
    }

    try {
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const data = snapshot.docs[0].data() as any;
        const history = { id: snapshot.docs[0].id, ...data } as SourcingRecord;
        setActiveEmpHistory(history);
        
        // AUTO-FILL: If employee name is empty, fill it from history
        setForm(prev => ({
          ...prev,
          employeeName: prev.employeeName || history.employeeName
        }));
      } else {
        setActiveEmpHistory(null);
      }
    } catch (error) {
      console.error("Error fetching emp history", error);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (form.employeeId.length > 4) {
      // Clear previous name if the ID is definitely changing, but don't clear if user is just typing
      // A better way: only fetch history. If found, update name.
      fetchLastRecordForEmployee(form.employeeId);
    } else {
      setActiveEmpHistory(null);
      // If user clears the ID, we clear the name too
      if (form.employeeId === '') {
        setForm(prev => ({ ...prev, employeeName: '' }));
      }
    }
  }, [form.employeeId, fetchLastRecordForEmployee]);

  // Derived Chart Data: Team MTD Trend for the Month
  const teamMtdTrend = [...allRecords]
    .filter(r => {
      const recDate = new Date(r.date);
      const now = new Date();
      return recDate.getMonth() === now.getMonth() && recDate.getFullYear() === now.getFullYear();
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .reduce((acc: any[], current) => {
      const existing = acc.find(item => item.date === current.date);
      if (existing) {
        existing.dailyLakhs += (current.ftdSourcingLakhs || 0);
        existing.dailyAa += (current.ftdAaNops || 0);
      } else {
        acc.push({ 
          date: current.date, 
          dailyLakhs: current.ftdSourcingLakhs || 0, 
          dailyAa: current.ftdAaNops || 0 
        });
      }
      return acc;
    }, [])
    .reduce((acc: any[], current, idx) => {
      // Calculate running total for MTD starting from the team baseline for this month
      const prevMtdLakhs = idx > 0 ? acc[idx - 1].mtdLakhs : totalTeamBaseline;
      const prevMtdAa = idx > 0 ? acc[idx - 1].mtdAa : 0;
      
      acc.push({
        ...current,
        mtdLakhs: Number((prevMtdLakhs + current.dailyLakhs).toFixed(2)),
        mtdAa: prevMtdAa + current.dailyAa
      });
      return acc;
    }, []);

  const downloadCSV = () => {
    if (allRecords.length === 0) return;
    
    const headers = [
      "Date", "Employee Name", "Emp ID", "No of BR", "Visited BR Codes", 
      "FTD Business in Lakhs", "MTD Business in Lakhs", "FTD Arogya Advanced", "MTD Arogya Advanced", "FTD PAI - 2K", "MTD PAI - 2K", 
      "FTD PAI - 3K", "MTD PAI - 3K", "New Customers"
    ];

    const rows = allRecords.map(r => [
      r.date, r.employeeName, r.employeeId, r.numBr, `"${r.visitedBrCodes}"`,
      r.ftdSourcingLakhs, r.mtdSourcingLakhs, r.ftdAaNops, r.mtdAaNops,
      r.ftd2kNops, r.mtd2kNops, r.ftd3kNops, r.mtd23kNops, r.newCustomersExplained
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `sourcing_report_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // MTD Calculation Logic
  const getMTD = (currentFTD: number, field: keyof SourcingRecord) => {
    // Get baseline achievement from masterEmployees for the current month
    const currentDate = new Date(form.date);
    const currentMonthKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
    const masterInfo = masterEmployees.find(e => e.id === form.employeeId);
    
    // Only 'mtdSourcingLakhs' currently has a baseline 'achieved' value in master report
    const baselineValue = field === 'mtdSourcingLakhs' 
      ? (masterInfo?.monthlyBudgets?.[currentMonthKey]?.achieved || 0) 
      : 0;

    if (!activeEmpHistory) return baselineValue + currentFTD;
    
    // Safety: If the last record is for the SAME day as current form,
    // we should NOT add to it (this would double count if user re-opens form for same day)
    // However, duplicate protection usually prevents this.
    const lastDateStr = activeEmpHistory.date;
    const formDateStr = form.date;
    
    // Reset MTD if it's a new month
    const lastDate = new Date(activeEmpHistory.date);
    const isNewMonth = lastDate.getMonth() !== currentDate.getMonth() || lastDate.getFullYear() !== currentDate.getFullYear();
    
    if (isNewMonth) return baselineValue + currentFTD;

    // If history is from today, don't add to it (prevents double counting on same-day submissions)
    if (lastDateStr === formDateStr) {
       // This implies the user is trying to submit a second time for today.
       return (Number(activeEmpHistory[field]) || 0) + currentFTD;
    }
    
    const prevMTD = Number(activeEmpHistory[field]) || 0;
    return prevMTD + currentFTD;
  };

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = () => signOut(auth);

  const checkDuplicate = async () => {
    if (!user) return true;
    const q = query(
      collection(db, 'sourcingRecords'),
      where('userId', '==', user.uid),
      where('employeeId', '==', form.employeeId),
      where('date', '==', form.date)
    );
    const snapshot = await getDocs(q);
    return !snapshot.empty;
  };

  const formatWhatsAppMessage = (r: SourcingRecord) => {
    return `*DAILY SOURCING REPORT*
--------------------------
📅 *DATE:* ${r.date}
👤 *EMPLOYEE:* ${r.employeeName}
🆔 *EMP ID:* ${r.employeeId}
🏢 *NUMBER OF BR:* ${r.numBr}
📍 *VISITED BR CODE:* ${r.visitedBrCodes}
💰 *FTD SOURCING:* ₹${r.ftdSourcingLakhs} LAKHS
📈 *MTD SOURCING:* ₹${r.mtdSourcingLakhs} LAKHS
💎 *FTD Arogya Advanced NOPS:* ${r.ftdAaNops}
📊 *MTD Arogya Advanced NOPS:* ${r.mtdAaNops}
🥈 *FTD 2K NOPS:* ${r.ftd2kNops}
🥉 *MTD 2K NOPS:* ${r.mtd2kNops}
🥇 *FTD 3K NOPS:* ${r.ftd3kNops}
🏆 *MTD 23K NOPS:* ${r.mtd23kNops}
🤝 *NEW CUSTOMERS:* ${r.newCustomersExplained}
--------------------------`.trim();
  };

  const copyToClipboard = async (r: SourcingRecord) => {
    const text = formatWhatsAppMessage(r);
    try {
      await navigator.clipboard.writeText(text);
      setStatus({ type: 'success', message: 'Formatted report copied to clipboard!' });
      setTimeout(() => setStatus(null), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  const shareToWhatsApp = (r: SourcingRecord, directNumber?: string) => {
    const text = encodeURIComponent(formatWhatsAppMessage(r));
    const phone = directNumber ? directNumber.replace(/\D/g, '') : '';
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setStatus(null);

    // 0. Verify Employee ID in Master List and Status
    const masterInfo = masterEmployees.find(e => e.id === form.employeeId);
    if (!masterInfo) {
      setStatus({ 
        type: 'error', 
        message: `Unauthorized Access: Employee ID "${form.employeeId}" is not registered in the system. Please contact your manager.` 
      });
      setSubmitting(false);
      return;
    }
    if (masterInfo.status === 'resigned') {
      setStatus({ 
        type: 'error', 
        message: `Submission Blocked: Employee ID "${form.employeeId}" has resigned and is no longer authorized to submit reports.` 
      });
      setSubmitting(false);
      return;
    }

    // 1. Check Duplicates
    const isDuplicate = await checkDuplicate();
    if (isDuplicate) {
      setStatus({ type: 'warning', message: 'Error: Entry already exists for this employee on this date.' });
      setSubmitting(false);
      return;
    }

    const mtdSourcingLakhs = getMTD(form.ftdSourcingLakhs, 'mtdSourcingLakhs');
    const mtdAaNops = getMTD(form.ftdAaNops, 'mtdAaNops');
    const mtd2kNops = getMTD(form.ftd2kNops, 'mtd2kNops');
    const mtd23kNops = getMTD(form.ftd3kNops, 'mtd23kNops');

    const newRecordData = {
      ...form,
      mtdSourcingLakhs,
      mtdAaNops,
      mtd2kNops,
      mtd23kNops,
      userId: user.uid,
      createdAt: serverTimestamp(),
    };

    try {
      const docRef = await addDoc(collection(db, 'sourcingRecords'), newRecordData);
      const finalRecord = { ...newRecordData, id: docRef.id } as SourcingRecord;
      
      setForm({ ...INITIAL_FORM_STATE, employeeName: form.employeeName, employeeId: form.employeeId });
      setStatus({ 
        type: 'success', 
        message: 'Record saved successfully!', 
        lastSubmitted: finalRecord 
      });

      // Auto-trigger WhatsApp sharing if target number is configured
      if (targetWhatsApp) {
        shareToWhatsApp(finalRecord, targetWhatsApp);
      }

      setTimeout(() => setStatus(null), 10000); 
    } catch (error) {
      console.error("Submit failed", error);
      setStatus({ type: 'error', message: 'Failed to save record. Check permissions.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#E4E3E0] flex items-center justify-center font-mono">
        <Loader2 className="w-8 h-8 animate-spin text-[#141414]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#E4E3E0] flex flex-col items-center justify-center p-6 font-mono text-[#141414]">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white border border-[#141414] p-8 shadow-[8px_8px_0px_0px_rgba(20,20,20,1)]"
        >
          <div className="flex items-center gap-3 mb-8 border-b border-[#141414] pb-4">
            <LayoutDashboard className="w-8 h-8" />
            <h1 className="text-xl font-bold tracking-tighter uppercase italic serif">Sales Pulse</h1>
          </div>
          <p className="mb-8 text-sm opacity-70">
            Securely track employee sourcing metrics with real-time MTD calculations and official target synchronization.
          </p>
          <button
            onClick={handleLogin}
            className="w-full bg-[#141414] text-white p-4 font-bold uppercase tracking-widest hover:bg-[#2a2a2a] transition-all flex items-center justify-center gap-2 group"
          >
            Authenticate with Google
            <PlusCircle className="w-4 h-4 group-hover:rotate-90 transition-transform" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#E4E3E0] font-mono text-[#141414] selection:bg-[#141414] selection:text-white">
      {/* Navbar */}
      <nav className="border-b border-[#141414] bg-white sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <LayoutDashboard className="w-6 h-6" />
              <span className="font-bold uppercase tracking-tighter italic serif hidden sm:inline">Sales Pulse v2.0</span>
            </div>
            {isAdmin && (
              <div className="flex border border-[#141414] text-[10px] uppercase font-bold">
                <button 
                  onClick={() => setView('entry')}
                  className={cn("px-4 py-2 border-r border-[#141414] transition-colors", view === 'entry' ? "bg-[#141414] text-white" : "bg-white hover:bg-gray-100")}
                >
                  Report Entry
                </button>
                <button 
                  onClick={() => setView('manager')}
                  className={cn("px-4 py-2 transition-colors", view === 'manager' ? "bg-[#141414] text-white" : "bg-white hover:bg-gray-100")}
                >
                  Admin View
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-[#E4E3E0] px-3 py-1 rounded-full text-xs">
              <UserIcon className="w-3 h-3" />
              <span className="truncate max-w-[120px]">{user.displayName}</span>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2 hover:bg-red-50 text-red-600 transition-colors rounded-full"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {view === 'entry' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Form Section */}
            <div className="lg:col-span-12 xl:col-span-5 space-y-6">
              <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
                      <PlusCircle className="w-5 h-5 text-white" />
                    </div>
                    <h2 className="text-lg font-bold text-slate-800 tracking-tight">New Entry</h2>
                  </div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-100 px-2 py-1 rounded">
                    Sourcing Report
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Calendar className="w-3 h-3" /> Date
                      </label>
                      <input 
                        type="date"
                        required
                        value={form.date || ''}
                        onChange={(e) => setForm({ ...form, date: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-indigo-500" /> Emp ID
                      </label>
                      <div className="relative group">
                        <input 
                          type="text"
                          required
                          placeholder="e.g. 11002"
                          value={form.employeeId || ''}
                          onChange={(e) => setForm({ ...form, employeeId: e.target.value.trim() })}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-bold placeholder:font-normal"
                        />
                        {masterEmployees.some(e => e.id === form.employeeId) && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <UserIcon className="w-3.5 h-3.5 text-indigo-500" /> Employee Name
                    </label>
                    <input 
                      type="text"
                      required
                      readOnly={masterEmployees.some(e => e.id === form.employeeId)}
                      placeholder="Name auto-fills on valid ID"
                      value={form.employeeName || ''}
                      onChange={(e) => setForm({ ...form, employeeName: e.target.value })}
                      className={cn(
                        "w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none transition-all font-medium",
                        masterEmployees.some(e => e.id === form.employeeId) 
                          ? "bg-slate-100 border-transparent text-slate-500 cursor-not-allowed" 
                          : "bg-slate-50 border border-slate-200 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      )}
                    />
                    
                    {form.employeeId && masterEmployees.some(e => e.id === form.employeeId) && (
                      <div className="mt-4"></div>
                    )}

                    {!masterEmployees.some(e => e.id === form.employeeId) && form.employeeId && (
                      <p className="text-[10px] text-rose-500 font-bold uppercase tracking-tight mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Unregistered ID
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Building2 className="w-3 h-3" /> No of BR
                      </label>
                      <input 
                        type="number"
                        required
                        min="0"
                        value={form.numBr || 0}
                        onChange={(e) => setForm({ ...form, numBr: parseInt(e.target.value) || 0 })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Copy className="w-3 h-3" /> BR Codes
                      </label>
                      <input 
                        type="text"
                        placeholder="e.g. B001, B002"
                        value={form.visitedBrCodes || ''}
                        onChange={(e) => setForm({ ...form, visitedBrCodes: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-100">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                        <TrendingUp className="w-3 h-3" /> FTD Business in Lakhs
                      </label>
                      <input 
                        type="number" 
                        step="0.01"
                        required
                        min="0"
                        value={form.ftdSourcingLakhs || 0}
                        onChange={(e) => setForm({ ...form, ftdSourcingLakhs: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-indigo-50/50 border border-indigo-100 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-bold text-indigo-900"
                      />
                    </div>
                    <div className="space-y-1.5 opacity-60">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">MTD Business in Lakhs</label>
                      <div className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700">
                        {getMTD(form.ftdSourcingLakhs, 'mtdSourcingLakhs').toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-gray-500">FTD Arogya Advanced NOPS</label>
                      <input 
                        type="number" 
                        className="w-full px-3 py-2 border border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414] text-sm"
                        value={form.ftdAaNops || 0}
                        onChange={e => setForm({...form, ftdAaNops: parseInt(e.target.value) || 0})}
                      />
                    </div>
                    <div className="space-y-1 opacity-60">
                      <label className="text-[10px] uppercase font-bold text-gray-500 text-right block">MTD Arogya Advanced NOPS</label>
                      <div className="w-full px-3 py-2 border border-dashed border-[#141414] text-sm bg-gray-50 text-right font-bold">
                        {getMTD(form.ftdAaNops, 'mtdAaNops')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-gray-500">FTD PAI - 2K NOPS</label>
                      <input 
                        type="number" 
                        className="w-full px-3 py-2 border border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414] text-sm"
                        value={form.ftd2kNops || 0}
                        onChange={e => setForm({...form, ftd2kNops: parseInt(e.target.value) || 0})}
                      />
                    </div>
                    <div className="space-y-1 opacity-60">
                      <label className="text-[10px] uppercase font-bold text-gray-500 text-right block">MTD PAI - 2K NOPS</label>
                      <div className="w-full px-3 py-2 border border-dashed border-[#141414] text-sm bg-gray-50 text-right font-bold">
                        {getMTD(form.ftd2kNops, 'mtd2kNops')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-gray-500">FTD PAI - 3K NOPS</label>
                      <input 
                        type="number" 
                        className="w-full px-3 py-2 border border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414] text-sm"
                        value={form.ftd3kNops || 0}
                        onChange={e => setForm({...form, ftd3kNops: parseInt(e.target.value) || 0})}
                      />
                    </div>
                    <div className="space-y-1 opacity-60">
                      <label className="text-[10px] uppercase font-bold text-gray-500 text-right block">MTD PAI - 3K NOPS</label>
                      <div className="w-full px-3 py-2 border border-dashed border-[#141414] text-sm bg-gray-50 text-right font-bold">
                        {getMTD(form.ftd3kNops, 'mtd23kNops')}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-gray-500">New Customers Explained Today</label>
                    <input 
                      type="number" 
                      className="w-full px-3 py-2 border border-[#141414] focus:outline-none focus:ring-1 focus:ring-[#141414] text-sm"
                      value={form.newCustomersExplained || 0}
                      onChange={e => setForm({...form, newCustomersExplained: parseInt(e.target.value) || 0})}
                    />
                  </div>

                  <button 
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-indigo-600 text-white rounded-xl py-3.5 font-bold text-sm shadow-lg shadow-indigo-200 hover:bg-indigo-700 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>Submit Entry <PlusCircle className="w-4 h-4" /></>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-1.5 opacity-30 text-[9px] uppercase font-bold tracking-tighter">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Secure submission active
                  </div>

                  <AnimatePresence>
                    {status && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className={cn(
                          "p-4 rounded-xl flex flex-col gap-3",
                          status.type === 'success' ? "bg-emerald-50 text-emerald-800 border border-emerald-100" : 
                          status.type === 'warning' ? "bg-amber-50 text-amber-800 border-amber-100" : 
                          "bg-rose-50 text-rose-800 border border-rose-100"
                        )}
                      >
                        <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-tight leading-tight">
                          {status.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : 
                           status.type === 'warning' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : 
                           <XCircle className="w-4 h-4 shrink-0" />}
                          {status.message}
                        </div>
                        {status.type === 'success' && status.lastSubmitted && (
                          <button 
                            onClick={() => shareToWhatsApp(status.lastSubmitted!)}
                            className="w-full bg-emerald-600 text-white py-2.5 rounded-lg flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors text-xs font-bold shadow-md shadow-emerald-200"
                          >
                            <Share2 className="w-3 h-3" /> Share THIS Report to WhatsApp
                          </button>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </form>
              </section>
            </div>

            {/* Right Column: Stats & Recent List Section */}
            <div className="lg:col-span-12 xl:col-span-7 space-y-8">
              {/* Quick Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {(() => {
                  const emp = masterEmployees.find(e => e.id === form.employeeId);
                  const now = new Date();
                  const currentMonth = now.getMonth();
                  const currentYear = now.getFullYear();
                  const fiscalStart = new Date(currentMonth < 3 ? currentYear - 1 : currentYear, 3, 1);
                  const currentMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
                  const monthlyTarget = emp?.monthlyBudgets?.[currentMonthKey]?.budget || (emp?.targetFY || 0) / 12;
                  
                  // Filter records for this employee
                  const empRecords = allRecords.filter(r => r.employeeId === form.employeeId);
                  
                  // MTD Calculation
                  const liveMonthActual = empRecords
                    .filter(r => {
                      const d = new Date(r.date);
                      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
                    })
                    .reduce((sum, r) => sum + (r.ftdSourcingLakhs || 0), 0);
                  
                  const baselineMonthActual = emp?.monthlyBudgets?.[currentMonthKey]?.achieved || 0;
                  const monthActual = liveMonthActual + baselineMonthActual;
                  const monthAchievement = monthlyTarget > 0 ? (monthActual / monthlyTarget) * 100 : 0;
                  
                  // YTD Calculation
                  const liveYtdActual = empRecords
                    .filter(r => new Date(r.date) >= fiscalStart)
                    .reduce((sum, r) => sum + (r.ftdSourcingLakhs || 0), 0);
                  
                  let baselineYtdActual = 0;
                  if (emp?.monthlyBudgets) {
                    Object.keys(emp.monthlyBudgets).forEach(key => {
                      if (new Date(key + "-01") >= fiscalStart) {
                        baselineYtdActual += emp.monthlyBudgets![key].achieved || 0;
                      }
                    });
                  }
                  
                  const ytdActual = liveYtdActual + baselineYtdActual;
                  const ytdAchievement = (emp?.targetFY || 0) > 0 ? (ytdActual / (emp?.targetFY || 0)) * 100 : 0;
                  
                  return [
                    { label: 'MTD Business in Lakhs', val: `${monthActual.toFixed(2)} / ${monthlyTarget.toFixed(2)} (${monthAchievement.toFixed(1)}%)`, icon: TrendingUp, color: 'indigo' },
                    { label: 'YTD Achievement', val: `${ytdActual.toFixed(2)} / ${(emp?.targetFY || 0).toFixed(2)} (${ytdAchievement.toFixed(1)}%)`, icon: Target, color: 'emerald' },
                  ].map((stat, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-all text-center group">
                      <div className={cn(
                        "w-10 h-10 rounded-xl mb-4 flex items-center justify-center mx-auto transition-transform group-hover:scale-110",
                        stat.color === 'indigo' ? "bg-indigo-50 text-indigo-600" : "bg-emerald-50 text-emerald-600"
                      )}>
                        <stat.icon className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-bold text-slate-800 tracking-tight">{stat.val}</div>
                      <div className="text-[10px] uppercase font-bold text-slate-400 tracking-widest mt-2">{stat.label}</div>
                    </div>
                  ));
                })()}
              </div>

              <AdSlot type="horizontal" />

              <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="flex items-center justify-between p-6 border-b border-slate-100 bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <History className="w-5 h-5 text-slate-600" />
                    <h2 className="text-lg font-bold text-slate-800 tracking-tight">Recent Activity</h2>
                  </div>
                  {records.length > 0 && (
                    <button 
                      onClick={() => shareToWhatsApp(records[0])}
                      className="flex items-center gap-2 text-[10px] font-bold uppercase bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800 active:scale-95 transition-all shadow-sm"
                    >
                      <Share2 className="w-3 h-3" /> Latest to WhatsApp
                    </button>
                  )}
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] uppercase font-bold text-slate-400">
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Employee</th>
                        <th className="px-6 py-4 text-right">Sourcing</th>
                        <th className="px-6 py-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {records.length > 0 ? (
                        records.map((record) => (
                          <tr key={record.id} className="hover:bg-slate-50/50 active:bg-slate-100 transition-colors">
                            <td className="px-6 py-4 font-medium text-slate-600">{record.date}</td>
                            <td className="px-6 py-4">
                              <div className="flex flex-col">
                                <span className="font-bold text-slate-900">{record.employeeName}</span>
                                <span className="text-[10px] text-slate-400 uppercase font-bold">{record.employeeId}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <span className="font-bold text-slate-900">₹{record.ftdSourcingLakhs.toFixed(2)}L</span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-3">
                                <button 
                                  onClick={() => copyToClipboard(record)}
                                  className="text-slate-400 hover:text-slate-900 p-2 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 transition-all"
                                  title="Copy Text"
                                >
                                  <Copy className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={() => shareToWhatsApp(record)} 
                                  className="text-emerald-500 hover:text-emerald-700 p-2 rounded-lg hover:bg-emerald-50 border border-transparent hover:border-emerald-100 transition-all font-bold"
                                  title="Forward report"
                                >
                                  <Share2 className="w-4 h-4" />
                                </button>
                                {isAdmin && (
                                  <button 
                                    onClick={() => deleteRecord(record.id!)} 
                                    className="text-slate-300 hover:text-rose-500 p-2 rounded-lg hover:bg-rose-50 transition-all"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-6 py-12 text-center text-slate-400 italic">No reports found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Manager Sub-Navigation */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex flex-1 gap-1">
                <button 
                  onClick={() => setManagerSubView('overview')}
                  className={cn(
                    "flex-1 sm:flex-none px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all",
                    managerSubView === 'overview' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Real-time Overview
                </button>
                <button 
                  onClick={() => setManagerSubView('performance')}
                  className={cn(
                    "flex-1 sm:flex-none px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all",
                    managerSubView === 'performance' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100" : "text-slate-400 hover:text-slate-600 hover:bg-slate-50"
                  )}
                >
                  Performance Analytics
                </button>
              </div>
              <button 
                onClick={downloadCSV}
                className="flex items-center justify-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-all text-xs font-bold shadow-sm"
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>

            {managerSubView === 'overview' ? (
              <>
                {/* Header with Title */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-bold text-slate-900 tracking-tight leading-tight uppercase italic">Live Sourcing Feed</h2>
                    <p className="text-slate-500 text-sm mt-1">Real-time team performance overview</p>
                  </div>
                </div>

            {/* Manager Dashboard Content */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
              {[
                { label: 'Today FTD', val: `₹${totalFtdSourcing.toFixed(2)}L`, color: 'indigo' },
                { label: 'Team MTD', val: `₹${totalMtdSourcing.toFixed(2)}L`, color: 'emerald' },
                { label: 'Today Arogya Advanced', val: totalFtdAa, color: 'amber' },
                { label: 'Month Arogya Advanced', val: totalMtdAa, color: 'rose' },
                { label: 'Team Size', val: uniqueEmployees.length, color: 'slate' },
              ].map((stat, i) => (
                <div key={i} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-all">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">{stat.label}</div>
                  <div className="text-2xl font-bold text-slate-800 tracking-tight">{stat.val}</div>
                  <div className={cn(
                    "h-1 w-8 rounded-full mt-4",
                    stat.color === 'indigo' ? "bg-indigo-500" :
                    stat.color === 'emerald' ? "bg-emerald-500" :
                    stat.color === 'amber' ? "bg-amber-500" :
                    stat.color === 'rose' ? "bg-rose-500" :
                    "bg-slate-500"
                  )} />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Performance Chart */}
              <div className="lg:col-span-12">
                <section className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                      <BarChart3 className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 tracking-tight">Team Performance</h3>
                      <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Monthly MTD Accumulation</p>
                    </div>
                  </div>
                  <div className="h-[400px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={teamMtdTrend}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis 
                          dataKey="date" 
                          fontSize={10} 
                          tickLine={false} 
                          axisLine={false} 
                          tick={{ fill: '#94a3b8', fontWeight: 600 }}
                          dy={10}
                        />
                        <YAxis 
                          fontSize={10} 
                          tickLine={false} 
                          axisLine={false} 
                          tick={{ fill: '#94a3b8', fontWeight: 600 }}
                        />
                        <RechartsTooltip 
                          contentStyle={{ 
                            backgroundColor: '#1e293b', 
                            border: 'none', 
                            borderRadius: '12px', 
                            color: '#fff',
                            fontSize: '12px',
                            boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)'
                          }}
                          itemStyle={{ color: '#fff' }}
                          cursor={{ fill: '#f1f5f9' }}
                        />
                        <Legend wrapperStyle={{ paddingTop: '32px', fontSize: '11px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                        <Bar dataKey="mtdLakhs" name="Team Total MTD (Lakhs)" fill="#4f46e5" radius={[6, 6, 0, 0]} barSize={40} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <div className="lg:col-span-12 xl:col-span-4 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-6 pb-4 border-b border-slate-50">Submission Status (Today)</h3>
                  <div className="space-y-4">
                    {uniqueEmployees.map(emp => (
                      <div key={emp.id} className="flex items-center justify-between group">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs",
                            emp.hasSubmittedToday ? "bg-emerald-50 text-emerald-600" : "bg-slate-50 text-slate-400"
                          )}>
                            {emp.name.split(' ').map(n => n[0]).join('')}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">{emp.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{emp.id}</p>
                          </div>
                        </div>
                        {emp.hasSubmittedToday ? (
                          <div className="bg-emerald-50 text-emerald-600 text-[10px] px-3 py-1 rounded-full font-bold uppercase transition-all shadow-sm shadow-emerald-100">
                            Submitted
                          </div>
                        ) : (
                          <div className="bg-slate-50 text-slate-400 text-[10px] px-3 py-1 rounded-full font-bold uppercase text-center min-w-[70px]">
                            Pending
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <AdSlot type="sidebar" />
              </div>

              <div className="lg:col-span-12 xl:col-span-4">
                <AdSlot type="sidebar" />
                <div className="mt-4 p-6 bg-indigo-900 rounded-2xl text-white shadow-xl shadow-indigo-100 overflow-hidden relative group">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-3xl group-hover:scale-150 transition-transform duration-1000" />
                  <h4 className="text-xs font-bold uppercase tracking-[0.2em] mb-2 opacity-60">System Notification</h4>
                  <p className="text-sm font-medium leading-relaxed">
                    Always verify GPS coordinates before signing off on the day's sourcing report. Accuracy is parameter #1.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-12 xl:col-span-8">
                <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-800 tracking-tight">Team Performance Feed</h2>
                    <div className="flex items-center gap-2">
                       <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Live Updates</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50/50 uppercase font-bold text-slate-400 border-b border-slate-100">
                          <th className="px-6 py-4">Employee</th>
                          <th className="px-6 py-4">Date</th>
                          <th className="px-6 py-3 text-right">Lakhs (In Business)</th>
                          <th className="px-6 py-3 text-right">Arogya Advanced</th>
                          <th className="px-6 py-3 text-right">PAI - 2K/3K</th>
                          <th className="px-6 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {allRecords.map(r => (
                          <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-6 py-4">
                              <div className="flex flex-col">
                                <span className="font-bold text-slate-800">{r.employeeName}</span>
                                <span className="text-[10px] text-slate-400 font-mono">{r.employeeId}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 font-medium text-slate-600">{r.date}</td>
                            <td className="px-6 py-4 text-right font-bold text-slate-900">₹{r.ftdSourcingLakhs.toFixed(2)}L</td>
                            <td className="px-6 py-4 text-right tabular-nums text-slate-600">{r.ftdAaNops}</td>
                            <td className="px-6 py-4 text-right tabular-nums text-slate-600">{r.ftd2kNops} / {r.ftd3kNops}</td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button 
                                  onClick={() => shareToWhatsApp(r)} 
                                  className="text-emerald-500 hover:text-white hover:bg-emerald-500 p-2 rounded-xl transition-all shadow-sm active:scale-95"
                                  title="Forward report"
                                >
                                  <Share2 className="w-4 h-4" />
                                </button>
                                {isAdmin && (
                                  <button 
                                    onClick={() => deleteRecord(r.id!)} 
                                    className="text-slate-200 hover:text-white hover:bg-rose-500 p-2 rounded-xl transition-all shadow-sm active:scale-95"
                                    title="Delete Record"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {allRecords.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-12 text-center text-slate-400 italic">No activity tracked yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <AdSlot type="horizontal" />
              </div>
            </div>

            {/* Access Management (Primary Admin Only) */}
            {isPrimaryAdmin && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 tracking-tight">Access Management</h3>
                    <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Control who can access this dashboard</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Add New Admin */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-700">Grant New Access</h4>
                    <div className="flex gap-2">
                      <input 
                        type="email" 
                        value={newAdminEmail || ''}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="employee@gmail.com"
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                      />
                      <button 
                        onClick={addAdmin}
                        className="bg-indigo-600 text-white p-2.5 rounded-xl hover:bg-indigo-700 transition-all shadow-sm active:scale-95"
                      >
                        <UserPlus className="w-5 h-5" />
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400">Note: Employees must use this Google email to sign in.</p>
                  </div>

                  {/* Existing Admins List */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-700">Authorized Personnel</h4>
                    <div className="space-y-2 max-h-[150px] overflow-y-auto pr-2">
                       {/* Include primary admin in the list visually for clarity */}
                       <div className="flex items-center justify-between bg-indigo-50 px-4 py-2 rounded-lg border border-indigo-100">
                         <span className="text-xs font-bold text-indigo-700">{PRIMARY_ADMIN} (Owner)</span>
                         <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
                       </div>
                       {authorizedAdmins.filter(e => e !== PRIMARY_ADMIN).map(email => (
                         <div key={email} className="flex items-center justify-between bg-slate-50 px-4 py-2 rounded-lg border border-slate-100">
                           <span className="text-xs font-medium text-slate-600">{email}</span>
                           <button 
                             onClick={() => removeAdmin(email)}
                             className="text-slate-400 hover:text-red-500 transition-colors p-1"
                             title="Revoke access"
                           >
                             <Trash2 className="w-3.5 h-3.5" />
                           </button>
                         </div>
                       ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Employee Directory Management (Admins Only) */}
            {isAdmin && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 tracking-tight">Employee Directory</h3>
                    <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Manage authorized staff IDs</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Register Employee */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-700">Register New Staff</h4>
                    <div className="space-y-3">
                      <div className="flex flex-col gap-2">
                        <input 
                          type="text" 
                          placeholder="Employee ID (e.g. 11002)"
                          value={newEmployee.id || ''}
                          onChange={(e) => setNewEmployee({ ...newEmployee, id: e.target.value })}
                          className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-mono"
                        />
                        <input 
                          type="text" 
                          placeholder="Full Name"
                          value={newEmployee.name || ''}
                          onChange={(e) => setNewEmployee({ ...newEmployee, name: e.target.value })}
                          className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
                        />
                      </div>
                      <button 
                        onClick={addEmployee}
                        disabled={!newEmployee.id || !newEmployee.name}
                        className="w-full bg-emerald-600 text-white py-2.5 rounded-xl hover:bg-emerald-700 transition-all shadow-sm font-bold text-xs uppercase tracking-widest disabled:opacity-50"
                      >
                        Register Employee
                      </button>
                    </div>
                  </div>

                  {/* Directory List */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-bold text-slate-700">Authorized IDs</h4>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                       {masterEmployees.map(emp => (
                         <div key={emp.id} className={cn(
                           "flex items-center justify-between px-4 py-3 rounded-lg border transition-all group",
                           emp.status === 'resigned' ? "bg-slate-50 border-slate-100 opacity-60" : "bg-white border-slate-100 shadow-sm border-l-4 border-l-emerald-500"
                         )}>
                           <div className="flex flex-col gap-0.5">
                             <div className="flex items-center gap-2">
                               <span className={cn("text-xs font-bold", emp.status === 'resigned' ? "text-slate-400 line-through" : "text-slate-700")}>
                                 {emp.name}
                               </span>
                               {emp.status === 'resigned' && (
                                 <span className="text-[8px] font-bold bg-slate-200 text-slate-500 px-1.5 py-0.5 rounded uppercase tracking-wider">Resigned</span>
                               )}
                             </div>
                             <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                               <span className="text-[10px] font-mono text-slate-400 font-bold">{emp.id}</span>
                             </div>
                           </div>
                           <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button 
                               onClick={() => toggleEmployeeStatus(emp.id, emp.status)}
                               className={cn(
                                 "p-1.5 rounded-lg transition-colors",
                                 emp.status === 'resigned' ? "text-emerald-500 hover:bg-emerald-50" : "text-amber-500 hover:bg-amber-50"
                               )}
                               title={emp.status === 'active' ? "Mark as Resigned" : "Activate Employee"}
                             >
                               <AlertCircle className="w-4 h-4" />
                             </button>
                             <button 
                               onClick={() => removeEmployee(emp.id)}
                               className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-all"
                               title="Permanently Delete"
                             >
                               <Trash2 className="w-3.5 h-3.5" />
                             </button>
                           </div>
                         </div>
                       ))}
                       {masterEmployees.length === 0 && (
                         <p className="text-[10px] text-slate-400 italic">No employees registered yet.</p>
                       )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* System Configuration (Admins Only) */}
            {isAdmin && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                    <Share2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 tracking-tight">Auto-Reporting Configuration</h3>
                    <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Configure automated WhatsApp delivery</p>
                  </div>
                </div>

                <div className="max-w-xl space-y-6">
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                      <Target className="w-3.5 h-3.5" /> Target WhatsApp Number
                    </label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        value={targetWhatsApp || ''}
                        onChange={(e) => setTargetWhatsApp(e.target.value)}
                        placeholder="e.g. 919876543210 (with country code)"
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-mono"
                      />
                      <button 
                        onClick={updateSettings}
                        disabled={isUpdatingSettings}
                        className="bg-indigo-600 text-white px-6 py-3 rounded-xl hover:bg-indigo-700 transition-all shadow-sm font-bold text-xs uppercase tracking-widest disabled:opacity-50"
                      >
                        {isUpdatingSettings ? 'Saving...' : 'Update Settings'}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed italic">
                      If configured, every submission will automatically open WhatsApp with this recipient pre-selected.
                      Format: Include country code without "+" or "00" (e.g., 91 for India).
                    </p>
                  </div>
                  
                  {isPrimaryAdmin && (
                    <div className="pt-6 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-slate-800">Master Data Synchronization</h4>
                        <p className="text-[10px] text-slate-400 mt-1 uppercase italic tracking-wider">Sync official FY 26-27 targets from report</p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={purgeTestRecords}
                          disabled={isSyncing}
                          className="flex items-center gap-2 bg-rose-600 text-white px-4 py-3 rounded-xl hover:bg-rose-700 transition-all text-xs font-bold shadow-lg disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" /> Purge Test Entries
                        </button>
                        <button 
                          onClick={syncOfficialSalesPulseData}
                          disabled={isSyncing}
                          className="flex items-center gap-2 bg-slate-900 text-white px-6 py-3 rounded-xl hover:bg-slate-800 transition-all text-xs font-bold shadow-lg disabled:opacity-50"
                        >
                          {isSyncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />} 
                          Sync Dashboard Data
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* Performance Dashboard Content */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* YTD Cumulative Achievement */}
                  <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                    <div className="flex items-center justify-between mb-8">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                          <TrendingUp className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-slate-800 tracking-tight">Financial Year Achievement (YTD)</h3>
                          <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Actual vs Budget (Pro-rated)</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">FY 26-27 Target</p>
                        <p className="text-xl font-bold text-slate-900 tracking-tighter">₹{masterEmployees.reduce((sum, e) => sum + (e.targetFY || 0), 0).toFixed(0)}L</p>
                      </div>
                    </div>

                    <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={teamMtdTrend}>
                          <defs>
                            <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                              <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="date" fontSize={10} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8' }} dy={10} />
                          <YAxis fontSize={10} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8' }} />
                          <RechartsTooltip />
                          <Area type="monotone" dataKey="mtdLakhs" name="Actual Achievement" stroke="#4f46e5" fillOpacity={1} fill="url(#colorActual)" strokeWidth={3} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Monthly Budget Distribution */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-6 pb-4 border-b border-slate-50">Departmental Contribution</h3>
                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={masterEmployees.filter(e => (e.targetFY || 0) > 0).map(e => ({ name: e.name, value: e.targetFY }))}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {masterEmployees.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#6366f1'][index % 5]} />
                            ))}
                          </Pie>
                          <RechartsTooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 space-y-2">
                       {masterEmployees.slice(0, 3).map((e, index) => (
                         <div key={e.id} className="flex items-center justify-between text-[10px] font-bold">
                           <div className="flex items-center gap-2">
                             <div className="w-2 h-2 rounded-full" style={{ backgroundColor: ['#4f46e5', '#10b981', '#f59e0b'][index % 3] }} />
                             <span className="text-slate-600 uppercase tracking-tighter">{e.name}</span>
                           </div>
                         </div>
                       ))}
                    </div>
                  </div>
                </div>

                {/* Individual Performance Leaderboard */}
                <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="w-10 h-10 rounded-xl bg-indigo-900 text-white flex items-center justify-center">
                      <Star className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 tracking-tight">Top Performers // Monthly Benchmark</h3>
                      <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Achievement % vs Prorated Target</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {masterEmployees.filter(e => e.status === 'active' && (e.targetFY || 0) > 0).map(emp => {
                      const empRecords = allRecords.filter(r => r.employeeId === emp.id);
                      const currentMonth = new Date().getMonth();
                      const currentYear = new Date().getFullYear();
                      
                      const fiscalStart = new Date(currentYear, 3, 1); // April 1st
                      const currentMonthKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
                      
                      // Calculate actual from live daily submissions
                      const liveMonthActual = empRecords
                        .filter(r => {
                          const d = new Date(r.date);
                          return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
                        })
                        .reduce((sum, r) => sum + (r.ftdSourcingLakhs || 0), 0);

                      // Include baseline achievement from official report if provided
                      const baselineMonthActual = emp.monthlyBudgets?.[currentMonthKey]?.achieved || 0;
                      const monthActual = liveMonthActual + baselineMonthActual;

                      const liveYtdActual = empRecords
                        .filter(r => new Date(r.date) >= fiscalStart)
                        .reduce((sum, r) => sum + (r.ftdSourcingLakhs || 0), 0);
                      
                      // Calculate baseline YTD from all previous fiscal months in monthlyBudgets
                      let baselineYtdActual = 0;
                      if (emp.monthlyBudgets) {
                        Object.keys(emp.monthlyBudgets).forEach(key => {
                          if (new Date(key + "-01") >= fiscalStart) {
                            baselineYtdActual += emp.monthlyBudgets![key].achieved || 0;
                          }
                        });
                      }
                      
                      const ytdActual = liveYtdActual + baselineYtdActual;

                      const monthlyTarget = emp.monthlyBudgets?.[currentMonthKey]?.budget || (emp.targetFY || 0) / 12;
                      const monthAchievement = monthlyTarget > 0 ? (monthActual / monthlyTarget) * 100 : 0;
                      const ytdAchievement = (emp.targetFY || 0) > 0 ? (ytdActual / (emp.targetFY || 0)) * 100 : 0;

                      return (
                        <div key={emp.id} className="bg-slate-50 rounded-2xl p-6 border border-slate-100 hover:bg-white hover:shadow-xl hover:shadow-indigo-50/50 transition-all group">
                          <div className="flex items-center justify-between mb-4">
                            <div className={cn(
                              "text-xs font-bold px-2 py-0.5 rounded-full fill-mode-forwards",
                              monthAchievement >= 100 ? "bg-emerald-100 text-emerald-700" : "bg-indigo-100 text-indigo-700"
                            )}>
                              {monthAchievement.toFixed(0)}% MTD
                            </div>
                          </div>
                          <h4 className="text-lg font-bold text-slate-800 tracking-tight group-hover:text-indigo-600 transition-colors uppercase italic">{emp.name}</h4>
                          <p className="text-[10px] text-slate-400 font-mono mb-6">{emp.id}</p>
                          
                          <div className="space-y-4">
                            <div className="bg-white p-4 rounded-xl border border-slate-100 text-center">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Monthly Target</p>
                              <p className="text-sm font-bold text-slate-900 tracking-tight">₹{monthlyTarget.toFixed(2)}L</p>
                            </div>

                            <div>
                              <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider mb-1.5 px-0.5">
                                <span className="text-slate-400">Monthly Gap</span>
                                <span className="text-slate-900">₹{(monthlyTarget - monthActual).toFixed(2)}L Left ({monthAchievement.toFixed(1)}%)</span>
                              </div>
                              <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                                <motion.div 
                                  initial={{ width: 0 }}
                                  animate={{ width: `${Math.min(monthAchievement, 100)}%` }}
                                  className={cn("h-full", monthAchievement >= 100 ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-indigo-500 shadow-[0_0_8px_rgba(79,70,229,0.5)]")}
                                />
                              </div>
                            </div>
                            
                            <div className="flex items-center justify-between pt-4 border-t border-slate-200/50">
                              <div>
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">YTD Actual</p>
                                <p className="text-sm font-bold text-slate-800 tracking-tighter">₹{ytdActual.toFixed(2)}L</p>
                              </div>
                              <div className="text-right">
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">YTD vs FY Target</p>
                                <p className="text-sm font-bold text-slate-800 tracking-tighter">{ytdAchievement.toFixed(1)}%</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="max-w-7xl mx-auto px-4 py-12 text-center">
        <AdSlot type="footer" />
        <p className="text-[10px] uppercase tracking-[0.3em] font-bold text-slate-300 mt-8">
          © 2026 Sourcing Intelligence Platform // Advanced Analytics v2.0
        </p>
      </footer>
    </div>
  );
}
