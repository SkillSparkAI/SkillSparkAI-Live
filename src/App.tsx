import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BookOpen, Sparkles, ArrowRight, CheckCircle2, XCircle, Trophy, Loader2, BrainCircuit, Globe, Star, Flame, Award, Crown, Download, Lock, Share2, LogOut, LogIn, ShoppingBag } from 'lucide-react';
import { generateCourse, Course, Module } from './lib/gemini';
import confetti from 'canvas-confetti';
import { toPng } from 'html-to-image';
import { auth, db, googleProvider, githubProvider, discordProvider } from './firebase';
import { signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import Marketplace from './components/Marketplace';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
  props: { children: React.ReactNode };
  state: { hasError: boolean; error: Error | null } = { hasError: false, error: null };

  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
          <div className="bg-white p-8 rounded-2xl shadow-sm max-w-lg w-full text-center border border-red-100">
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Something went wrong</h2>
            <p className="text-slate-600 mb-6">We encountered an error while communicating with the database.</p>
            <pre className="text-left bg-slate-100 p-4 rounded-lg text-xs overflow-auto text-slate-700 mb-6 max-h-40">
              {this.state.error?.message}
            </pre>
            <button onClick={() => window.location.reload()} className="px-6 py-3 bg-brand-600 text-white rounded-full font-bold hover:bg-brand-700 transition-colors">
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const LANGUAGES = ['English', 'Hindi (हिंदी)', 'Spanish (Español)', 'French (Français)', 'German (Deutsch)', 'Japanese (日本語)', 'Arabic (العربية)'];

function MainApp() {
  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState('Hindi (हिंदी)');
  const [userName, setUserName] = useState(() => localStorage.getItem('skillspark_username') || '');
  const [isPremium, setIsPremium] = useState(() => localStorage.getItem('skillspark_premium') === 'true');
  const [dailyGenerations, setDailyGenerations] = useState(() => parseInt(localStorage.getItem('skillspark_daily_gen') || '0'));
  const [lastGenDate, setLastGenDate] = useState(() => localStorage.getItem('skillspark_last_gen_date') || new Date().toDateString());
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [paymentStep, setPaymentStep] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [utrError, setUtrError] = useState('');
  
  const [xp, setXp] = useState(() => parseInt(localStorage.getItem('skillspark_xp') || '0'));
  const [streak, setStreak] = useState(() => parseInt(localStorage.getItem('skillspark_streak') || '1'));
  const [isLoading, setIsLoading] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [currentModuleIndex, setCurrentModuleIndex] = useState(0);
  const [quizState, setQuizState] = useState<'idle' | 'answered'>('idle');
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [courseCompleted, setCourseCompleted] = useState(false);
  const [activeTab, setActiveTab] = useState<'learn' | 'marketplace'>('learn');

  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady || !user) return;

    const userDocRef = doc(db, 'users', user.uid);
    
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setXp(data.xp || 0);
        setStreak(data.streak || 0);
        setIsPremium(data.isPremium || false);
        setDailyGenerations(data.dailyGenerations || 0);
        setLastGenDate(data.lastGenerationDate || new Date().toDateString());
        if (data.name) setUserName(data.name);
      } else {
        setDoc(userDocRef, {
          uid: user.uid,
          email: user.email,
          name: user.displayName || '',
          xp: 0,
          level: 1,
          streak: 0,
          isPremium: false,
          dailyGenerations: 0,
          lastGenerationDate: new Date().toDateString(),
          lastActiveDate: new Date().toISOString()
        }).catch(err => handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`));
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    });

    return () => unsubscribe();
  }, [user, isAuthReady]);

  const updateUserDoc = async (data: any) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'users', user.uid), data, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleLogin = () => {
    setShowLoginModal(true);
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setShowLoginModal(false);
    } catch (error) {
      console.error("Google Login failed", error);
    }
  };

  const handleGithubLogin = async () => {
    try {
      await signInWithPopup(auth, githubProvider);
      setShowLoginModal(false);
    } catch (error) {
      console.error("GitHub Login failed", error);
    }
  };

  const handleDiscordLogin = async () => {
    try {
      await signInWithPopup(auth, discordProvider);
      setShowLoginModal(false);
    } catch (error) {
      console.error("Discord Login failed", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setUser(null);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  useEffect(() => {
    localStorage.setItem('skillspark_xp', xp.toString());
    localStorage.setItem('skillspark_username', userName);
  }, [xp, userName]);

  useEffect(() => {
    const today = new Date().toDateString();
    if (lastGenDate !== today) {
      setDailyGenerations(0);
      setLastGenDate(today);
      localStorage.setItem('skillspark_daily_gen', '0');
      localStorage.setItem('skillspark_last_gen_date', today);
    }
  }, [lastGenDate]);

  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const xpForNextLevel = Math.pow(level, 2) * 100;
  const xpForCurrentLevel = Math.pow(level - 1, 2) * 100;
  const levelProgress = xp === 0 ? 0 : ((xp - xpForCurrentLevel) / (xpForNextLevel - xpForCurrentLevel)) * 100;

  const phonePeUpiId = "8619835019@ibl";
  const gpayUpiId = "mrrndy525@oksbi";
  const upiAmount = "99.00";
  const upiLink = `upi://pay?pa=${phonePeUpiId}&pn=SkillSpark%20Premium&am=${upiAmount}&cu=INR&tn=Premium%20Upgrade`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiLink)}`;

  const handleVerifyPayment = () => {
    if (utrNumber.length < 12) {
      setUtrError('Please enter a valid 12-digit UTR / Reference Number.');
      return;
    }
    setUtrError('');
    setIsVerifying(true);
    // Simulate payment verification delay
    setTimeout(async () => {
      setIsVerifying(false);
      setIsPremium(true);
      localStorage.setItem('skillspark_premium', 'true');
      if (user) await updateUserDoc({ isPremium: true });
      setShowPremiumModal(false);
      setPaymentStep(false);
      setUtrNumber('');
      confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    }, 2500);
  };

  const handleDownload = async () => {
    const certElement = document.getElementById('certificate');
    if (!certElement) return;
    
    try {
      // Add a small delay to ensure rendering is complete
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const dataUrl = await toPng(certElement, { 
        pixelRatio: 2, 
        backgroundColor: '#ffffff',
        style: { margin: '0' }
      });
      
      // Convert data URL to Blob for better mobile/browser compatibility
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.download = `SkillSpark-Certificate-${userName.replace(/\s+/g, '-') || 'Learner'}.png`;
      link.href = blobUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      // Clean up
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (err) {
      console.error('Error downloading certificate:', err);
      alert('Failed to download certificate. Please try again.');
    }
  };

  const handleShare = async () => {
    const shareText = `I just completed a course on "${course?.title}" and earned a certificate on SkillSpark AI! 🎓✨`;
    const shareUrl = window.location.origin;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'My SkillSpark AI Certificate',
          text: shareText,
          url: shareUrl,
        });
      } catch (error: any) {
        if (error.name !== 'AbortError' && !error.message?.toLowerCase().includes('cancel')) {
          console.error('Error sharing:', error);
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${shareText} Check it out here: ${shareUrl}`);
        alert('Share link copied to clipboard!');
      } catch (error) {
        console.error('Failed to copy:', error);
      }
    }
  };

  const handleGenerateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;

    const today = new Date().toDateString();
    let currentGen = dailyGenerations;
    if (lastGenDate !== today) {
      currentGen = 0;
      setDailyGenerations(0);
      setLastGenDate(today);
    }

    if (!isPremium && currentGen >= 2) {
      setShowPremiumModal(true);
      return;
    }

    setIsLoading(true);
    setCourse(null);
    setCurrentModuleIndex(0);
    setCourseCompleted(false);
    setQuizState('idle');
    setSelectedAnswer(null);

    try {
      const generatedCourse = await generateCourse(topic, language);
      setCourse(generatedCourse);
      
      const newGenCount = currentGen + 1;
      setDailyGenerations(newGenCount);
      try {
        localStorage.setItem('skillspark_daily_gen', newGenCount.toString());
        localStorage.setItem('skillspark_last_gen_date', today);
      } catch (e) {
        console.warn('localStorage is not available', e);
      }
      if (user) await updateUserDoc({ dailyGenerations: newGenCount, lastGenerationDate: today });
    } catch (error: any) {
      console.error("Course generation failed:", error);
      let errorMessage = error.message || 'Unknown error';
      if (errorMessage.includes("API Key permission denied") || errorMessage.includes("insufficient authentication scopes")) {
        errorMessage = "The AI service is currently unavailable due to an API key configuration issue. Please try again later or contact support.";
      }
      alert(`Oops! Something went wrong: ${errorMessage}. Please try again.`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnswerSelect = (index: number) => {
    if (quizState === 'answered') return;
    setSelectedAnswer(index);
    setQuizState('answered');
    
    if (course && index === course.modules[currentModuleIndex].quiz.correctAnswerIndex) {
      const newXp = xp + 50;
      setXp(newXp); // Award 50 XP for correct answer
      const newLevel = Math.floor(Math.sqrt(newXp / 100)) + 1;
      if (user) updateUserDoc({ xp: newXp, level: newLevel });
    }
  };

  const handleNextModule = () => {
    if (!course) return;
    
    if (currentModuleIndex < course.modules.length - 1) {
      setCurrentModuleIndex(prev => prev + 1);
      setQuizState('idle');
      setSelectedAnswer(null);
    } else {
      setCourseCompleted(true);
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#2563eb', '#3b82f6', '#f59e0b', '#10b981']
      });
      setStreak(prev => {
        const newStreak = prev + 1;
        localStorage.setItem('skillspark_streak', newStreak.toString());
        if (user) updateUserDoc({ streak: newStreak });
        return newStreak;
      });
    }
  };

  const resetApp = () => {
    setCourse(null);
    setTopic('');
    setCourseCompleted(false);
    setCurrentModuleIndex(0);
    setQuizState('idle');
    setSelectedAnswer(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 text-brand-600 cursor-pointer" onClick={resetApp}>
            <BrainCircuit className="w-6 h-6" />
            <span className="font-display font-bold text-xl tracking-tight hidden sm:inline-block">SkillSpark AI</span>
          </div>
          
          <div className="flex items-center gap-3">
            {user ? (
              <button onClick={handleLogout} className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors" title="Logout">
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            ) : (
              <button onClick={handleLogin} className="flex items-center gap-1.5 text-sm font-bold text-brand-600 hover:text-brand-800 transition-colors" title="Login">
                <LogIn className="w-4 h-4" />
                <span className="hidden sm:inline">Login</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 bg-orange-100 text-orange-700 px-3 py-1.5 rounded-full font-bold text-sm" title="Daily Streak">
              <Flame className="w-4 h-4 fill-orange-500 text-orange-500" />
              {streak}
            </div>
            <div className="flex items-center gap-1.5 bg-amber-100 text-amber-700 px-3 py-1.5 rounded-full font-bold text-sm" title="Experience Points">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              {xp} XP
            </div>
            <div className="flex items-center gap-1.5 bg-brand-100 text-brand-700 px-3 py-1.5 rounded-full font-bold text-sm hidden sm:flex" title="Current Level">
              <Award className="w-4 h-4 text-brand-600" />
              Lvl {level}
            </div>
          </div>
        </div>
        {/* Progress Bar for Active Course */}
        {course && !courseCompleted && (
          <div className="w-full h-1.5 bg-slate-100">
            <motion.div 
              className="h-full bg-brand-500"
              initial={{ width: 0 }}
              animate={{ width: `${((currentModuleIndex) / course.modules.length) * 100}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        )}
      </header>

      <main className="flex-1 w-full pb-24">
        {activeTab === 'marketplace' ? (
          <Marketplace user={user} onLoginRequired={() => setShowLoginModal(true)} />
        ) : (
          <div className="max-w-3xl mx-auto px-4 py-8 md:py-12">
            <AnimatePresence mode="wait">
              {/* State 1: Home / Input */}
              {!course && !isLoading && (
                <motion.div 
                  key="home"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="flex flex-col items-center text-center mt-10 md:mt-20"
                >
              {/* User Stats Card */}
              <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-5 mb-10 shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-brand-100 rounded-full flex items-center justify-center text-brand-600 font-bold text-xl">
                    {level}
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-bold text-slate-900">Level {level} Learner</div>
                    <div className="text-xs text-slate-500 mb-1">{xp} / {xpForNextLevel} XP to next level</div>
                    <div className="w-32 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-500 rounded-full" style={{ width: `${levelProgress}%` }}></div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-center justify-center border-l border-slate-100 pl-5">
                  <Flame className="w-6 h-6 text-orange-500 fill-orange-500 mb-1" />
                  <div className="text-sm font-bold text-slate-900">{streak} Day</div>
                  <div className="text-xs text-slate-500">Streak</div>
                </div>
              </div>

              <div className="w-16 h-16 bg-brand-100 text-brand-600 rounded-2xl flex items-center justify-center mb-6 shadow-sm">
                <Sparkles className="w-8 h-8" />
              </div>
              <h1 className="text-4xl md:text-5xl font-bold text-slate-900 mb-4 leading-tight">
                What do you want to <br className="hidden md:block" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-600 to-indigo-600">
                  learn today?
                </span>
              </h1>
              <p className="text-lg text-slate-600 mb-10 max-w-xl">
                Enter any topic, and our AI will instantly generate a personalized, bite-sized course with interactive quizzes.
              </p>

              <form onSubmit={handleGenerateCourse} className="w-full max-w-lg flex flex-col gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col gap-4">
                  <div>
                    <label className="block text-left text-sm font-bold text-slate-700 mb-1 ml-2">Your Name (For Certificate)</label>
                    <input
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="e.g., Rahul Kumar"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:border-brand-500 focus:bg-white transition-all"
                      required
                    />
                  </div>
                  <div className="relative">
                    <label className="block text-left text-sm font-bold text-slate-700 mb-1 ml-2">What do you want to learn?</label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="e.g., Share Market, Python, English Grammar..."
                      className="w-full pl-4 pr-14 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:border-brand-500 focus:bg-white transition-all"
                      required
                    />
                    <button
                      type="submit"
                      disabled={!topic.trim() || !userName.trim()}
                      className="absolute right-2 bottom-2 top-8 aspect-square bg-brand-600 text-white rounded-lg flex items-center justify-center hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>
                  
                  {!isPremium && (
                    <div className="text-sm font-medium text-slate-500 flex items-center justify-between px-2">
                      <span>Free courses today: {dailyGenerations}/2</span>
                      {dailyGenerations >= 2 && <span className="text-red-500 flex items-center gap-1"><Lock className="w-3 h-3"/> Limit Reached</span>}
                    </div>
                  )}
                </div>
                
                <div className="flex items-center justify-center gap-2 text-slate-600 bg-white border border-slate-200 rounded-full px-4 py-2 w-fit mx-auto shadow-sm">
                  <Globe className="w-4 h-4" />
                  <span className="text-sm font-medium">Language:</span>
                  <select 
                    value={language} 
                    onChange={(e) => setLanguage(e.target.value)}
                    className="bg-transparent text-sm font-bold text-brand-600 focus:outline-none cursor-pointer"
                  >
                    {LANGUAGES.map(lang => (
                      <option key={lang} value={lang}>{lang}</option>
                    ))}
                  </select>
                </div>
              </form>
              
              <div className="mt-10 flex flex-wrap justify-center gap-3">
                <span className="text-sm text-slate-500 font-medium w-full mb-2">Popular topics:</span>
                {['Artificial Intelligence', 'Personal Finance', 'Public Speaking', 'Healthy Eating'].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setTopic(suggestion)}
                    className="px-4 py-2 bg-white border border-slate-200 rounded-full text-sm text-slate-700 hover:border-brand-300 hover:bg-brand-50 transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {/* State 2: Loading */}
          {isLoading && (
            <motion.div 
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-20 text-center"
            >
              <Loader2 className="w-12 h-12 text-brand-600 animate-spin mb-6" />
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Crafting your course...</h2>
              <p className="text-slate-500">Our AI is gathering the best information on "{topic}"</p>
            </motion.div>
          )}

          {/* State 3: Course Active */}
          {course && !courseCompleted && (
            <motion.div 
              key="course"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="w-full"
            >
              <div className="mb-8">
                <h1 className="text-3xl font-bold text-slate-900 mb-3">{course.title}</h1>
                <p className="text-slate-600 text-lg">{course.description}</p>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                {/* Module Content */}
                <div className="p-6 md:p-10 border-b border-slate-100">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center font-bold">
                      {currentModuleIndex + 1}
                    </div>
                    <h2 className="text-2xl font-bold text-slate-800">
                      {course.modules[currentModuleIndex].title}
                    </h2>
                  </div>
                  
                  <div className="prose prose-slate prose-lg max-w-none">
                    {course.modules[currentModuleIndex].content.split('\n\n').map((paragraph, i) => (
                      <p key={i} className="mb-4 text-slate-700 leading-relaxed">{paragraph}</p>
                    ))}
                  </div>
                </div>

                {/* Quiz Section */}
                <div className="p-6 md:p-10 bg-slate-50">
                  <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-brand-600" />
                    Knowledge Check
                  </h3>
                  
                  <p className="text-slate-800 font-medium mb-6 text-lg">
                    {course.modules[currentModuleIndex].quiz.question}
                  </p>

                  <div className="space-y-3">
                    {course.modules[currentModuleIndex].quiz.options.map((option, index) => {
                      const isCorrect = index === course.modules[currentModuleIndex].quiz.correctAnswerIndex;
                      const isSelected = index === selectedAnswer;
                      
                      let buttonClass = "w-full text-left p-4 rounded-xl border-2 transition-all duration-200 flex items-center justify-between ";
                      
                      if (quizState === 'idle') {
                        buttonClass += "border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50";
                      } else {
                        if (isCorrect) {
                          buttonClass += "border-green-500 bg-green-50 text-green-900";
                        } else if (isSelected && !isCorrect) {
                          buttonClass += "border-red-500 bg-red-50 text-red-900";
                        } else {
                          buttonClass += "border-slate-200 bg-white opacity-50";
                        }
                      }

                      return (
                        <button
                          key={index}
                          onClick={() => handleAnswerSelect(index)}
                          disabled={quizState === 'answered'}
                          className={buttonClass}
                        >
                          <span className="font-medium">{option}</span>
                          {quizState === 'answered' && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-600" />}
                          {quizState === 'answered' && isSelected && !isCorrect && <XCircle className="w-5 h-5 text-red-600" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Explanation & Next Button */}
                  <AnimatePresence>
                    {quizState === 'answered' && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-6 pt-6 border-t border-slate-200"
                      >
                        <div className={`p-4 rounded-xl mb-6 ${selectedAnswer === course.modules[currentModuleIndex].quiz.correctAnswerIndex ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                          <p className="font-bold mb-1">
                            {selectedAnswer === course.modules[currentModuleIndex].quiz.correctAnswerIndex ? 'Correct!' : 'Not quite.'}
                          </p>
                          <p>{course.modules[currentModuleIndex].quiz.explanation}</p>
                        </div>
                        
                        <button
                          onClick={handleNextModule}
                          className="w-full py-4 bg-brand-600 text-white rounded-xl font-bold text-lg hover:bg-brand-700 transition-colors flex items-center justify-center gap-2 shadow-sm"
                        >
                          {currentModuleIndex < course.modules.length - 1 ? 'Continue to Next Module' : 'Finish Course'}
                          <ArrowRight className="w-5 h-5" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          )}

          {/* State 4: Course Completed */}
          {courseCompleted && course && (
            <motion.div 
              key="completed"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center w-full"
            >
              <div className="flex flex-col items-center text-center py-10 bg-white rounded-3xl shadow-sm border border-slate-200 px-6 w-full mb-8">
                <div className="w-20 h-20 bg-yellow-100 text-yellow-600 rounded-full flex items-center justify-center mb-6">
                  <Trophy className="w-10 h-10" />
                </div>
                <h2 className="text-3xl font-bold text-slate-900 mb-4">Course Completed!</h2>
                <div className="bg-amber-50 border border-amber-200 text-amber-800 px-6 py-3 rounded-2xl flex items-center gap-3 font-bold text-lg">
                  <Star className="w-6 h-6 fill-amber-500 text-amber-500" />
                  Total XP Earned: {xp}
                </div>
              </div>

              {/* Certificate */}
              <div id="certificate" className="w-full max-w-2xl bg-white bg-gradient-to-br from-white to-amber-50/50 border-[8px] sm:border-[16px] border-double border-slate-200 p-4 sm:p-8 md:p-12 rounded-xl shadow-lg relative overflow-hidden text-center">
                {/* Decorative corners */}
                <div className="absolute top-2 left-2 sm:top-4 sm:left-4 w-6 h-6 sm:w-8 sm:h-8 border-t-2 border-l-2 border-brand-300"></div>
                <div className="absolute top-2 right-2 sm:top-4 sm:right-4 w-6 h-6 sm:w-8 sm:h-8 border-t-2 border-r-2 border-brand-300"></div>
                <div className="absolute bottom-2 left-2 sm:bottom-4 sm:left-4 w-6 h-6 sm:w-8 sm:h-8 border-b-2 border-l-2 border-brand-300"></div>
                <div className="absolute bottom-2 right-2 sm:bottom-4 sm:right-4 w-6 h-6 sm:w-8 sm:h-8 border-b-2 border-r-2 border-brand-300"></div>
                
                <div className="absolute top-0 left-0 w-full h-3 bg-brand-600"></div>
                
                <div className="flex justify-between items-start mb-4 sm:mb-6">
                  <div className="flex items-center gap-1 sm:gap-2 text-brand-600">
                    <BrainCircuit className="w-6 h-6 sm:w-8 sm:h-8" />
                    <span className="font-display font-bold text-sm sm:text-lg tracking-tight">SkillSpark AI</span>
                  </div>
                  <div className="text-right">
                    <p className="text-[8px] sm:text-[10px] text-slate-400 font-mono uppercase">Certificate ID</p>
                    <p className="text-[10px] sm:text-xs font-mono text-slate-600">SS-{Math.random().toString(36).substr(2, 8).toUpperCase()}</p>
                  </div>
                </div>

                <h2 className="text-3xl sm:text-4xl md:text-5xl font-display font-bold text-slate-900 mb-4 sm:mb-6 mt-2 sm:mt-4">Certificate of Completion</h2>
                <p className="text-slate-500 mb-3 sm:mb-4 uppercase tracking-widest text-[10px] sm:text-sm font-bold">This is proudly presented to</p>
                
                <h1 className="text-2xl sm:text-3xl md:text-5xl font-signature text-brand-700 mb-4 border-b border-slate-300 pb-2 inline-block px-2 sm:px-8 md:px-16 capitalize whitespace-nowrap">
                  {userName || 'Dedicated Learner'}
                </h1>
                
                <p className="text-slate-600 mb-8 md:mb-12 max-w-md mx-auto text-sm md:text-lg leading-relaxed">
                  For successfully completing the professional certification program in <br/>
                  <span className="font-bold text-slate-900 text-lg md:text-2xl mt-2 block">"{course.title}"</span>
                  and demonstrating outstanding proficiency in the subject matter.
                </p>
                
                <div className="flex justify-between items-end mt-6 sm:mt-8 md:mt-12 pt-2 sm:pt-4 gap-1 sm:gap-2">
                  <div className="text-center flex-1">
                    <p className="font-bold text-slate-900 text-xs sm:text-sm md:text-lg mb-1">{new Date().toLocaleDateString()}</p>
                    <div className="border-t border-slate-300 pt-1">
                      <p className="text-[6px] sm:text-[8px] md:text-xs text-slate-500 uppercase tracking-wider font-bold">Date Completed</p>
                    </div>
                  </div>
                  
                  <div className="w-12 h-12 sm:w-16 sm:h-16 md:w-24 md:h-24 relative flex items-center justify-center shrink-0">
                    <div className="absolute inset-0 bg-amber-400 rounded-full opacity-20 animate-pulse"></div>
                    <Award className="w-8 h-8 sm:w-10 sm:h-10 md:w-16 md:h-16 text-amber-500 relative z-10" />
                  </div>
                  
                  <div className="text-center flex-1">
                    <p className="font-signature text-brand-800 text-base sm:text-xl md:text-4xl whitespace-nowrap mb-1">Ramavtar Yogi</p>
                    <div className="border-t border-slate-300 pt-1">
                      <p className="text-[6px] sm:text-[8px] md:text-xs text-slate-500 uppercase tracking-wider font-bold">Founder & CEO</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap justify-center gap-4">
                <button
                  onClick={handleDownload}
                  className="px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-full font-bold hover:bg-slate-50 transition-colors shadow-sm flex items-center gap-2"
                >
                  <Download className="w-5 h-5" />
                  Download
                </button>
                <button
                  onClick={handleShare}
                  className="px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-full font-bold hover:bg-slate-50 transition-colors shadow-sm flex items-center gap-2"
                >
                  <Share2 className="w-5 h-5" />
                  Share
                </button>
                <button
                  onClick={resetApp}
                  className="px-8 py-3 bg-brand-600 text-white rounded-full font-bold hover:bg-brand-700 transition-colors shadow-sm"
                >
                  Learn Something New
                </button>
              </div>
            </motion.div>
          )}
            </AnimatePresence>
          </div>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-40 pb-safe shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        <div className="max-w-5xl mx-auto flex justify-around items-center p-2">
          <button 
            onClick={() => setActiveTab('learn')}
            className={`flex flex-col items-center justify-center w-full py-2 rounded-xl transition-colors ${activeTab === 'learn' ? 'text-brand-600 bg-brand-50' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <BookOpen className="w-6 h-6 mb-1" />
            <span className="text-[10px] sm:text-xs font-bold text-center leading-tight">Learn with AI<br/><span className="font-normal opacity-80">(Free Courses)</span></span>
          </button>
          <button 
            onClick={() => setActiveTab('marketplace')}
            className={`flex flex-col items-center justify-center w-full py-2 rounded-xl transition-colors ${activeTab === 'marketplace' ? 'text-brand-600 bg-brand-50' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <ShoppingBag className="w-6 h-6 mb-1" />
            <span className="text-[10px] sm:text-xs font-bold text-center leading-tight">Marketplace<br/><span className="font-normal opacity-80">(Buy/Sell Courses)</span></span>
          </button>
          <button 
            onClick={() => setShowPremiumModal(true)}
            className="flex flex-col items-center justify-center w-full py-2 rounded-xl transition-colors text-amber-500 hover:bg-amber-50"
          >
            <Crown className="w-6 h-6 mb-1" />
            <span className="text-[10px] sm:text-xs font-bold text-center leading-tight">Premium<br/><span className="font-normal opacity-80">(Buy Unlimited)</span></span>
          </button>
        </div>
      </nav>

      {/* Premium Modal */}
      <AnimatePresence>
        {showPremiumModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl"
            >
              {!paymentStep ? (
                <>
                  <div className="w-16 h-16 bg-gradient-to-br from-amber-300 to-orange-500 text-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg">
                    <Crown className="w-8 h-8" />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900 mb-2">Unlock Premium</h2>
                  <p className="text-slate-600 mb-6">You've reached your daily limit of 2 free courses. Upgrade to Premium for unlimited learning!</p>
                  
                  <div className="bg-slate-50 rounded-2xl p-6 mb-6 border border-slate-200">
                    <div className="text-4xl font-bold text-slate-900 mb-1">₹99<span className="text-lg text-slate-500 font-normal">/month</span></div>
                    <ul className="text-left mt-6 space-y-3 text-sm text-slate-700 font-medium">
                      <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5 text-brand-500"/> Unlimited AI Courses</li>
                      <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5 text-brand-500"/> Verified Certificates</li>
                      <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5 text-brand-500"/> All Languages Unlocked</li>
                      <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5 text-brand-500"/> Ad-free experience</li>
                    </ul>
                  </div>
                  
                  <div className="flex gap-3">
                    <button 
                      onClick={() => setShowPremiumModal(false)} 
                      className="flex-1 py-3 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                    >
                      Later
                    </button>
                    <button 
                      onClick={() => setPaymentStep(true)} 
                      className="flex-1 py-3 rounded-xl font-bold text-white bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 transition-colors shadow-md"
                    >
                      Upgrade Now
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-2xl font-bold text-slate-900 mb-2">Complete Payment</h2>
                  <p className="text-slate-600 mb-6">Scan the QR code or click the button below to pay ₹99 via any UPI app.</p>
                  
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-6 inline-block">
                    <img src={qrCodeUrl} alt="UPI QR Code" className="w-48 h-48 mx-auto rounded-lg mix-blend-multiply" />
                    <p className="mt-3 font-mono text-sm font-bold text-slate-700">{phonePeUpiId}</p>
                  </div>

                  <div className="mb-6 text-left">
                    <label className="block text-sm font-bold text-slate-700 mb-2">
                      Enter 12-digit UTR / Reference No.
                    </label>
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => {
                        setUtrNumber(e.target.value.replace(/\D/g, '').slice(0, 12));
                        setUtrError('');
                      }}
                      placeholder="e.g. 312345678901"
                      className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all font-mono"
                    />
                    {utrError && <p className="text-red-500 text-xs mt-2 font-medium">{utrError}</p>}
                    <p className="text-xs text-slate-500 mt-2">
                      * After paying, find the 12-digit UTR or Reference Number in your UPI app and enter it here to verify.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3">
                    <a 
                      href={`phonepe://pay?pa=8619835019@ibl&pn=SkillSpark&am=99&cu=INR`}
                      className="w-full py-3 rounded-xl font-bold text-white bg-[#5f259f] hover:bg-[#4a1d7c] transition-colors shadow-md flex items-center justify-center gap-2"
                    >
                      Pay with PhonePe
                    </a>
                    <a 
                      href={`gpay://upi/pay?pa=mrrndy525@oksbi&pn=SkillSpark&am=99&cu=INR`}
                      className="w-full py-3 rounded-xl font-bold text-white bg-[#1a73e8] hover:bg-[#1557b0] transition-colors shadow-md flex items-center justify-center gap-2"
                    >
                      Pay with Google Pay
                    </a>
                    <button 
                      onClick={handleVerifyPayment} 
                      disabled={isVerifying || utrNumber.length < 12}
                      className="w-full py-3 rounded-xl font-bold text-white bg-brand-600 hover:bg-brand-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed mt-2"
                    >
                      {isVerifying ? (
                        <><Loader2 className="w-5 h-5 animate-spin" /> Verifying Payment...</>
                      ) : (
                        <><CheckCircle2 className="w-5 h-5" /> Verify Payment</>
                      )}
                    </button>
                    <button 
                      onClick={() => {
                        setPaymentStep(false);
                        setUtrNumber('');
                        setUtrError('');
                      }} 
                      className="text-sm font-bold text-slate-500 hover:text-slate-700 mt-2"
                    >
                      Go Back
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}

        {/* Login Modal */}
        {showLoginModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowLoginModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl relative text-center"
            >
              <button 
                onClick={() => setShowLoginModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <XCircle className="w-6 h-6" />
              </button>
              
              <div className="w-16 h-16 bg-brand-100 text-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-6 transform rotate-3">
                <LogIn className="w-8 h-8" />
              </div>
              
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Welcome Back</h2>
              <p className="text-slate-600 mb-8">Sign in to save your progress, earn certificates, and track your learning journey.</p>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={handleGoogleLogin}
                  className="w-full py-3 px-4 rounded-xl font-bold text-slate-700 bg-white border-2 border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-all flex items-center justify-center gap-3"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    <path d="M1 1h22v22H1z" fill="none"/>
                  </svg>
                  Continue with Google
                </button>
                
                <button 
                  onClick={handleGithubLogin}
                  className="w-full py-3 px-4 rounded-xl font-bold text-white bg-[#24292e] hover:bg-[#1b1f23] transition-all flex items-center justify-center gap-3 shadow-sm"
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
                  </svg>
                  Continue with GitHub
                </button>

                <button 
                  onClick={handleDiscordLogin}
                  className="w-full py-3 px-4 rounded-xl font-bold text-white bg-[#5865F2] hover:bg-[#4752C4] transition-all flex items-center justify-center gap-3 shadow-sm"
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 127.14 96.36">
                    <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.31,60,73.31,53s5-12.74,11.43-12.74S96.33,46,96.22,53,91.08,65.69,84.69,65.69Z"/>
                  </svg>
                  Continue with Discord
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
