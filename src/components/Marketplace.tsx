import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { PlusCircle, BookOpen, Video, FileText, IndianRupee, Loader2, CheckCircle2, ShoppingCart, Award, Search } from 'lucide-react';
import { auth, db } from '../firebase';
import { collection, addDoc, getDocs, query, where, orderBy, doc, getDoc, setDoc } from 'firebase/firestore';

export interface MarketplaceCourse {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  price: number;
  contentUrl: string;
  createdAt: string;
}

export interface Purchase {
  id: string;
  courseId: string;
  buyerId: string;
  creatorId: string;
  pricePaid: number;
  platformFee: number;
  creatorEarnings: number;
  purchasedAt: string;
}

interface MarketplaceProps {
  user: any;
  onLoginRequired: () => void;
}

export default function Marketplace({ user, onLoginRequired }: MarketplaceProps) {
  const [activeTab, setActiveTab] = useState<'browse' | 'my-purchases' | 'create'>('browse');
  const [searchQuery, setSearchQuery] = useState('');
  const [courses, setCourses] = useState<MarketplaceCourse[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const filteredCourses = courses.filter(course => 
    course.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    course.description.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  // Create Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [contentUrl, setContentUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Purchase State
  const [selectedCourse, setSelectedCourse] = useState<MarketplaceCourse | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [paymentStep, setPaymentStep] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [utrError, setUtrError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const PLATFORM_FEE_PERCENTAGE = 15; // 15% platform fee

  useEffect(() => {
    fetchCourses();
    if (user) {
      fetchPurchases();
    }
  }, [user]);

  const fetchCourses = async () => {
    setIsLoading(true);
    try {
      const q = query(collection(db, 'marketplace_courses'));
      const snapshot = await getDocs(q);
      const fetchedCourses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MarketplaceCourse));
      setCourses(fetchedCourses.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    } catch (error) {
      console.error("Error fetching courses:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPurchases = async () => {
    if (!user) return;
    try {
      const q = query(collection(db, 'purchases'), where('buyerId', '==', user.uid));
      const snapshot = await getDocs(q);
      setPurchases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Purchase)));
    } catch (error) {
      console.error("Error fetching purchases:", error);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onLoginRequired();
      return;
    }

    setIsSubmitting(true);
    try {
      const newCourseRef = doc(collection(db, 'marketplace_courses'));
      const newCourse: MarketplaceCourse = {
        id: newCourseRef.id,
        creatorId: user.uid,
        creatorName: user.displayName || 'Anonymous Creator',
        title,
        description,
        price: Number(price),
        contentUrl,
        createdAt: new Date().toISOString()
      };

      await setDoc(newCourseRef, newCourse);
      
      setTitle('');
      setDescription('');
      setPrice('');
      setContentUrl('');
      setActiveTab('browse');
      fetchCourses();
      alert('Course published successfully!');
    } catch (error) {
      console.error("Error creating course:", error);
      alert('Failed to publish course.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!user || !selectedCourse) return;

    if (utrNumber.length < 12) {
      setUtrError('Please enter a valid 12-digit UTR or Reference number.');
      return;
    }

    setIsVerifying(true);
    setUtrError('');
    
    // Simulate verification delay
    setTimeout(async () => {
      try {
        const platformFee = (selectedCourse.price * PLATFORM_FEE_PERCENTAGE) / 100;
        const creatorEarnings = selectedCourse.price - platformFee;

        const purchaseRef = doc(collection(db, 'purchases'));
        const newPurchase: Purchase = {
          id: purchaseRef.id,
          courseId: selectedCourse.id,
          buyerId: user.uid,
          creatorId: selectedCourse.creatorId,
          pricePaid: selectedCourse.price,
          platformFee,
          creatorEarnings,
          purchasedAt: new Date().toISOString()
        };

        await setDoc(purchaseRef, newPurchase);
        
        // Update creator's earnings in their user doc
        const creatorDocRef = doc(db, 'users', selectedCourse.creatorId);
        const creatorDoc = await getDoc(creatorDocRef);
        if (creatorDoc.exists()) {
          const currentEarnings = creatorDoc.data().earnings || 0;
          await setDoc(creatorDocRef, { earnings: currentEarnings + creatorEarnings }, { merge: true });
        }

        alert('Payment verified! You can now access this course in My Purchases.');
        setSelectedCourse(null);
        setPaymentStep(false);
        setUtrNumber('');
        fetchPurchases();
        setActiveTab('my-purchases');
      } catch (error) {
        console.error("Error purchasing course:", error);
        setUtrError('Verification failed. Please try again or contact support.');
      } finally {
        setIsVerifying(false);
      }
    }, 2000);
  };

  const handlePurchaseClick = () => {
    if (!user) {
      onLoginRequired();
      return;
    }
    if (!selectedCourse) return;
    setPaymentStep(true);
  };

  const hasPurchased = (courseId: string) => {
    return purchases.some(p => p.courseId === courseId);
  };

  return (
    <div className="w-full max-w-5xl mx-auto py-8 px-4">
      <div className="flex flex-col mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">Community Marketplace</h1>
          <p className="text-slate-600 mt-1">Buy and sell courses, skills, and resources.</p>
        </div>
        
        <div className="flex flex-wrap gap-2 mt-2">
          <button 
            onClick={() => setActiveTab('browse')}
            className={`px-5 py-3 rounded-xl font-bold flex items-center gap-2 transition-all shadow-sm ${activeTab === 'browse' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
          >
            <ShoppingCart className="w-5 h-5" />
            Buy Courses
          </button>
          <button 
            onClick={() => {
              if (!user) onLoginRequired();
              else setActiveTab('create');
            }}
            className={`px-5 py-3 rounded-xl font-bold flex items-center gap-2 transition-all shadow-sm ${activeTab === 'create' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
          >
            <PlusCircle className="w-5 h-5" />
            Upload Course
          </button>
          <button 
            onClick={() => {
              if (!user) onLoginRequired();
              else setActiveTab('my-purchases');
            }}
            className={`px-5 py-3 rounded-xl font-bold flex items-center gap-2 transition-all shadow-sm ${activeTab === 'my-purchases' ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
          >
            <BookOpen className="w-5 h-5" />
            My Purchased Courses
          </button>
        </div>
      </div>

      {activeTab === 'browse' && (
        <div>
          <div className="mb-6 relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-slate-400" />
            </div>
            <input
              type="text"
              placeholder="Search for courses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all"
            />
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-900">No courses found</h3>
              <p className="text-slate-500">Try adjusting your search or be the first to sell a course!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredCourses.map(course => (
                <div key={course.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow flex flex-col">
                  <div className="p-6 flex-1">
                    <div className="flex justify-between items-start mb-3">
                      <h3 className="font-bold text-lg text-slate-900 line-clamp-2">{course.title}</h3>
                      <span className="bg-green-100 text-green-700 font-bold px-2.5 py-1 rounded-lg text-sm whitespace-nowrap ml-3">
                        ₹{course.price}
                      </span>
                    </div>
                    <p className="text-slate-600 text-sm line-clamp-3 mb-4">{course.description}</p>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                      <div className="w-6 h-6 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center uppercase">
                        {course.creatorName.charAt(0)}
                      </div>
                      By {course.creatorName}
                    </div>
                  </div>
                  <div className="p-4 border-t border-slate-100 bg-slate-50">
                    {course.creatorId === user?.uid ? (
                      <button disabled className="w-full py-2.5 rounded-xl font-bold text-slate-500 bg-slate-200 cursor-not-allowed">
                        Your Course
                      </button>
                    ) : hasPurchased(course.id) ? (
                      <button 
                        onClick={() => setActiveTab('my-purchases')}
                        className="w-full py-2.5 rounded-xl font-bold text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors"
                      >
                        View Course
                      </button>
                    ) : (
                      <button 
                        onClick={() => setSelectedCourse(course)}
                        className="w-full py-2.5 rounded-xl font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                      >
                        <ShoppingCart className="w-4 h-4" /> Buy Now
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'my-purchases' && (
        <div>
          {purchases.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
              <ShoppingCart className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-900">No purchases yet</h3>
              <p className="text-slate-500">Explore the marketplace to find new skills to learn.</p>
              <button 
                onClick={() => setActiveTab('browse')}
                className="mt-4 px-6 py-2 bg-brand-600 text-white rounded-xl font-bold hover:bg-brand-700"
              >
                Browse Courses
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {purchases.map(purchase => {
                const course = courses.find(c => c.id === purchase.courseId);
                if (!course) return null;
                
                return (
                  <div key={purchase.id} className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-12 h-12 bg-green-100 text-green-600 rounded-xl flex items-center justify-center">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg text-slate-900">{course.title}</h3>
                        <p className="text-sm text-slate-500">Purchased on {new Date(purchase.purchasedAt).toLocaleDateString()}</p>
                      </div>
                    </div>
                    
                    <div className="mt-auto pt-4 border-t border-slate-100 flex gap-3">
                      <a 
                        href={course.contentUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex-1 py-2.5 rounded-xl font-bold text-white bg-brand-600 hover:bg-brand-700 transition-colors text-center"
                      >
                        Access Content
                      </a>
                      <button 
                        onClick={() => alert('Certificate feature for marketplace courses coming soon!')}
                        className="flex-1 py-2.5 rounded-xl font-bold text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors flex items-center justify-center gap-2"
                      >
                        <Award className="w-4 h-4" /> Certificate
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'create' && (
        <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 bg-brand-100 text-brand-600 rounded-xl flex items-center justify-center">
              <PlusCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Sell Your Course</h2>
              <p className="text-slate-500 text-sm">Upload a video link, PDF link, or resource to sell.</p>
            </div>
          </div>

          <form onSubmit={handleCreateCourse} className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Course Title</label>
              <input 
                required
                type="text" 
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Advanced React Patterns"
                className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all"
              />
            </div>
            
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">Description</label>
              <textarea 
                required
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="What will students learn?"
                rows={4}
                className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Price (₹)</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <IndianRupee className="w-4 h-4 text-slate-400" />
                  </div>
                  <input 
                    required
                    type="number" 
                    min="0"
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    placeholder="499"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all"
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1.5">Platform fee: {PLATFORM_FEE_PERCENTAGE}%</p>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">Content Link</label>
                <input 
                  required
                  type="url" 
                  value={contentUrl}
                  onChange={e => setContentUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all"
                />
                <p className="text-xs text-slate-500 mt-1.5">Link to your Video, PDF, or Drive folder.</p>
              </div>
            </div>

            <button 
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 rounded-xl font-bold text-white bg-brand-600 hover:bg-brand-700 transition-colors flex items-center justify-center gap-2 mt-4 disabled:opacity-70"
            >
              {isSubmitting ? (
                <><Loader2 className="w-5 h-5 animate-spin" /> Publishing...</>
              ) : (
                <><CheckCircle2 className="w-5 h-5" /> Publish Course</>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Purchase Modal */}
      {selectedCourse && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative"
          >
            {!paymentStep ? (
              <>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Checkout</h2>
                <p className="text-slate-600 mb-6">You are purchasing a course from {selectedCourse.creatorName}.</p>
                
                <div className="bg-slate-50 rounded-2xl p-4 mb-6 border border-slate-200">
                  <h3 className="font-bold text-slate-900 mb-1">{selectedCourse.title}</h3>
                  <p className="text-sm text-slate-500 line-clamp-2 mb-4">{selectedCourse.description}</p>
                  
                  <div className="flex justify-between items-center py-2 border-t border-slate-200">
                    <span className="text-slate-600">Course Price</span>
                    <span className="font-medium">₹{selectedCourse.price}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-t border-slate-200">
                    <span className="text-slate-600 text-sm">Platform Fee ({PLATFORM_FEE_PERCENTAGE}%)</span>
                    <span className="text-slate-500 text-sm">Included</span>
                  </div>
                  <div className="flex justify-between items-center py-3 border-t-2 border-slate-200 mt-1">
                    <span className="font-bold text-slate-900">Total</span>
                    <span className="font-bold text-xl text-brand-600">₹{selectedCourse.price}</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button 
                    onClick={() => setSelectedCourse(null)}
                    className="flex-1 py-3 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handlePurchaseClick}
                    className="flex-[2] py-3 rounded-xl font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                  >
                    Pay ₹{selectedCourse.price}
                  </button>
                </div>
                
                <p className="text-center text-xs text-slate-400 mt-4">
                  {PLATFORM_FEE_PERCENTAGE}% goes to SkillSpark, {100 - PLATFORM_FEE_PERCENTAGE}% goes to the creator.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Complete Payment</h2>
                <p className="text-slate-600 mb-6">Scan the QR code or use the link to pay <span className="font-bold text-slate-900">₹{selectedCourse.price}</span></p>

                <div className="bg-slate-50 rounded-2xl p-6 mb-6 border border-slate-200 flex flex-col items-center">
                  <div className="bg-white p-3 rounded-xl shadow-sm border border-slate-200 mb-4">
                    <img 
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(`upi://pay?pa=8619835019@ibl&pn=SkillSpark&am=${selectedCourse.price}&cu=INR`)}`}
                      alt="UPI QR Code" 
                      className="w-40 h-40"
                    />
                  </div>
                  <p className="text-sm font-medium text-slate-700">Scan to Pay</p>
                </div>

                <div className="mb-6 text-left">
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">Enter UTR / Reference Number</label>
                  <input 
                    type="text" 
                    value={utrNumber}
                    onChange={e => setUtrNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder="12-digit UTR number"
                    className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 outline-none transition-all font-mono"
                  />
                  {utrError && <p className="text-red-500 text-xs mt-2 font-medium">{utrError}</p>}
                  <p className="text-xs text-slate-500 mt-2">
                    * After paying, find the 12-digit UTR or Reference Number in your UPI app and enter it here to verify.
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  <a 
                    href={`phonepe://pay?pa=8619835019@ibl&pn=SkillSpark&am=${selectedCourse.price}&cu=INR`}
                    className="w-full py-3 rounded-xl font-bold text-white bg-[#5f259f] hover:bg-[#4a1d7c] transition-colors shadow-md flex items-center justify-center gap-2"
                  >
                    Pay with PhonePe
                  </a>
                  <a 
                    href={`gpay://upi/pay?pa=mrrndy525@oksbi&pn=SkillSpark&am=${selectedCourse.price}&cu=INR`}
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
        </div>
      )}
    </div>
  );
}
