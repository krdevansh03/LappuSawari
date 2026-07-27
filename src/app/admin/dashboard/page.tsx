'use client';

import { useState, useEffect } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Wallet, LogOut, Check, X, Shield, CreditCard, Save, Image, ExternalLink, BadgeIndianRupee } from 'lucide-react';
import { adminGetUsers, adminGetRechargeRequests, adminApproveRecharge, adminRejectRecharge, adminGetUpiConfig, adminSaveUpiWithImage, adminGetWithdrawalRequests, adminApproveWithdrawal, adminRejectWithdrawal } from '@/actions';

type Tab = 'recharges' | 'users' | 'upi' | 'withdrawals';

export default function AdminDashboard() {
  const { data: session } = useSession();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('recharges');
  const [users, setUsers] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [upiId, setUpiId] = useState('');
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [previewImg, setPreviewImg] = useState('');

  useEffect(() => {
    if (!session) router.push('/');
    else if (session.user?.role !== 'admin') router.push('/dashboard');
  }, [session, router]);

  useEffect(() => {
    if (session?.user?.role === 'admin') {
      adminGetRechargeRequests().then(r => { if (r.success) setRequests(r.requests || []); });
      adminGetUsers().then(r => { if (r.success) setUsers(r.users || []); });
      adminGetUpiConfig().then(r => { if (r.success && r.config) { setUpiId(r.config.upiId || ''); setQrPreview(r.config.qrCodeUrl || ''); } });
      adminGetWithdrawalRequests().then(r => { if (r.success) setWithdrawals(r.requests || []); });
    }
  }, [session?.user?.role]);

  const handleApprove = async (id: string) => {
    const res = await adminApproveRecharge(id);
    if (res.success) {
      const r = await adminGetRechargeRequests();
      if (r.success) setRequests(r.requests || []);
      const u = await adminGetUsers();
      if (u.success) setUsers(u.users || []);
    }
  };

  const handleReject = async (id: string) => {
    const res = await adminRejectRecharge(id);
    if (res.success) {
      const r = await adminGetRechargeRequests();
      if (r.success) setRequests(r.requests || []);
    }
  };

  const handleApproveWithdrawal = async (id: string) => {
    const res = await adminApproveWithdrawal(id);
    if (res.success) {
      const r = await adminGetWithdrawalRequests();
      if (r.success) setWithdrawals(r.requests || []);
      const u = await adminGetUsers();
      if (u.success) setUsers(u.users || []);
    }
  };

  const handleRejectWithdrawal = async (id: string) => {
    const res = await adminRejectWithdrawal(id);
    if (res.success) {
      const r = await adminGetWithdrawalRequests();
      if (r.success) setWithdrawals(r.requests || []);
    }
  };

  const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const saveUpi = async () => {
    if (!upiId) return;
    setSaving(true);
    setSaveMsg('');
    let base64Image: string | null = null;
    if (qrFile) base64Image = await toBase64(qrFile);
    const res = await adminSaveUpiWithImage(upiId, base64Image, qrPreview);
    if (res.success) {
      if (res.qrCodeUrl) setQrPreview(res.qrCodeUrl);
      setSaveMsg('Saved');
      setTimeout(() => setSaveMsg(''), 2000);
    } else {
      setSaveMsg('Failed: ' + (res.error || 'unknown'));
    }
    setSaving(false);
    setQrFile(null);
  };

  if (!session || session.user?.role !== 'admin') return null;

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          <span className="font-black text-sm">Admin Panel</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500">{session.user?.name}</span>
          <button onClick={() => signOut()} className="p-2 rounded-xl hover:bg-gray-800 text-gray-400 transition-all"><LogOut className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-gray-800 overflow-x-auto">
        {(['recharges', 'withdrawals', 'users', 'upi'] as Tab[]).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-3 text-xs sm:text-sm font-bold transition-all relative whitespace-nowrap px-2 sm:px-4 ${tab === t ? 'text-primary' : 'text-gray-500'}`}>
            {t === 'recharges' ? '💰 Recharges' : t === 'withdrawals' ? '💳 Withdrawals' : t === 'users' ? '👥 Users' : '⚙️ UPI Settings'}
            {tab === t && <motion.div layoutId="admin-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        <AnimatePresence mode="wait">
          {tab === 'recharges' && (
            <motion.div key="recharges" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-3 max-w-2xl mx-auto w-full">
              <h2 className="font-black text-lg">Pending Recharge Requests</h2>
              {requests.length === 0 ? (
                <div className="text-center py-16 text-gray-500 flex flex-col items-center gap-3">
                  <Wallet className="w-12 h-12 opacity-30" />
                  <p className="text-sm">No pending requests</p>
                </div>
              ) : (
                requests.map(r => (
                  <div key={r.id} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm shrink-0">{r.userName?.charAt(0) || '?'}</div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{r.userName}</div>
                        <div className="text-xs text-gray-400">{r.amount} coins</div>
                        <div className="text-[10px] text-gray-600 font-mono truncate">Txn: {r.transactionId}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      {r.screenshotUrl && <button onClick={() => setPreviewImg(r.screenshotUrl)} className="bg-gray-800 text-gray-400 p-2 rounded-xl hover:bg-gray-700 transition-all"><Image className="w-4 h-4" /></button>}
                      <button onClick={() => handleApprove(r.id)} className="bg-emerald-500/10 text-emerald-400 p-2 rounded-xl hover:bg-emerald-500/20 transition-all"><Check className="w-4 h-4" /></button>
                      <button onClick={() => handleReject(r.id)} className="bg-red-500/10 text-red-400 p-2 rounded-xl hover:bg-red-500/20 transition-all"><X className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))
              )}
            </motion.div>
          )}

          {tab === 'withdrawals' && (
            <motion.div key="withdrawals" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-3 max-w-2xl mx-auto w-full">
              <h2 className="font-black text-lg">Pending Withdrawal Requests</h2>
              {withdrawals.length === 0 ? (
                <div className="text-center py-16 text-gray-500 flex flex-col items-center gap-3">
                  <BadgeIndianRupee className="w-12 h-12 opacity-30" />
                  <p className="text-sm">No pending withdrawal requests</p>
                </div>
              ) : (
                withdrawals.map(r => (
                  <div key={r.id} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="h-10 w-10 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 font-bold text-sm shrink-0">{r.userName?.charAt(0) || '?'}</div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{r.userName}</div>
                        <div className="text-xs text-purple-400 font-bold">₹{r.amount} (payout: ₹{r.amount - 5})</div>
                        <div className="text-[10px] text-gray-600 font-mono truncate">UPI: {r.upiId}</div>
                        <div className="text-[10px] text-gray-600">{r.riderId}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button onClick={() => handleApproveWithdrawal(r.id)} className="bg-emerald-500/10 text-emerald-400 p-2 rounded-xl hover:bg-emerald-500/20 transition-all"><Check className="w-4 h-4" /></button>
                      <button onClick={() => handleRejectWithdrawal(r.id)} className="bg-red-500/10 text-red-400 p-2 rounded-xl hover:bg-red-500/20 transition-all"><X className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))
              )}
            </motion.div>
          )}

          {tab === 'users' && (
            <motion.div key="users" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-3 max-w-2xl mx-auto w-full">
              <h2 className="font-black text-lg">All Users</h2>
              {users.length === 0 ? (
                <div className="text-center py-16 text-gray-500 flex flex-col items-center gap-3">
                  <Users className="w-12 h-12 opacity-30" />
                  <p className="text-sm">No users yet</p>
                </div>
              ) : (
                users.map(u => (
                  <div key={u.id} className="bg-gray-900 rounded-2xl p-4 border border-gray-800 flex items-center gap-4">
                    <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm shrink-0">{u.name?.charAt(0) || '?'}</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm truncate">{u.name} {u.role === 'admin' && <span className="text-xs text-primary ml-1">(admin)</span>}</div>
                      <div className="text-xs text-gray-400 truncate">{u.email}</div>
                      <div className="text-[10px] text-gray-600 font-mono">{u.riderId}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold">{u.balance} coins</div>
                    </div>
                  </div>
                ))
              )}
            </motion.div>
          )}

          {tab === 'upi' && (
            <motion.div key="upi" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="max-w-md mx-auto w-full">
              <h2 className="font-black text-lg mb-4">UPI Payment Settings</h2>
              <div className="bg-gray-900 rounded-3xl p-5 border border-gray-800 flex flex-col gap-4">
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">UPI ID</label>
                  <input type="text" placeholder="example@upi" value={upiId} onChange={e => setUpiId(e.target.value)} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-600" />
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">QR Code Image</label>
                  <label className="flex items-center justify-center gap-2 w-full h-24 rounded-2xl bg-gray-800 border border-dashed border-gray-600 text-gray-400 text-sm cursor-pointer hover:bg-gray-750 transition-all">
                    {qrFile || qrPreview ? (
                      <img src={qrFile ? URL.createObjectURL(qrFile) : qrPreview} alt="QR Preview" className="h-20 rounded-xl" />
                    ) : (
                      <div className="flex flex-col items-center gap-1"><CreditCard className="w-5 h-5" /><span>Upload QR Code</span></div>
                    )}
                    <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) setQrFile(f); }} />
                  </label>
                </div>
                <button onClick={saveUpi} disabled={!upiId || saving} className="w-full flex items-center justify-center gap-2 bg-primary text-white font-bold py-3 rounded-2xl text-sm hover:bg-primary/90 transition-all disabled:opacity-50">
                  <Save className="w-4 h-4" />{saving ? 'Saving...' : 'Save Settings'}
                </button>
                {saveMsg && <div className={`text-xs text-center font-bold ${saveMsg === 'Saved' ? 'text-emerald-400' : 'text-red-400'}`}>{saveMsg}</div>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Screenshot preview modal */}
      {previewImg && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setPreviewImg('')}>
          <img src={previewImg} alt="Screenshot" className="max-w-full max-h-full rounded-2xl" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
