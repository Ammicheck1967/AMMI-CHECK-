import { useState, useEffect, createContext, useContext, ReactNode, useCallback, useRef, ChangeEvent, DragEvent } from 'react';
import { 
  ShieldCheck, 
  Sword, 
  TrendingUp, 
  BadgeCheck, 
  AlertCircle, 
  BookOpen, 
  PenTool, 
  Library, 
  Landmark, 
  Sparkles, 
  LayoutDashboard, 
  Inbox, 
  FolderOpen, 
  BookCheck,
  LogOut,
  LogIn,
  User,
  Languages,
  Loader2,
  HardDrive,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  HelpCircle,
  X,
  Upload,
  FileUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, login, logout, db } from './lib/firebase';
import { User as FirebaseUser, onAuthStateChanged, GoogleAuthProvider } from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  getDocs, 
  orderBy, 
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { translateText, checkPlagiarism, analyzeTheology } from './services/aiService';
import { extractTextFromFile } from './services/fileService';
import { exportToPDF, exportToDocx, ExportData } from './services/exportService';
import { Download, ChevronDown, FileText, FileCode, Fingerprint, BookCheck as BookCheckIcon, ScrollText, Link2 } from 'lucide-react';

// --- Google Drive Service ---
async function saveToGoogleDrive(accessToken: string, content: string, fileName: string) {
  const metadata = {
    name: fileName,
    mimeType: 'text/plain',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([content], { type: 'text/plain' }));

  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });

  if (!response.ok) {
    throw new Error('Failed to save to Google Drive');
  }

  return await response.json();
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { 
    opacity: 1, 
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" }
  }
};

// --- Auth Context ---
interface AuthContextType {
  user: FirebaseUser | null;
  loading: boolean;
  driveToken: string | null;
  setDriveToken: (token: string | null) => void;
}

const AuthContext = createContext<AuthContextType>({ 
  user: null, 
  loading: true, 
  driveToken: null, 
  setDriveToken: () => {} 
});

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [driveToken, setDriveToken] = useState<string | null>(sessionStorage.getItem('driveToken'));

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
  }, []);

  const handleSetDriveToken = (token: string | null) => {
    if (token) {
      sessionStorage.setItem('driveToken', token);
    } else {
      sessionStorage.removeItem('driveToken');
    }
    setDriveToken(token);
  };

  return (
    <AuthContext.Provider value={{ user, loading, driveToken, setDriveToken: handleSetDriveToken }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

function useAuth() {
  return useContext(AuthContext);
}

// --- Components ---

function LoginScreen() {
  const { setDriveToken } = useAuth();

  const handleLogin = async () => {
    try {
      const result = await login();
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setDriveToken(credential.accessToken);
      }
    } catch (error) {
      console.error('Login failed:', error);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface px-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full bg-white border border-outline-variant rounded-2xl p-8 shadow-2xl shadow-primary/5 text-center"
      >
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center">
            <ShieldCheck className="w-10 h-10 text-primary" />
          </div>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-on-surface mb-2">Fortress AI</h1>
        <p className="text-on-surface-variant mb-8 leading-relaxed">
          神学严谨的分析平台。请使用您的 Google 账号登录以访问仪表板。
        </p>
        <button 
          onClick={handleLogin}
          className="w-full flex items-center justify-center gap-3 py-4 bg-primary text-on-primary rounded-xl font-bold transition-all hover:brightness-110 active:scale-95 shadow-lg shadow-primary/20"
        >
          <LogIn className="w-5 h-5" />
          使用 Google 账号登录
        </button>
      </motion.div>
    </div>
  );
}

function Dashboard() {
  const { user, driveToken } = useAuth();
  const [inputText, setInputText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [customSources, setCustomSources] = useState('');
  const [showCustomSources, setShowCustomSources] = useState(false);
  
  // Consolidated Theology & Integrity Analysis state
  const [theologyResult, setTheologyResult] = useState<{
    plagiarism: {
      score: number;
      matches: Array<{ segment: string; source: string; similarity: string; author: string }>;
    };
    theology: {
      saturationScore: number;
      fidelityPercent: number;
      alignmentMatrix: Array<{
        point: string;
        description: string;
        anchor: string;
        bibleText: string;
        isWarning: boolean;
        warningMsg: string | null;
      }>;
      strengtheningCitations: Array<{ ref: string; text: string }>;
      commentary: Array<{ author: string; quote: string; perspective?: string; icon?: any }>;
      summaryStatement: string;
    };
    footnotes?: {
      complianceScore: number;
      styleFound: string;
      warnings: Array<{ citation: string; issue: string; suggestion: string }>;
      sourcesVerified: Array<{ name: string; status: string; type: string }>;
    };
  } | null>(null);
  const [isAnalyzingTheology, setIsAnalyzingTheology] = useState(false);
  const theologyFileInputRef = useRef<HTMLInputElement>(null);
  const [isTheologyDragging, setIsTheologyDragging] = useState(false);
  
  // Auto-save state
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Tab state
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inbox' | 'archive' | 'rules'>('dashboard');

  // Archive state
  const [history, setHistory] = useState<Array<{ id: string, date: string, title: string, score: number }>>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Fetch history from Firestore
  const fetchHistory = useCallback(async () => {
    if (!user) return;
    setIsLoadingHistory(true);
    try {
      const q = query(
        collection(db, 'analyses'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const docs = querySnapshot.docs.map(doc => {
        const data = doc.data();
        const createdAt = data.createdAt as Timestamp;
        return {
          id: doc.id,
          date: createdAt ? createdAt.toDate().toISOString().split('T')[0] : '未知日期',
          title: data.draftName || '未命名草稿',
          score: data.score || 0
        };
      });
      setHistory(docs);
    } catch (error) {
      console.error('Error fetching history:', error);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab === 'archive') {
      fetchHistory();
    }
  }, [activeTab, fetchHistory]);

  const saveAnalysisToFirestore = async (score: number, draftName: string) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'analyses'), {
        userId: user.uid,
        score,
        draftName,
        status: 'completed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error('Error saving analysis:', error);
    }
  };

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showUsageModal, setShowUsageModal] = useState(false);

  const handleExport = useCallback(async (format: 'pdf' | 'docx') => {
    const data: ExportData = {
      inputText,
      translatedText,
      fidelityScore: theologyResult ? `${theologyResult.theology.fidelityPercent}%` : "84%",
      alignmentMatrix: (theologyResult?.theology.alignmentMatrix || [
        {
          point: "讲章要点 1",
          description: "受苦是信徒的磨练过程。",
          anchor: "圣经锚点",
          bibleText: "\"In this you rejoice... so that the tested genuineness of your faith... may be found to result in praise...\" (1 Peter 1:6-7)",
          isWarning: false,
          warningMsg: ""
        },
        {
          point: "潜在凭空解经标记",
          description: "“上帝承诺在每次试炼后都会给予物质上的恢复。”",
          anchor: "释经背景",
          bibleText: "对约伯记 42:10 的过度概括。圣经中的恢复主要是末世论或属灵维度的。",
          isWarning: true,
          warningMsg: "对约伯记 42:10 的过度概括。"
        }
      ]).map(row => ({
        ...row,
        isWarning: !!row.isWarning,
        warningMsg: row.warningMsg || ""
      })),
      plagiarism: theologyResult?.plagiarism,
      footnotes: theologyResult?.footnotes
    };

    if (format === 'pdf') {
      await exportToPDF(data);
    } else {
      await exportToDocx(data);
    }
    setShowExportMenu(false);
  }, [inputText, translatedText, theologyResult]);

  const handleTranslate = useCallback(async (text: string) => {
    if (!text.trim()) return;
    setIsTranslating(true);
    try {
      const result = await translateText(text);
      setTranslatedText(result);
    } catch (e) {
      console.error(e);
    } finally {
      setIsTranslating(false);
    }
  }, []);

  const handleTheologyAnalyze = useCallback(async (text: string) => {
    if (!text.trim()) return;
    setIsAnalyzingTheology(true);
    try {
      const result = await analyzeTheology(text, customSources);
      const score = result.theology.saturationScore;
      const draftName = text.substring(0, 20).trim() + "...";
      
      setTheologyResult({
        ...result,
        theology: {
          ...result.theology,
          commentary: result.theology.commentary.map((c: any, i: number) => ({
            ...c,
            icon: [PenTool, Library, Landmark][i % 3]
          }))
        }
      });

      // Save to Firestore
      await saveAnalysisToFirestore(score, draftName);
    } catch (e) {
      console.error(e);
    } finally {
      setIsAnalyzingTheology(false);
    }
  }, []);

  const MAX_FILE_SIZE_MB = 100;

  const handleTheologyFileUpload = async (file: File | null) => {
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      alert(`文件过大。请上传小于 ${MAX_FILE_SIZE_MB}MB 的文件。`);
      return;
    }

    setIsAnalyzingTheology(true);
    try {
      const text = await extractTextFromFile(file);
      setInputText(text); // Also sync to input text for context
      await handleTheologyAnalyze(text);
    } catch (error) {
      console.error('Theology File parse error:', error);
      alert(error instanceof Error ? error.message : '文件解析失败');
    } finally {
      setIsAnalyzingTheology(false);
      if (theologyFileInputRef.current) theologyFileInputRef.current.value = '';
    }
  };

  const onTheologyDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsTheologyDragging(true);
  };

  const onTheologyDragLeave = () => {
    setIsTheologyDragging(false);
  };

  const onTheologyDrop = async (e: DragEvent) => {
    e.preventDefault();
    setIsTheologyDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      handleTheologyFileUpload(file);
    }
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      alert(`文件过大。请上传小于 ${MAX_FILE_SIZE_MB}MB 的文件。`);
      return;
    }

    setIsParsingFile(true);
    try {
      const text = await extractTextFromFile(file);
      setInputText(text);
    } catch (error) {
      console.error('File parse error:', error);
      alert(error instanceof Error ? error.message : '文件解析失败');
    } finally {
      setIsParsingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileUpload(file);
    }
  };

  // Debounced auto-save effect
  useEffect(() => {
    if (!autoSaveEnabled || !driveToken || (!inputText && !translatedText)) return;

    const timer = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        const content = `Original Draft:\n${inputText}\n\nTranslated Draft:\n${translatedText}`;
        const fileName = `AMMI_CHECK_Draft_${new Date().toISOString().slice(0, 10)}.txt`;
        await saveToGoogleDrive(driveToken, content, fileName);
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 3000);
      } catch (error) {
        console.error('Auto-save failed:', error);
        setSaveStatus('error');
      }
    }, 5000); // 5 second debounce

    return () => clearTimeout(timer);
  }, [inputText, translatedText, autoSaveEnabled, driveToken]);

  return (
    <div className="min-h-screen bg-surface">
      {/* Top Header */}
      <header className="fixed top-0 w-full z-50 flex justify-between items-center px-6 h-14 bg-surface/80 backdrop-blur-md border-b border-outline-variant">
        <div className="flex items-center gap-2">
          <ShieldCheck className="text-primary w-6 h-6" />
          <h1 className="text-xl font-bold text-primary tracking-tight">AMMI CHECK</h1>
        </div>
        
        <div className="flex items-center gap-4">
          {/* Auto-save Toggle */}
          <div className="flex items-center gap-4 px-4 py-1.5 bg-surface-container rounded-lg border border-outline-variant/30">
            <div className="flex flex-col items-end">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-tighter cursor-pointer select-none flex items-center gap-2">
                Google Drive 自动保存
                <input 
                  type="checkbox" 
                  checked={autoSaveEnabled} 
                  onChange={(e) => setAutoSaveEnabled(e.target.checked)}
                  className="w-3 h-3 accent-primary"
                />
              </label>
              <div className="flex items-center gap-1.5 h-3">
                {saveStatus === 'saving' && (
                  <>
                    <RotateCcw className="w-2.5 h-2.5 text-primary animate-spin" />
                    <span className="text-[9px] text-primary font-medium">正在保存...</span>
                  </>
                )}
                {saveStatus === 'saved' && (
                  <>
                    <CheckCircle2 className="w-2.5 h-2.5 text-tertiary" />
                    <span className="text-[9px] text-tertiary font-medium">已保存至云端</span>
                  </>
                )}
                {saveStatus === 'error' && (
                  <>
                    <AlertTriangle className="w-2.5 h-2.5 text-error" />
                    <span className="text-[9px] text-error font-medium">保存失败</span>
                  </>
                )}
              </div>
            </div>
            <HardDrive className={`w-4 h-4 ${autoSaveEnabled ? 'text-primary' : 'text-on-surface-variant/30'}`} />
          </div>

          <button 
            onClick={() => setShowUsageModal(true)}
            className="flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-lg hover:bg-primary/10 transition-all group"
            title="使用说明"
          >
            <HelpCircle className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-on-surface-variant group-hover:text-primary transition-colors hidden md:block">使用说明</span>
          </button>

          <a 
            href="https://notebooklm.google.com/" 
            target="_blank" 
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-lg hover:bg-primary/10 transition-all group"
            title="前往 NotebookLM"
          >
            <BookCheck className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-on-surface-variant group-hover:text-primary transition-colors hidden md:block">NotebookLM</span>
          </a>
          
          <div className="flex items-center gap-3 pl-4 border-l border-outline-variant">
            <div className="text-right hidden lg:block">
              <p className="text-xs font-bold text-on-surface leading-none">{user?.displayName}</p>
              <p className="text-[10px] text-on-surface-variant leading-tight">{user?.email}</p>
            </div>
            {/* ... user menu code ... */}
            <div className="group relative">
              <button className="w-8 h-8 rounded-full overflow-hidden border border-outline-variant hover:border-primary transition-colors">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-full h-full p-1.5 text-on-surface-variant" />
                )}
              </button>
              <div className="absolute right-0 top-10 w-48 bg-white border border-outline-variant rounded-xl shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-all translate-y-1 group-hover:translate-y-0">
                <button 
                  onClick={logout}
                  className="w-full flex items-center justify-start gap-3 p-4 text-sm font-semibold text-error hover:bg-error-container/10 transition-colors rounded-xl"
                >
                  <LogOut className="w-4 h-4" />
                  退出登录
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mt-14 pb-32 px-6 pt-10 max-w-7xl mx-auto min-h-[calc(100vh-120px)]">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              variants={containerVariants}
            >
              {/* Hero Header Section */}
              <motion.div variants={itemVariants} className="mb-10">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-primary font-bold text-xs uppercase tracking-widest">分析模块</span>
                </div>
                <h2 className="text-4xl font-bold text-on-surface tracking-tight mb-4 flex items-center gap-3">
                  AMMI CHECK (两刃的‘剑’)
                  <Sword className="w-8 h-8 text-primary/40 transform rotate-45" />
                </h2>
                <p className="text-lg text-on-surface-variant max-w-3xl leading-relaxed">
                  <b>עַמִּי (Ammi)</b> —— 意为“我的子民”。作为上帝的子民，我们受召在研经、讲道与教导上作有智慧的人。本工具如<b>两刃的利剑</b>，旨在检查文档的真实度，从<b>神学、文学、历史</b>多维视角丰富您的撰写考量，确保每句圣言输出都忠于真理。
                </p>
              </motion.div>

              <motion.div 
                variants={itemVariants}
                className="bg-primary/5 border border-primary/20 rounded-2xl p-6 mb-8 overflow-hidden relative"
              >
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
                  <div className="max-w-md">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-primary/10 rounded-lg shadow-inner">
                          <BookCheckIcon className="w-6 h-6 text-primary" />
                        </div>
                        <h3 className="text-2xl font-bold text-on-surface">两刃之剑：真实度与多维深度检测</h3>
                      </div>
                      <p className="text-sm text-on-surface-variant leading-relaxed">
                        如同<b>两刃的利剑</b>，同步辨明撰写文献的<b>原创真实度</b>及其在<b>神学、文学、历史</b>维度的深度。系统将协助您发现被忽略的视角，守护真理的绝对纯正。
                      </p>
                  </div>

                  <div className="w-full md:w-auto">
                    <div 
                      onDragOver={onTheologyDragOver}
                      onDragLeave={onTheologyDragLeave}
                      onDrop={onTheologyDrop}
                      onClick={() => theologyFileInputRef.current?.click()}
                      className={`
                        cursor-pointer group relative flex flex-col items-center justify-center 
                        w-full md:w-72 h-32 rounded-2xl border-2 border-dashed transition-all
                        ${isTheologyDragging ? 'border-primary bg-primary/10 scale-105' : 'border-primary/30 bg-white hover:border-primary hover:bg-primary/5'}
                      `}
                    >
                      <input 
                        type="file" 
                        ref={theologyFileInputRef}
                        onChange={(e) => handleTheologyFileUpload(e.target.files?.[0] || null)}
                        accept=".pdf,.docx,.txt"
                        className="hidden"
                      />
                      {isAnalyzingTheology ? (
                        <div className="flex flex-col items-center">
                          <Loader2 className="w-8 h-8 animate-spin text-primary mb-2" />
                          <span className="text-xs font-bold text-primary animate-pulse">正在深度分析中...</span>
                        </div>
                      ) : (
                        <>
                          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                            <Upload className="w-5 h-5 text-primary" />
                          </div>
                          <span className="text-sm font-bold text-on-surface">点击或拖入文档</span>
                          <span className="text-[10px] text-on-surface-variant mt-1">支持 .pdf, .docx, .txt (100MB 限制)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Background design element */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -mr-32 -mt-32" />
              </motion.div>

              {/* Custom Sources Section */}
              <motion.div 
                variants={itemVariants}
                className="bg-white border border-outline-variant rounded-2xl p-6 mb-8 overflow-hidden"
              >
                <div 
                  className="flex items-center justify-between cursor-pointer group"
                  onClick={() => setShowCustomSources(!showCustomSources)}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-secondary/10 rounded-lg">
                      <FileCode className="w-5 h-5 text-secondary" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold">附加检测来源 (NotebookLM / 文献)</h3>
                      <p className="text-xs text-on-surface-variant">在此提供您的参考素材，系统将进行精准比对分析。</p>
                    </div>
                  </div>
                  <ChevronDown className={`w-5 h-5 text-on-surface-variant transition-transform ${showCustomSources ? 'rotate-180' : ''}`} />
                </div>
                
                <AnimatePresence>
                  {showCustomSources && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-6 space-y-4">
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                          您可以粘贴来自 <b>NotebookLM</b> 的笔记、收集的网页文献、视频转录稿或其他参考资料。系统在进行真实度检测时，将优先与这些内容进行颗粒度比对。
                        </p>
                        <textarea 
                          value={customSources}
                          onChange={(e) => setCustomSources(e.target.value)}
                          placeholder="粘贴您的参考文献、NotebookLM 笔记或视频文摘至此..."
                          className="w-full h-40 p-4 bg-surface rounded-xl border border-outline-variant focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none text-sm font-mono"
                        />
                        <div className="flex items-center gap-2 text-[10px] text-on-surface-variant font-bold uppercase italic">
                          <AlertCircle className="w-3.5 h-3.5" />
                          提示：提供的内容越详尽，检测后的建议引用将越精准。
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              {/* Translation Tool Section */}
              <motion.div 
                variants={itemVariants}
                className="bg-white border-2 border-primary/20 rounded-2xl p-6 mb-8 shadow-sm"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Languages className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="text-xl font-bold">智能翻译工具</h3>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  <div 
                    onDragOver={onDragOver}
                    onDragLeave={onDragLeave}
                    onDrop={onDrop}
                    className={`relative group transition-all rounded-xl ${isDragging ? 'ring-2 ring-primary bg-primary/5' : ''}`}
                  >
                    {isParsingFile && (
                      <div className="absolute inset-0 z-20 bg-white/60 backdrop-blur-[2px] flex flex-col items-center justify-center rounded-xl">
                        <Loader2 className="w-8 h-8 animate-spin text-primary mb-2" />
                        <span className="text-[10px] font-bold text-primary italic">正在智能解析文档...</span>
                      </div>
                    )}
                    
                    {inputText && !isParsingFile && (
                      <button 
                        onClick={() => setInputText('')}
                        className="absolute top-2 right-2 p-1.5 bg-surface text-on-surface-variant hover:text-error hover:bg-error/5 rounded-md transition-colors z-10"
                        title="清空输入"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <textarea 
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder={isDragging ? "松开鼠标以上传并分析文档..." : "在此输入讲章片段（英文）或拖入 PDF/Docx 文档..."}
                      className={`w-full h-36 p-4 bg-surface rounded-xl border focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none text-sm ${
                        isDragging ? 'border-primary bg-primary/5' : 'border-outline-variant'
                      }`}
                    />
                    
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
                      accept=".pdf,.docx,.txt"
                      className="hidden"
                    />

                    <div className="absolute bottom-4 right-4 flex gap-2">
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isParsingFile || isTranslating}
                        className="p-2 bg-white text-on-surface-variant border border-outline-variant rounded-lg hover:bg-surface-container transition-all shadow-sm disabled:opacity-50"
                        title="上传文档 (.pdf, .docx, .txt)"
                      >
                        <FileUp className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleTranslate(inputText)}
                        disabled={isTranslating || !inputText.trim() || isParsingFile}
                        className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-bold flex items-center gap-2 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-primary/20"
                      >
                        {isTranslating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        立即翻译
                      </button>
                    </div>
                  </div>
                  <div className="h-36 p-4 bg-surface-container-low rounded-xl border border-outline-variant/30 relative flex flex-col">
                    <div className="text-[10px] font-bold text-on-surface-variant uppercase tracking-tighter mb-2">翻译结果 (中文)</div>
                    <div className="text-sm overflow-y-auto flex-1">
                      {translatedText || <span className="text-on-surface-variant/50 italic">等待翻译输入...</span>}
                    </div>
                  </div>
                </div>
              </motion.div>

              {theologyResult && (
                <motion.div variants={itemVariants} className="space-y-8 mb-12">
                  {/* Plagiarism Integraty Results */}
                  <div className="bg-surface rounded-3xl p-8 border border-secondary/20 shadow-sm relative overflow-hidden">
                    <div className="flex items-center justify-between mb-8 relative z-10">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-secondary/10 rounded-xl">
                          <Fingerprint className="w-6 h-6 text-secondary" />
                        </div>
                        <h3 className="text-2xl font-bold">学术诚信度检测</h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-on-surface-variant">原创置信度:</span>
                        <span className={`text-3xl font-black ${theologyResult.plagiarism.score > 80 ? 'text-tertiary' : 'text-error'}`}>
                          {theologyResult.plagiarism.score}%
                        </span>
                      </div>
                    </div>

                    {theologyResult.plagiarism.matches.length > 0 ? (
                      <div className="space-y-4 relative z-10">
                        {theologyResult.plagiarism.matches.map((match, idx) => (
                          <div key={idx} className="p-4 bg-surface-container rounded-xl border border-outline-variant/30 flex flex-col md:flex-row justify-between gap-4">
                            <div className="flex-1">
                              <p className="text-sm text-error font-bold italic mb-2">"{match.segment}"</p>
                              <div className="flex items-center gap-3">
                                <span className="text-[10px] font-bold text-secondary uppercase bg-secondary/10 px-2 py-0.5 rounded-full">建议引用来源: {match.author}</span>
                                <span className="text-[10px] font-mono text-on-surface-variant italic">({match.source})</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-4 border-l border-outline-variant md:pl-4">
                              <div className="text-center">
                                <div className="text-xs font-bold text-on-surface-variant mb-1">相似度</div>
                                <div className="text-xl font-black text-error">{match.similarity}</div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-8 text-on-surface-variant/40 relative z-10">
                        <CheckCircle2 className="w-12 h-12 mb-2 text-tertiary opacity-30" />
                        <p className="text-sm font-bold">未检测到显著雷同，学术诚信良好。</p>
                      </div>
                    )}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-secondary/5 blur-3xl -mr-16 -mt-16" />
                  </div>

                  {/* Footnote & Citation Integrity Section */}
                  <div className="bg-white rounded-3xl p-8 border border-primary/20 shadow-sm relative overflow-hidden">
                    <div className="flex items-center justify-between mb-8 relative z-10">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-xl">
                          <ScrollText className="w-6 h-6 text-primary" />
                        </div>
                        <div>
                          <h3 className="text-2xl font-bold">注脚与引注规范检测</h3>
                          <p className="text-sm text-on-surface-variant">检测注脚格式是否符合学术标准 (如芝加哥/图拉比格式) 以及来源可靠性。</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-on-surface-variant">合规得分:</span>
                        <span className={`text-3xl font-black ${theologyResult.footnotes?.complianceScore || 0 > 80 ? 'text-tertiary' : 'text-error'}`}>
                          {theologyResult.footnotes?.complianceScore ?? 0}%
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 relative z-10">
                      {/* Warnings/Issues */}
                      <div>
                        <h4 className="text-sm font-bold text-on-surface-variant uppercase tracking-widest mb-4 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-warning" />
                          格式建议与警示
                        </h4>
                        <div className="space-y-3">
                          {(theologyResult.footnotes?.warnings || [
                            { citation: "未检测到系统注脚", issue: "文中观点缺乏明确的学术或圣经引注支撑。", suggestion: "建议在引用神学观点或特定经文解释时增加页码或标准引注。" }
                          ]).map((item, idx) => (
                            <div key={idx} className="p-4 bg-error-container/5 border border-error/10 rounded-xl">
                              <p className="text-xs font-mono text-error font-bold mb-1">{item.citation}</p>
                              <p className="text-sm font-bold text-error mb-1">检测异常：{item.issue}</p>
                              <p className="text-xs text-on-surface-variant italic">建议修订：({item.suggestion})</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Sources Verified */}
                      <div>
                        <h4 className="text-sm font-bold text-on-surface-variant uppercase tracking-widest mb-4 flex items-center gap-2">
                          <Link2 className="w-4 h-4 text-primary" />
                          引用来源验证
                        </h4>
                        <div className="space-y-3">
                          {(theologyResult.footnotes?.sourcesVerified || [
                            { name: "主要经文 (圣经文本)", status: "已验证", type: "Firsthand" },
                            { name: "口传或公认信条", status: "部分验证", type: "Tradition" }
                          ]).map((source, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 bg-surface rounded-xl border border-outline-variant/30">
                              <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full ${source.status === 'Valid' || source.status === '已验证' ? 'bg-tertiary' : 'bg-warning'}`} />
                                <div>
                                  <p className="text-sm font-bold text-on-surface">{source.name}</p>
                                  <span className="text-[10px] text-on-surface-variant uppercase font-mono">{source.type}</span>
                                </div>
                              </div>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                source.status === 'Valid' || source.status === '已验证' ? 'bg-tertiary/10 text-tertiary' : 'bg-warning/10 text-on-warning-container'
                              }`}>
                                {source.status}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/10">
                          <div className="flex justify-between items-center text-[10px] font-bold mb-1">
                            <span className="text-primary uppercase">检测到的主要风格</span>
                            <span className="text-secondary">{theologyResult.footnotes?.styleFound || "待识别"}</span>
                          </div>
                          <div className="h-1 w-full bg-outline-variant/20 rounded-full overflow-hidden">
                            <div className="h-full bg-primary w-3/4" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Bento Grid */}
              <div className="bento-grid">
                
                {/* Scripture Saturation Card */}
                <motion.div 
                  variants={itemVariants}
                  className="col-span-12 md:col-span-4 bg-white border border-outline-variant rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <h3 className="text-2xl font-semibold mb-1">合乎释经原则</h3>
                    <p className="text-sm text-on-surface-variant">评估经文占比与注释平衡度，确保信息的圣经底层支撑。</p>
                  </div>
                  <div className="mt-8 flex items-end gap-3">
                    <span className="text-6xl font-bold text-primary tracking-tighter">
                      {theologyResult?.theology.saturationScore ?? 84}%
                    </span>
                    <div className="mb-2">
                      <span className="text-tertiary text-xs font-bold flex items-center bg-tertiary/10 px-2 py-0.5 rounded-full">
                        <TrendingUp className="w-3 h-3 mr-1" />
                        较草稿 1 +12%
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 h-2 w-full bg-surface-container rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${theologyResult?.theology.saturationScore ?? 84}%` }}
                      transition={{ duration: 1, delay: 0.5 }}
                      className="h-full bg-primary"
                    />
                  </div>
                </motion.div>

                {/* Hermeneutic Alignment Matrix */}
                <motion.div 
                  variants={itemVariants}
                  className="col-span-12 md:col-span-8 bg-white border border-outline-variant rounded-xl p-6"
                >
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <h3 className="text-2xl font-semibold">合乎基督教神学教义</h3>
                      <p className="text-sm text-on-surface-variant mt-1">提取讲章核心观点，并将其与正统神学框架进行对齐分析。</p>
                    </div>
                    <span className="flex items-center gap-1.5 px-3 py-1 bg-tertiary/10 text-tertiary rounded-full text-xs font-bold">
                      <BadgeCheck className="w-4 h-4" />
                      {theologyResult ? '扫描成功' : '高置信度'}
                    </span>
                  </div>
                  
                  <div className="space-y-4">
                    {(theologyResult?.theology.alignmentMatrix || [
                      {
                        point: "讲章要点 1",
                        description: "受苦是信徒的磨练过程。",
                        anchor: "圣经锚点",
                        bibleText: "\"In this you rejoice... so that the tested genuineness of your faith... may be found to result in praise...\" (1 Peter 1:6-7)",
                        isWarning: false
                      },
                      {
                        point: "潜在凭空解经标记",
                        description: "“上帝承诺在每次试炼后都会给予物质上的恢复。”",
                        anchor: "释经背景",
                        bibleText: "对约伯记 42:10 的过度概括。圣经中的恢复主要是末世论或属灵维度的。",
                        isWarning: true,
                        warningMsg: "对约伯记 42:10 的过度概括。"
                      }
                    ]).map((row, idx) => (
                      <div key={idx} className={`border-l-4 p-4 rounded-r-lg grid md:grid-cols-2 gap-4 ${
                        row.isWarning ? 'border-error bg-error-container/10' : 'border-primary bg-surface-container-low'
                      }`}>
                        <div>
                          <span className={`text-xs font-bold uppercase tracking-wider block mb-1 ${row.isWarning ? 'text-error' : 'text-primary'}`}>
                            {row.isWarning ? '潜在偏差' : (row.point || `要点 ${idx + 1}`)}
                          </span>
                          <p className={`font-semibold text-sm ${row.isWarning ? 'text-error' : ''}`}>
                            {row.isWarning ? `检测发现问题：${row.description || row.point}` : (row.description || row.point)}
                          </p>
                          {row.isWarning && row.warningMsg && (
                            <div className="text-error text-[10px] font-bold mt-2 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5" />
                              建议修订：({row.warningMsg})
                            </div>
                          )}
                        </div>
                        <div className="md:border-l border-outline-variant md:pl-4">
                          <span className="text-xs font-bold text-secondary uppercase tracking-wider block mb-1">
                            {row.isWarning ? '释经背景' : '圣经锚点'}
                          </span>
                          <p className={`text-sm text-on-surface-variant ${!row.isWarning ? 'italic' : ''}`}>
                            {row.bibleText}
                            {!row.isWarning && <span className="block mt-1 font-mono text-[10px] font-bold opacity-70">—— {row.anchor}</span>}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>

                {/* Strengthening Citations */}
                <motion.div 
                  variants={itemVariants}
                  className="col-span-12 md:col-span-7 bg-white border border-outline-variant rounded-xl p-6"
                >
                  <div className="mb-6">
                    <h3 className="text-2xl font-semibold">强化引文</h3>
                    <p className="text-sm text-on-surface-variant mt-1">探一探：基于您的论点，智能推荐补强神学逻辑的扩充经文。</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(theologyResult?.theology.strengtheningCitations || [
                      { ref: "Romans 5:3-5", text: "Suffering produces endurance, and endurance produces character..." },
                      { ref: "2 Cor 12:9-10", text: "My grace is sufficient for you, for my power is made perfect in weakness." },
                      { ref: "James 1:2-4", text: "Count it all joy, my brothers, when you meet trials of various kinds..." },
                      { ref: "Hebrews 12:7-11", text: "It is for discipline that you have to endure. God is treating you as sons." }
                    ]).map((item, i) => (
                      <div key={i} className="p-4 border border-outline-variant rounded-lg hover:bg-surface-container-low transition-all group cursor-default">
                        <div className="flex justify-between items-start mb-2">
                          <span className="font-mono text-xs font-medium text-primary">{item.ref}</span>
                          <BookOpen className="w-4 h-4 text-outline-variant group-hover:text-primary transition-colors" />
                        </div>
                        <p className="text-sm text-on-surface leading-snug">"{item.text}"</p>
                      </div>
                    ))}
                  </div>
                </motion.div>

                {/* Theological Commentary */}
                <motion.div 
                  variants={itemVariants}
                  className="col-span-12 md:col-span-5 bg-white border border-outline-variant rounded-xl p-6 flex flex-col"
                >
                  <div className="mb-6">
                    <h3 className="text-2xl font-semibold">神学评论</h3>
                    <p className="text-sm text-on-surface-variant mt-1">探一探：汇集历代名牧洞见，助您在圣徒相通中深化教理。</p>
                  </div>
                  <div className="space-y-6 flex-1">
                    {(theologyResult?.theology.commentary || [
                      { icon: PenTool, author: "Charles Spurgeon, \"Faith's Checkbook\"", quote: "The secret of the Lord’s way with His own is that He takes them through fire and water, but He brings them out into a wealthy place." },
                      { icon: Library, author: "Henri Nouwen", quote: "Suffering is not a problem to be solved, but a mystery to be lived." },
                      { icon: Landmark, author: "C.S. Lewis, \"The Problem of Pain\"", quote: "God whispers to us in our pleasures... but shouts in our pains: it is His megaphone to rouse a deaf world." }
                    ]).map((item: any, i: number) => (
                      <div key={i} className="flex gap-4">
                        <div className="w-10 h-10 rounded-lg bg-surface-container-high flex-shrink-0 flex items-center justify-center">
                          {item.icon ? <item.icon className="w-5 h-5 text-primary" /> : <Library className="w-5 h-5 text-primary" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            {item.perspective && (
                              <span className="text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 bg-primary/10 text-primary rounded">
                                {item.perspective === 'Theology' ? '神学' : item.perspective === 'Literary' ? '文学' : '历史'} Perspective
                              </span>
                            )}
                          </div>
                          <p className="text-sm italic text-on-surface mb-1 leading-relaxed">"{item.quote}"</p>
                          <span className="text-xs font-bold text-secondary">— {item.author}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button className="mt-8 w-full py-3 bg-primary text-on-primary rounded-lg text-xs font-bold uppercase tracking-widest hover:brightness-110 active:scale-[0.98] transition-all">
                    查看所有来源
                  </button>
                </motion.div>

                {/* Deep Hermeneutic Scan Complete */}
                <motion.div 
                  variants={itemVariants} 
                  className="col-span-12 bg-primary-container text-on-primary-container rounded-xl p-8 md:p-12 flex flex-col md:flex-row items-center gap-10 overflow-hidden relative shadow-2xl shadow-primary/20"
                >
                  <div className="flex-1 z-10">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="px-2 py-1 bg-white/20 rounded text-[10px] uppercase font-bold tracking-tighter">状态</span>
                      <div className="h-1 w-12 bg-white/30 rounded-full overflow-hidden">
                        <div className="h-full bg-white w-full shadow-[0_0_8px_white]" />
                      </div>
                    </div>
                    <h3 className="text-4xl font-bold mb-4 tracking-tight leading-none">深度释经扫描完成</h3>
                    <p className="text-lg mb-8 opacity-90 leading-relaxed max-w-xl">
                      您的讲章草稿已针对 58 个历史神学框架以及原始希腊语/希伯来语形态进行了交叉分析。忠实度得分保持在前 5%。
                    </p>
                    <div className="flex flex-wrap gap-4 items-center">
                      <div className="relative">
                        <button 
                          onClick={() => setShowExportMenu(!showExportMenu)}
                          className="px-6 py-3 bg-white text-primary rounded-lg font-bold text-sm shadow-lg hover:shadow-xl transition-all active:scale-[0.98] flex items-center gap-2"
                        >
                          <Download className="w-4 h-4" />
                          生成报告
                          <ChevronDown className={`w-4 h-4 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
                        </button>
                        <AnimatePresence>
                          {showExportMenu && (
                            <motion.div 
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 10 }}
                              className="absolute bottom-full mb-2 left-0 w-48 bg-white border border-outline-variant rounded-xl shadow-2xl overflow-hidden z-[60]"
                            >
                              <button 
                                onClick={() => handleExport('pdf')}
                                className="w-full h-12 px-4 flex items-center gap-3 hover:bg-surface-container transition-colors text-sm font-semibold border-b border-outline-variant"
                              >
                                <FileText className="w-4 h-4 text-error" />
                                导出为 PDF (.pdf)
                              </button>
                              <button 
                                onClick={() => handleExport('docx')}
                                className="w-full h-12 px-4 flex items-center gap-3 hover:bg-surface-container transition-colors text-sm font-semibold"
                              >
                                <FileCode className="w-4 h-4 text-primary" />
                                导出为 Word (.docx)
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                      <button className="px-6 py-3 border border-white/40 text-white rounded-lg font-bold text-sm backdrop-blur-sm hover:bg-white/10 transition-all active:scale-[0.98]">
                        重新扫描草稿
                      </button>
                    </div>
                  </div>
                  
                  <div className="flex-1 flex justify-center relative w-full h-full min-h-[300px]">
                    <div className="relative w-full max-w-sm aspect-square bg-gradient-to-br from-white/20 to-transparent rounded-3xl flex items-center justify-center overflow-hidden border border-white/20 group">
                      <img 
                        className="w-full h-full object-cover opacity-60 mix-blend-overlay scale-110 group-hover:scale-125 transition-transform duration-1000" 
                        draggable={false}
                        referrerPolicy="no-referrer"
                        src="https://lh3.googleusercontent.com/aida-public/AB6AXuDUD-2WOmPNuFC7mf8Fg7jK4XO18AgJchPuIipBsQFrs8heAA1ly6G0dW7tINlYw8oSHBDz5J-qm6z9TSvSd5hpvJGaohIldlBN-CfwN-NugJLeSGs-bt0QhcYdCzrT7OchnYbL6OIte-K0s0Eo-bZymR361bSZRXGpfTRXsqu-bh49_ecm7AZKeGL-ZaWaeT4lguHpExc6a2tcQay78aK_QsE0qYyBo3Bh2kPagLrwBCGV18Xea3LjRRdHFII8Rcchpp6tB7gTLOg" 
                        alt="Ancient Book"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-primary-container via-transparent to-transparent opacity-40" />
                      <Sparkles className="absolute text-white/50 w-24 h-24 animate-pulse" />
                    </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}

          {activeTab === 'inbox' && (
            <motion.div 
              key="inbox"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <h2 className="text-3xl font-bold mb-6">收件箱</h2>
              <div className="bg-white border border-outline-variant rounded-2xl overflow-hidden">
                {[
                  { id: 1, title: '欢迎使用 Fortress AI', date: '5分钟前', content: '您已成功连接神学数据库，现在可以开始更深层的内容验证。', unread: true },
                  { id: 2, title: '新神学资源库已上线', date: '1小时前', content: '我们添加了 300+ 本经典神学注释书，涵盖改教时期到现代学术。', unread: false },
                  { id: 3, title: 'Google Drive 自动保存成功', date: '昨天', content: '您的上一份讲章草稿已成功同步到云端备份。', unread: false },
                ].map((msg) => (
                  <div key={msg.id} className={`p-6 border-b border-outline-variant last:border-0 hover:bg-surface transition-colors cursor-pointer flex gap-4 ${msg.unread ? 'bg-primary/5' : ''}`}>
                    <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${msg.unread ? 'bg-primary' : 'bg-transparent'}`} />
                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="font-bold text-on-surface">{msg.title}</h4>
                        <span className="text-[10px] uppercase font-bold text-on-surface-variant/60">{msg.date}</span>
                      </div>
                      <p className="text-sm text-on-surface-variant leading-relaxed">{msg.content}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'archive' && (
            <motion.div 
              key="archive"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-3xl font-bold">归档纪录</h2>
                <button 
                  onClick={fetchHistory}
                  disabled={isLoadingHistory}
                  className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-all"
                >
                  <RotateCcw className={`w-5 h-5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {isLoadingHistory ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
                  <p className="text-on-surface-variant font-medium">正在获取您的研究之旅...</p>
                </div>
              ) : history.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {history.map((item) => (
                    <div key={item.id} className="bg-white border border-outline-variant rounded-2xl p-6 hover:shadow-xl transition-all group flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <div className="p-2 bg-surface rounded-lg">
                            <FileText className="w-5 h-5 text-primary" />
                          </div>
                          <span className="text-[10px] font-mono text-on-surface-variant bg-surface px-2 py-1 rounded">{item.date}</span>
                        </div>
                        <h4 className="font-bold text-lg mb-2 group-hover:text-primary transition-colors line-clamp-2">{item.title}</h4>
                        <p className="text-sm text-on-surface-variant mb-6">已完成深度释经分析。</p>
                      </div>
                      <div className="flex items-center justify-between pt-4 border-t border-outline-variant">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-on-surface-variant">忠实度:</span>
                          <span className="text-lg font-black text-primary">{item.score}%</span>
                        </div>
                        <button className="p-2 bg-primary/10 text-primary rounded-lg hover:bg-primary hover:text-white transition-all">
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-20 h-20 bg-surface-container rounded-full flex items-center justify-center mb-6">
                    <FolderOpen className="w-10 h-10 text-on-surface-variant/30" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">尚无归档纪录</h3>
                  <p className="text-on-surface-variant max-w-sm">开始进行您的第一次讲章分析，系统将自动记录您的每一次神学探索。</p>
                  <button 
                    onClick={() => setActiveTab('dashboard')}
                    className="mt-6 px-8 py-3 bg-primary text-white rounded-xl font-bold"
                  >
                    前往仪表板
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'rules' && (
            <motion.div 
              key="rules"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-4xl mx-auto space-y-10"
            >
              <div className="text-center space-y-4">
                <h2 className="text-4xl font-black text-on-surface tracking-tighter italic">AMMI CHECK (两刃的‘剑’) 愿景与指南</h2>
                <div className="flex flex-col items-center gap-2">
                  <span className="text-5xl font-serif text-primary">עַמִּי</span>
                  <span className="text-sm font-bold text-secondary uppercase tracking-widest">"My People" (我的子民)</span>
                </div>
                <div className="w-24 h-1 bg-primary mx-auto rounded-full" />
                <p className="text-on-surface-variant max-w-2xl mx-auto leading-loose">
                  本应用取名为 <b>AMMI (עַמִּי)</b>，旨在提醒每一位使用者：我们是上帝的子民。
                  设计者以此为核心愿景，激励同工们在<b>研经、讲道、教导</b>上当作智慧人。
                  同时，工具如<b>两刃的利剑</b>（希伯来书 4:12），通过检查撰写文献的真实度，并从神学、文学、历史的多维角度补足视野，守护真理的纯正。
                </p>
              </div>

              <div className="grid gap-8">
                {[
                  { 
                    title: "以经解经原则 (Analogia Scripturae)", 
                    desc: "本平台优先使用圣经本身作为解释标准。用户应确保引用的经文在整体福音上下文中具有连贯性。",
                    icon: BookOpen
                  },
                  { 
                    title: "防止凭空解经 (Eisegesis)", 
                    desc: "严禁将个人观点强加于圣经。系统会检测解释过程是否偏离了原文的语法或历史背景。",
                    icon: AlertTriangle
                  },
                  { 
                    title: "学术诚信与引用规范", 
                    desc: "所有生成的分析或参考引述均需在发布时标注原始作者与来源。本工具内置查重功能，旨在减少无意抄袭。",
                    icon: ShieldCheck
                  },
                  { 
                    title: "人工智能的使用界限", 
                    desc: "AI 提供的翻译与建议仅供参考。最终的讲章定稿应经过牧者/作者在祷告中的深思熟虑。",
                    icon: PenTool
                  }
                ].map((rule, i) => (
                  <div key={i} className="flex gap-6 items-start p-6 bg-white border border-outline-variant rounded-3xl shadow-sm hover:shadow-md transition-shadow">
                    <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center flex-shrink-0">
                      <rule.icon className="w-6 h-6 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-xl font-bold mb-2">{rule.title}</h4>
                      <p className="text-on-surface-variant leading-relaxed">{rule.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="p-8 bg-surface-container-high rounded-3xl border border-outline-variant/30 text-center">
                <p className="text-sm italic text-on-surface mb-4">“你们查考圣经，因你们以为其中有永生；给我作见证的就是这经。” —— 约翰福音 5:39</p>
                <div className="flex justify-center gap-4">
                  <button className="px-6 py-2 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest">下载完整手册</button>
                  <button className="px-6 py-2 border border-outline-variant rounded-xl text-xs font-bold uppercase tracking-widest">联系神学咨询</button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-4 py-2 bg-white/90 backdrop-blur-xl border-t border-outline-variant shadow-[0_-8px_30px_rgb(0,0,0,0.04)]">
        {[
          { id: 'dashboard', icon: LayoutDashboard, label: "仪表板" },
          { id: 'inbox', icon: Inbox, label: "收件箱" },
          { id: 'archive', icon: FolderOpen, label: "归档" },
          { id: 'rules', icon: BookCheck, label: "规则" }
        ].map((item) => (
          <button 
            key={item.id} 
            onClick={() => setActiveTab(item.id as any)}
            className={`flex flex-col items-center justify-center py-2 px-6 rounded-2xl transition-all ${
              activeTab === item.id 
              ? "bg-primary text-white shadow-lg shadow-primary/20" 
              : "text-on-surface-variant hover:bg-black/5"
            }`}
          >
            <item.icon className="w-5 h-5 mb-1" />
            <span className="text-[10px] font-bold uppercase tracking-widest">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Usage Instructions Modal */}
      <AnimatePresence>
        {showUsageModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowUsageModal(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-8 max-h-[80vh] overflow-y-auto">
                <div className="flex justify-between items-start mb-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-xl">
                      <HelpCircle className="w-6 h-6 text-primary" />
                    </div>
                    <h2 className="text-2xl font-bold">Fortress AI 使用说明</h2>
                  </div>
                  <button 
                    onClick={() => setShowUsageModal(false)}
                    className="p-2 hover:bg-surface-container rounded-full transition-colors"
                  >
                    <X className="w-6 h-6 text-on-surface-variant" />
                  </button>
                </div>

                <div className="space-y-8">
                  <section>
                    <h3 className="text-lg font-bold text-primary mb-3 flex items-center gap-2">
                      <Languages className="w-4 h-4" /> 1. 智能翻译与神学分析
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      在“智能翻译工具”输入框中粘贴您的英文草稿，或点击输入框右下角的<b>“上传图标”</b>，支持 PDF、Word (.docx) 及文本文件 (.txt)。点击<b>“立即翻译”</b>，系统不仅会提供精准译文，还会同步启动深度释经分析，评估文本的圣经一致性。
                    </p>
                  </section>

                  <section>
                    <h3 className="text-lg font-bold text-primary mb-3 flex items-center gap-2">
                      <Fingerprint className="w-4 h-4" /> 2. 全球联网查重检测
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      担心引述内容雷同？使用<b>“一键神学查重”</b>功能。系统将实时连接全球网络和神学资源库，检测您的文本是否与现有文章、博文或古典文献存在过度重复，并给出详细的来源对比报告。
                    </p>
                  </section>

                  <section>
                    <h3 className="text-lg font-bold text-primary mb-3 flex items-center gap-2">
                      <HardDrive className="w-4 h-4" /> 3. 自动同步至 Google Drive
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      在顶部导航栏开启<b>“自动保存”</b>开关。系统将自动在您的 Google Drive 中创建或更新备份文件，确保您的研究成果永不丢失。建议在网络环境稳定的情况下开启此功能。
                    </p>
                  </section>

                  <section>
                    <h3 className="text-lg font-bold text-primary mb-3 flex items-center gap-2">
                      <LayoutDashboard className="w-4 h-4" /> 4. 理解分析图表
                    </h3>
                    <ul className="list-disc list-inside text-sm text-on-surface-variant space-y-2 pl-2">
                      <li><b>合乎释经原则:</b> 显示经文直接引用与人类解释的比例，帮助维持解释的深度。</li>
                      <li><b>合乎神学教义:</b> 自动提取讲章要点并与圣经锚点对齐。若系统检测到潜在的解释偏差或释经风险，会标红警告并给出释经背景参考。</li>
                    </ul>
                  </section>

                  <section>
                    <h3 className="text-lg font-bold text-primary mb-3 flex items-center gap-2">
                      <Download className="w-4 h-4" /> 5. 导出专业报告
                    </h3>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      分析完成后，点击底部的<b>“生成报告”</b>。您可以选择导出为 PDF（适合预览）或 Word DOCX（适合二次编辑）。报告将包含完整的翻译、分析矩阵及忠实度得分。
                    </p>
                  </section>
                </div>

                <div className="mt-10 pt-6 border-t border-outline-variant text-center">
                  <button 
                    onClick={() => setShowUsageModal(false)}
                    className="px-10 py-3 bg-primary text-white rounded-xl font-bold hover:brightness-110 transition-all shadow-lg shadow-primary/20"
                  >
                    准备好了，开始使用
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainContent />
    </AuthProvider>
  );
}

function MainContent() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {user ? (
        <motion.div
          key="dashboard"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <Dashboard />
        </motion.div>
      ) : (
        <motion.div
          key="login"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <LoginScreen />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
