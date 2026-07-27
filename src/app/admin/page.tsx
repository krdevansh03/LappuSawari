'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';

export default function AdminLogin() {
  const router = useRouter();
  const [userid, setUserid] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (userid !== 'krdevansh') { setError('Invalid credentials'); return; }
    const res = await signIn('credentials', { email: 'krdevansh@admin.lappu', password, redirect: false });
    if (res?.error) setError('Invalid credentials');
    else router.push('/admin/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-gray-900 via-black to-gray-900 px-6">
      <motion.form initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} onSubmit={handleSubmit} className="w-full max-w-sm flex flex-col gap-5">
        <div className="text-center mb-4">
          <span className="text-3xl">🛵</span>
          <h1 className="text-2xl font-black text-white mt-2">Admin Login</h1>
        </div>
        {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-3 rounded-2xl text-center">{error}</div>}
        <input type="text" placeholder="User ID" value={userid} onChange={e => setUserid(e.target.value)} required className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
        <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
        <button type="submit" className="w-full bg-primary text-white font-bold py-3 rounded-2xl hover:bg-primary/90 transition-all">Sign In as Admin</button>
        <button type="button" onClick={() => router.push('/')} className="text-center text-gray-500 text-sm hover:text-gray-300 transition-colors">Back to home</button>
      </motion.form>
    </div>
  );
}
