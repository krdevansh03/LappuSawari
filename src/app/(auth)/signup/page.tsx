'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { sendOtp, verifyOtpAndSignUp } from '@/actions';

export default function SignUp() {
  const router = useRouter();
  const [step, setStep] = useState<'register' | 'otp'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await sendOtp({ name, email, password });
    setLoading(false);
    if (res.success) setStep('otp');
    else setError(res.error || 'Failed');
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await verifyOtpAndSignUp({ email, otp });
    setLoading(false);
    if (res.success) router.push('/signin');
    else setError(res.error || 'Invalid OTP');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-gray-900 via-black to-gray-900 px-6">
      {step === 'register' ? (
        <motion.form initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} onSubmit={handleRegister} className="w-full max-w-sm flex flex-col gap-5">
          <div className="text-center mb-4">
            <span className="text-3xl">🛵</span>
            <h1 className="text-2xl font-black text-white mt-2">Create Account</h1>
          </div>
          {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-3 rounded-2xl text-center">{error}</div>}
          <input type="text" placeholder="Name" value={name} onChange={e => setName(e.target.value)} required className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
          <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
          <input type="password" placeholder="Password (min 6 chars)" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-primary/50 placeholder:text-gray-500" />
          <button type="submit" disabled={loading} className="w-full bg-primary text-white font-bold py-3 rounded-2xl hover:bg-primary/90 transition-all disabled:opacity-50">{loading ? 'Sending OTP...' : 'Send OTP'}</button>
          <p className="text-center text-gray-500 text-sm">Already have an account? <Link href="/signin" className="text-primary hover:underline">Sign in</Link></p>
        </motion.form>
      ) : (
        <motion.form initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} onSubmit={handleVerify} className="w-full max-w-sm flex flex-col gap-5">
          <div className="text-center mb-4">
            <span className="text-3xl">🛵</span>
            <h1 className="text-2xl font-black text-white mt-2">Verify OTP</h1>
            <p className="text-gray-500 text-sm mt-1">Enter the code sent to {email}</p>
          </div>
          {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-3 rounded-2xl text-center">{error}</div>}
          <input type="text" placeholder="6-digit OTP" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} required maxLength={6} className="w-full h-12 px-4 rounded-2xl bg-gray-800 border border-gray-700 text-white text-sm text-center text-lg tracking-[0.5em] focus:outline-none focus:border-primary/50 placeholder:text-gray-600" />
          <button type="submit" disabled={loading || otp.length !== 6} className="w-full bg-primary text-white font-bold py-3 rounded-2xl hover:bg-primary/90 transition-all disabled:opacity-50">{loading ? 'Verifying...' : 'Verify & Sign Up'}</button>
          <button type="button" onClick={() => { setStep('register'); setError(''); setOtp(''); }} className="text-center text-gray-500 text-sm hover:text-gray-300 transition-colors">Change email or password</button>
        </motion.form>
      )}
    </div>
  );
}
