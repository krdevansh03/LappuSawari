'use client';

import { useState, useEffect, useRef } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Navigation, MapPin, Wallet, LogOut, LocateFixed, Locate, QrCode, IdCard, SendHorizontal, ArrowDownUp, BadgeIndianRupee, Camera, X, Smartphone, Copy, Check } from 'lucide-react';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';
import { getWallet, getNearbyRides, createRide, updateLocation, stopRide, requestRecharge, getMyRechargeRequests, adminGetUpiConfig, getRiderProfile, payToRider, requestWithdrawal, getMyWithdrawalRequests, getMyUpiId, saveMyUpiId } from '@/actions';

const MapContainer = dynamic(() => import('react-leaflet').then(m => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(m => m.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(m => m.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then(m => m.Popup), { ssr: false });
const L = typeof window !== 'undefined' ? require('leaflet') : null;

const LOCATIONS = ['LPU Main gate', 'Green Valley', 'Jazzy Properties', 'LawGate AutoStand', 'Hardaspur', 'Phagwara'];

type Tab = 'take' | 'give' | 'wallet';
type WalletOption = 'qrcode' | 'riderid' | 'pay' | 'recharge' | 'withdraw' | null;
type PayOption = 'scan' | 'manual' | null;

function getDriverIcon() {
  if (!L) return null;
  return L.divIcon({
    className: 'bg-transparent',
    html: '<div style="background:#3b82f6;color:white;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3)">🛵</div>',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

function getUserIcon() {
  if (!L) return null;
  return L.divIcon({
    className: 'bg-transparent',
    html: '<div style="background:#22c55e;color:white;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3)">📍</div>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

export default function Dashboard() {
  const { data: session } = useSession();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('take');
  const [walletData, setWalletData] = useState<any>(null);
  const [nearbyRides, setNearbyRides] = useState<any[]>([]);
  const [sharingLive, setSharingLive] = useState(false);
  const [dest, setDest] = useState('');
  const [pickup, setPickup] = useState('');
  const [takePickup, setTakePickup] = useState('');
  const [takeDest, setTakeDest] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [destCoords, setDestCoords] = useState<{ lat: number; lng: number }>({ lat: 0, lng: 0 });
  const [rechargeAmount, setRechargeAmount] = useState('');
  const [showRecharge, setShowRecharge] = useState(false);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [upiConfig, setUpiConfig] = useState<{ upiId: string; qrCodeUrl: string } | null>(null);
  const [txnId, setTxnId] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const watchId = useRef<number | null>(null);

  const [walletOption, setWalletOption] = useState<WalletOption>(null);
  const [riderProfile, setRiderProfile] = useState<any>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [payOption, setPayOption] = useState<PayOption>(null);
  const [payRiderId, setPayRiderId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payResult, setPayResult] = useState<{ success: boolean; msg: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [savedUpiId, setSavedUpiId] = useState('');
  const [withdrawResult, setWithdrawResult] = useState<{ success: boolean; msg: string } | null>(null);
  const [myWithdrawals, setMyWithdrawals] = useState<any[]>([]);
  const [copiedRiderId, setCopiedRiderId] = useState(false);

  const scannerRef = useRef<HTMLDivElement>(null);
  const html5QrCodeRef = useRef<any>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!session) router.push('/');
  }, [session, router]);

  useEffect(() => {
    if (session?.user?.role === 'admin') router.push('/admin/dashboard');
  }, [session, router]);

  useEffect(() => {
    if (session?.user?.id) {
      getWallet(session.user.id).then(r => { if (r.success) setWalletData(r); });
      getMyRechargeRequests(session.user.id).then(r => { if (r.success) setMyRequests(r.requests || []); });
      getRiderProfile(session.user.id).then(r => { if (r.success) setRiderProfile(r); });
      getMyWithdrawalRequests(session.user.id).then(r => { if (r.success) setMyWithdrawals(r.requests || []); });
      getMyUpiId(session.user.id).then(r => { if (r.success) { setSavedUpiId(r.upiId); setUpiId(r.upiId); } });
    }
  }, [session?.user?.id]);

  useEffect(() => {
    adminGetUpiConfig().then(r => { if (r.success) setUpiConfig(r.config); });
  }, []);

  const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const handleRecharge = async () => {
    const amount = parseInt(rechargeAmount);
    if (!amount || amount < 10 || txnId.length !== 12 || !screenshotFile) return;
    setUploading(true);
    const base64 = await toBase64(screenshotFile);
    const res = await requestRecharge(session!.user!.id, amount, txnId, base64);
    setUploading(false);
    if (res.success) {
      setShowRecharge(false);
      setRechargeAmount('');
      setTxnId('');
      setScreenshotFile(null);
      setScreenshotPreview('');
      const r = await getMyRechargeRequests(session!.user!.id);
      if (r.success) setMyRequests(r.requests || []);
    }
  };

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setLocation({ lat: 31.2815, lng: 75.5928 })
      );
    }
  }, []);

  useEffect(() => {
    if (!location) return;
    const fetch = async () => {
      const p = takePickup || undefined;
      const d = takeDest || undefined;
      const res = await getNearbyRides(location.lat, location.lng, p, d);
      if (res.success) setNearbyRides(res.rides || []);
    };
    fetch();
    const interval = setInterval(fetch, 5000);
    return () => clearInterval(interval);
  }, [location, takePickup, takeDest]);

  const startSharing = async () => {
    if (!navigator.geolocation || !session?.user?.id) return;
    setSharingLive(true);
    await createRide(session.user.id, { pickup, dest, lat: location?.lat || 0, lng: location?.lng || 0, destLat: destCoords.lat, destLng: destCoords.lng });
    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLocation({ lat, lng });
        await updateLocation(session.user.id!, lat, lng);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  };

  const stopSharing = async () => {
    if (watchId.current) navigator.geolocation.clearWatch(watchId.current);
    await stopRide(session?.user?.id || '');
    setSharingLive(false);
  };

  const generateQrCode = async () => {
    if (!riderProfile?.riderId) return;
    try {
      const QRCode = (await import('qrcode')).default;
      const url = await QRCode.toDataURL(riderProfile.riderId, { width: 300, margin: 2, color: { dark: '#3b82f6', light: '#ffffff' } });
      setQrDataUrl(url);
    } catch {}
  };

  useEffect(() => {
    if (walletOption === 'qrcode' && riderProfile?.riderId) generateQrCode();
  }, [walletOption, riderProfile]);

  const startScanner = async () => {
    setScanning(true);
    try {
      const Html5Qrcode = (await import('html5-qrcode')).Html5Qrcode;
      const scanner = new Html5Qrcode('qr-reader');
      html5QrCodeRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText: string) => {
          setPayRiderId(decodedText);
          stopScanner();
          setPayOption('manual');
        },
        () => {}
      );
    } catch {
      setScanning(false);
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current) {
      try { await html5QrCodeRef.current.stop(); } catch {}
      try { await html5QrCodeRef.current.clear(); } catch {}
      html5QrCodeRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => { stopScanner(); };
  }, []);

  const handlePay = async () => {
    if (!payRiderId || !payAmount || !session?.user?.id) return;
    const amount = parseInt(payAmount);
    if (!amount || amount <= 0) return;
    setPayResult(null);
    const res = await payToRider(session.user.id, payRiderId, amount);
    setPayResult({ success: res.success, msg: res.success ? `Paid ${amount} coins to ${payRiderId}` : res.error || 'Payment failed' });
    if (res.success) {
      setPayAmount('');
      setPayRiderId('');
      const w = await getWallet(session.user.id);
      if (w.success) setWalletData(w);
    }
  };

  const handleWithdraw = async () => {
    if (!withdrawAmount || !upiId || !session?.user?.id) return;
    const amount = parseInt(withdrawAmount);
    if (![50, 100, 150, 200, 250, 300].includes(amount)) return;
    setWithdrawResult(null);
    const res = await requestWithdrawal(session.user.id, amount, upiId);
    setWithdrawResult({ success: res.success, msg: res.success ? `Withdrawal request for ₹${amount} submitted` : res.error || 'Failed' });
    if (res.success) {
      const w = await getMyWithdrawalRequests(session.user.id);
      if (w.success) setMyWithdrawals(w.requests || []);
    }
  };

  const copyRiderId = async () => {
    if (riderProfile?.riderId) {
      try {
        await navigator.clipboard.writeText(riderProfile.riderId);
        setCopiedRiderId(true);
        setTimeout(() => setCopiedRiderId(false), 2000);
      } catch {}
    }
  };

  const saveUpi = async () => {
    if (!session?.user?.id || !upiId) return;
    await saveMyUpiId(session.user.id, upiId);
    setSavedUpiId(upiId);
  };

  if (!session) return null;

  const riderIcon = typeof window !== 'undefined' ? getDriverIcon() : null;
  const userIcon = typeof window !== 'undefined' ? getUserIcon() : null;

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <span className="text-xl">🛵</span>
          <span className="font-black text-sm">LappuSawari</span>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => { setTab('wallet'); setWalletOption(null); }} className="flex items-center gap-1.5 bg-gray-800 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-gray-700 transition-all">
            <Wallet className="w-3.5 h-3.5 text-primary" />
            {walletData?.wallet?.balance || 0}
          </button>
          <button onClick={() => signOut()} className="p-2 rounded-xl hover:bg-gray-800 text-gray-400 transition-all">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex border-b border-gray-800">
        {(['take', 'give', 'wallet'] as Tab[]).map(t => (
          <button key={t} onClick={() => { setTab(t); if (t !== 'wallet') setWalletOption(null); }} className={`flex-1 py-3 text-sm font-bold transition-all relative ${tab === t ? 'text-primary' : 'text-gray-500'}`}>
            {t === 'take' ? '🛵 Take Ride' : t === 'give' ? '📍 Give Ride' : '💰 Wallet'}
            {tab === t && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <AnimatePresence mode="wait">
          {tab === 'take' && (
            <motion.div key="take" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
              <h2 className="font-black text-lg">Find a Ride</h2>
              <div className="flex flex-col gap-3">
                <select value={takePickup} onChange={e => setTakePickup(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 appearance-none cursor-pointer">
                  <option value="">From (any)</option>
                  {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
                <select value={takeDest} onChange={e => setTakeDest(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 appearance-none cursor-pointer">
                  <option value="">To (any)</option>
                  {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              {location && typeof window !== 'undefined' && (
                <div className="h-64 rounded-2xl overflow-hidden border border-gray-800">
                  <MapContainer center={[location.lat, location.lng]} zoom={15} className="h-full w-full" zoomControl={false}>
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    {nearbyRides.map(ride => ride.location?.coordinates && (
                      <Marker key={ride.id} position={[ride.location.coordinates[1], ride.location.coordinates[0]]} icon={riderIcon}>
                        <Popup>
                          <div className="text-sm font-bold">{ride.driver?.name || 'Driver'}</div>
                          <div className="text-xs text-gray-600">{ride.pickup} → {ride.dest}</div>
                        </Popup>
                      </Marker>
                    ))}
                    <Marker position={[location.lat, location.lng]} icon={userIcon}>
                      <Popup><div className="text-xs">You are here</div></Popup>
                    </Marker>
                  </MapContainer>
                </div>
              )}
              <div className="text-xs text-gray-500 text-center">
                {takePickup || takeDest ? `Showing drivers matching ${takePickup || 'any'} → ${takeDest || 'any'}` : 'Select locations to filter drivers'}
              </div>
              {nearbyRides.length === 0 ? (
                <div className="text-center py-6 text-gray-500 flex flex-col items-center gap-3">
                  <Navigation className="w-12 h-12 opacity-30" />
                  <p className="text-sm">No drivers found nearby</p>
                  <p className="text-xs text-gray-600">Try changing your pickup/destination or check back later</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <h3 className="font-bold text-sm text-gray-400">Nearby Drivers ({nearbyRides.length})</h3>
                  {nearbyRides.map(ride => (
                    <div key={ride.id} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex items-center gap-4">
                      <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm">
                        {ride.driver?.name?.charAt(0) || 'D'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-sm truncate">{ride.driver?.name || 'Driver'}</div>
                        <div className="text-xs text-gray-400 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin className="w-3 h-3 text-primary shrink-0" /> {ride.pickup || 'Nearby'}
                          <span className="mx-1">→</span>
                          <MapPin className="w-3 h-3 text-emerald-500 shrink-0" /> {ride.dest || 'Somewhere'}
                        </div>
                      </div>
                      <div className="bg-primary/10 text-primary text-xs font-bold px-3 py-1.5 rounded-xl shrink-0">
                        {(Math.random() * 1.5 + 0.3).toFixed(1)}km
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {tab === 'give' && (
            <motion.div key="give" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
              <h2 className="font-black text-lg">Share Your Ride</h2>
              {!sharingLive ? (
                <div className="flex flex-col gap-4">
                  <select value={pickup} onChange={e => setPickup(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 appearance-none cursor-pointer">
                    <option value="">Your pickup area</option>
                    {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <select value={dest} onChange={e => setDest(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 appearance-none cursor-pointer">
                    <option value="">Where are you going?</option>
                    {LOCATIONS.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <button onClick={startSharing} disabled={!pickup || !dest} className="w-full bg-primary text-white font-bold py-4 rounded-2xl text-lg hover:bg-primary/90 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                    <LocateFixed className="w-5 h-5" />
                    Start Sharing Location
                  </button>
                  <p className="text-xs text-gray-500 text-center">Your live location will be visible to people within 2km</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 py-8">
                  <div className="h-20 w-20 rounded-full bg-emerald-500/20 flex items-center justify-center animate-pulse">
                    <Locate className="w-8 h-8 text-emerald-500" />
                  </div>
                  <div className="text-center">
                    <div className="font-bold text-emerald-500">Live</div>
                    <div className="text-sm text-gray-400 mt-1">{pickup} → {dest}</div>
                  </div>
                  <button onClick={stopSharing} className="bg-red-500/10 border border-red-500/20 text-red-400 font-bold py-3 px-8 rounded-2xl hover:bg-red-500/20 transition-all">Stop Sharing</button>
                </div>
              )}
            </motion.div>
          )}

          {tab === 'wallet' && (
            <motion.div key="wallet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
              <div className="bg-gradient-to-br from-primary/20 to-primary/5 rounded-3xl p-6 text-center border border-primary/10">
                <div className="text-gray-400 text-xs mb-1">Balance</div>
                <div className="text-4xl font-black text-primary">{walletData?.wallet?.balance || 0} <span className="text-lg text-gray-400 font-bold">coins</span></div>
              </div>

              {!walletOption && (
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => setWalletOption('qrcode')} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col items-center gap-2 hover:border-primary/30 transition-all">
                    <QrCode className="w-6 h-6 text-primary" />
                    <span className="text-xs font-bold">Show QR Code</span>
                  </button>
                  <button onClick={() => setWalletOption('riderid')} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col items-center gap-2 hover:border-primary/30 transition-all">
                    <IdCard className="w-6 h-6 text-primary" />
                    <span className="text-xs font-bold">Show Rider ID</span>
                  </button>
                  <button onClick={() => setWalletOption('pay')} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col items-center gap-2 hover:border-primary/30 transition-all">
                    <SendHorizontal className="w-6 h-6 text-emerald-500" />
                    <span className="text-xs font-bold">Pay to Rider</span>
                  </button>
                  <button onClick={() => setWalletOption('recharge')} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col items-center gap-2 hover:border-primary/30 transition-all">
                    <ArrowDownUp className="w-6 h-6 text-yellow-500" />
                    <span className="text-xs font-bold">Request Recharge</span>
                  </button>
                  <button onClick={() => setWalletOption('withdraw')} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col items-center gap-2 hover:border-primary/30 transition-all col-span-2">
                    <BadgeIndianRupee className="w-6 h-6 text-purple-500" />
                    <span className="text-xs font-bold">Withdraw Coin</span>
                  </button>
                </div>
              )}

              {walletOption === 'qrcode' && (
                <div className="bg-gray-900 rounded-3xl p-6 border border-gray-800 flex flex-col items-center gap-4">
                  <button onClick={() => setWalletOption(null)} className="self-start text-gray-400 hover:text-white transition-all">
                    <X className="w-5 h-5" />
                  </button>
                  <h3 className="font-bold text-sm">Your QR Code</h3>
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt="QR Code" className="w-48 h-48 rounded-2xl" />
                  ) : (
                    <canvas ref={qrCanvasRef} className="w-48 h-48" />
                  )}
                  <p className="text-xs text-gray-400">Scan this to pay coins to me</p>
                  <p className="font-mono text-sm text-primary font-bold">{riderProfile?.riderId}</p>
                </div>
              )}

              {walletOption === 'riderid' && (
                <div className="bg-gray-900 rounded-3xl p-6 border border-gray-800 flex flex-col items-center gap-4">
                  <button onClick={() => setWalletOption(null)} className="self-start text-gray-400 hover:text-white transition-all">
                    <X className="w-5 h-5" />
                  </button>
                  <IdCard className="w-10 h-10 text-primary" />
                  <h3 className="font-bold text-sm">Your Rider ID</h3>
                  <div className="bg-gray-800 px-6 py-3 rounded-2xl font-mono text-xl font-black text-primary tracking-wider">
                    {riderProfile?.riderId || '---'}
                  </div>
                  <button onClick={copyRiderId} className="flex items-center gap-2 bg-primary/10 text-primary text-xs font-bold px-4 py-2 rounded-xl hover:bg-primary/20 transition-all">
                    {copiedRiderId ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedRiderId ? 'Copied!' : 'Copy Rider ID'}
                  </button>
                </div>
              )}

              {walletOption === 'pay' && (
                <div className="bg-gray-900 rounded-3xl p-4 border border-gray-800 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm">Pay to Rider</h3>
                    <button onClick={() => setWalletOption(null)} className="text-gray-400 hover:text-white transition-all">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  {!payOption && (
                    <div className="flex flex-col gap-3">
                      <button onClick={() => { setPayOption('scan'); startScanner(); }} className="bg-gray-800 rounded-2xl p-4 flex items-center gap-3 hover:border-primary/30 border border-gray-700 transition-all">
                        <Camera className="w-6 h-6 text-primary" />
                        <div className="text-left">
                          <div className="font-bold text-sm">Scan QR Code</div>
                          <div className="text-xs text-gray-400">Use camera to scan rider's QR</div>
                        </div>
                      </button>
                      <button onClick={() => setPayOption('manual')} className="bg-gray-800 rounded-2xl p-4 flex items-center gap-3 hover:border-primary/30 border border-gray-700 transition-all">
                        <Smartphone className="w-6 h-6 text-primary" />
                        <div className="text-left">
                          <div className="font-bold text-sm">Pay on Rider's ID</div>
                          <div className="text-xs text-gray-400">Enter rider ID manually</div>
                        </div>
                      </button>
                    </div>
                  )}
                  {scanning && (
                    <div className="flex flex-col items-center gap-3">
                      <div id="qr-reader" ref={scannerRef} className="w-full max-w-xs rounded-2xl overflow-hidden" />
                      <button onClick={stopScanner} className="text-red-400 text-xs font-bold bg-red-500/10 px-4 py-2 rounded-xl">Cancel Scan</button>
                    </div>
                  )}
                  {payOption === 'manual' && !scanning && (
                    <div className="flex flex-col gap-3">
                      <input type="text" placeholder="Enter Rider ID (e.g. LSR-A7F3K2)" value={payRiderId} onChange={e => setPayRiderId(e.target.value.toUpperCase())} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500 tracking-wider text-center font-bold" />
                      <input type="number" placeholder="Amount in coins" value={payAmount} onChange={e => setPayAmount(e.target.value.replace(/\D/g, ''))} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500 text-center" />
                      <button onClick={handlePay} disabled={!payRiderId || !payAmount} className="w-full bg-emerald-500 text-white font-bold py-3 rounded-2xl text-sm hover:bg-emerald-500/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                        <SendHorizontal className="w-4 h-4" /> Pay {payAmount || '0'} Coins
                      </button>
                      <button onClick={() => { setPayOption(null); setPayRiderId(''); setPayAmount(''); setPayResult(null); }} className="text-xs text-gray-500 text-center">Back</button>
                      {payResult && (
                        <div className={`text-xs font-bold text-center p-3 rounded-xl ${payResult.success ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                          {payResult.msg}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {walletOption === 'recharge' && (
                <div className="bg-gray-900 rounded-3xl p-4 border border-gray-800 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm">Request Recharge</h3>
                    <button onClick={() => setWalletOption(null)} className="text-gray-400 hover:text-white transition-all">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  {upiConfig ? (
                    <div className="flex flex-col items-center gap-3 pb-3 border-b border-gray-800">
                      <p className="text-xs text-gray-400">Pay to this UPI ID:</p>
                      <div className="bg-gray-800 px-4 py-2 rounded-xl font-mono text-sm text-primary font-bold">{upiConfig.upiId}</div>
                      {upiConfig.qrCodeUrl && <img src={upiConfig.qrCodeUrl} alt="UPI QR" className="w-32 h-32 rounded-xl" />}
                    </div>
                  ) : (
                    <div className="text-center text-gray-500 text-xs py-2">Admin hasn't set up UPI yet</div>
                  )}
                  <input type="number" placeholder="Amount (min 10)" value={rechargeAmount} onChange={e => setRechargeAmount(e.target.value.replace(/\D/g, ''))} min={10} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
                  <input type="text" placeholder="12-digit Transaction ID" maxLength={12} value={txnId} onChange={e => setTxnId(e.target.value.replace(/\D/g, '').slice(0, 12))} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500 tracking-[0.2em] text-center" />
                  <label className="flex items-center justify-center gap-2 w-full h-12 rounded-2xl bg-gray-800 border border-dashed border-gray-600 text-gray-400 text-sm cursor-pointer hover:bg-gray-750 transition-all">
                    {screenshotPreview ? <img src={screenshotPreview} alt="Preview" className="h-10 rounded-lg" /> : 'Upload Payment Screenshot'}
                    <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { setScreenshotFile(f); setScreenshotPreview(URL.createObjectURL(f)); } }} />
                  </label>
                  <button onClick={handleRecharge} disabled={!rechargeAmount || parseInt(rechargeAmount) < 10 || txnId.length !== 12 || !screenshotFile || uploading} className="w-full bg-primary text-white font-bold py-3 rounded-2xl text-sm hover:bg-primary/90 transition-all disabled:opacity-50">{uploading ? 'Uploading...' : 'Submit Request'}</button>
                </div>
              )}

              {walletOption === 'withdraw' && (
                <div className="bg-gray-900 rounded-3xl p-4 border border-gray-800 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-sm">Withdraw Coins</h3>
                      <p className="text-xs text-gray-500 mt-0.5">Min ₹50 • Max ₹300 • Platform fee ₹5</p>
                    </div>
                    <button onClick={() => setWalletOption(null)} className="text-gray-400 hover:text-white transition-all">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[50, 100, 150, 200, 250, 300].map(amt => (
                      <button key={amt} onClick={() => setWithdrawAmount(amt.toString())} className={`py-3 rounded-xl text-sm font-bold border transition-all ${withdrawAmount === amt.toString() ? 'bg-primary text-white border-primary' : 'bg-gray-800 text-gray-300 border-gray-700 hover:border-gray-600'}`}>
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                  <div className="bg-gray-800 rounded-2xl p-3 flex items-center justify-between">
                    <span className="text-xs text-gray-400">You'll receive</span>
                    <span className="text-lg font-black text-emerald-400">₹{withdrawAmount ? parseInt(withdrawAmount) - 5 : 0}</span>
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">Your UPI ID (required for withdrawal)</label>
                    <input type="text" placeholder="example@upi" value={upiId} onChange={e => setUpiId(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
                    {savedUpiId && savedUpiId !== upiId && (
                      <button onClick={saveUpi} className="mt-2 text-xs text-primary font-bold bg-primary/10 px-3 py-1.5 rounded-xl hover:bg-primary/20 transition-all">Save UPI ID</button>
                    )}
                    {!savedUpiId && upiId && (
                      <button onClick={saveUpi} className="mt-2 text-xs text-primary font-bold bg-primary/10 px-3 py-1.5 rounded-xl hover:bg-primary/20 transition-all">Save UPI ID</button>
                    )}
                  </div>
                  <button onClick={handleWithdraw} disabled={!withdrawAmount || !upiId} className="w-full bg-purple-500 text-white font-bold py-3 rounded-2xl text-sm hover:bg-purple-500/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                    <BadgeIndianRupee className="w-4 h-4" /> Request Withdrawal
                  </button>
                  {withdrawResult && (
                    <div className={`text-xs font-bold text-center p-3 rounded-xl ${withdrawResult.success ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                      {withdrawResult.msg}
                    </div>
                  )}
                  {myWithdrawals.length > 0 && (
                    <div className="flex flex-col gap-2 mt-2">
                      <h4 className="font-bold text-xs text-gray-400">Withdrawal Requests</h4>
                      {myWithdrawals.map((r: any) => (
                        <div key={r.id} className="flex justify-between items-center bg-gray-800 rounded-xl p-3 text-xs">
                          <div>
                            <span className="font-bold">₹{r.amount}</span>
                            <span className="text-gray-500 ml-2 font-mono">{r.upiId}</span>
                          </div>
                          <span className={`font-bold px-2 py-1 rounded-full ${r.status === 'pending' ? 'bg-yellow-500/10 text-yellow-400' : r.status === 'approved' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>{r.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {myRequests.length > 0 && !walletOption && (
                <div className="flex flex-col gap-2">
                  <h3 className="font-bold text-sm text-gray-400">Recharge Requests</h3>
                  {myRequests.map((r: any) => (
                    <div key={r.id} className="flex justify-between items-center bg-gray-900 rounded-2xl p-4 border border-gray-800 text-sm">
                      <div className="flex flex-col">
                        <span className="font-bold">{r.amount} coins</span>
                        <span className="text-xs text-gray-500 font-mono">{r.transactionId}</span>
                      </div>
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${r.status === 'pending' ? 'bg-yellow-500/10 text-yellow-400' : r.status === 'approved' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>{r.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {!walletOption && (
                <div className="flex flex-col gap-2">
                  <h3 className="font-bold text-sm text-gray-400">Recent</h3>
                  {(!walletData?.transactions || walletData.transactions.length === 0) && <div className="text-gray-600 text-sm text-center py-6">No transactions yet</div>}
                  {walletData?.transactions?.map((t: any) => (
                    <div key={t.id} className="flex justify-between items-center bg-gray-900 rounded-2xl p-4 border border-gray-800 text-sm">
                      <div className="flex flex-col">
                        <span className="text-gray-400 capitalize">{t.type.replace('_', ' ')}</span>
                        {t.peer && <span className="text-[10px] text-gray-600">{t.peer}</span>}
                      </div>
                      <span className={`font-bold ${t.amount > 0 ? 'text-emerald-500' : 'text-red-400'}`}>{t.amount > 0 ? '+' : ''}{t.amount}</span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
