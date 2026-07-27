'use server';

import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { connectToDatabase, getCollection, toObjectId, fromObjectId } from '@/lib/db';

async function sendEmail(to: string, subject: string, html: string) {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: false,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({ from: `"LappuSawari" <${process.env.SMTP_USER}>`, to, subject, html });
}

export async function sendOtp(data: { name: string; email: string; password: string }) {
  try {
    await connectToDatabase();
    const users = getCollection('users');
    const existing = await users.findOne({ email: data.email });
    if (existing) return { success: false, error: 'Email already registered' };

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otps = getCollection('otps');
    await otps.deleteMany({ email: data.email });
    await otps.insertOne({ email: data.email, name: data.name, password: data.password, otp, createdAt: new Date() });

    console.log('========================================');
    console.log(`  OTP for ${data.email}: ${otp}`);
    console.log('========================================');

    await sendEmail(data.email, 'Your LappuSawari OTP',
      `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#f9fafb;border-radius:16px">
        <div style="font-size:24px;margin-bottom:16px">🛵 LappuSawari</div>
        <p style="color:#374151;font-size:14px;line-height:1.6">Hi ${data.name},</p>
        <p style="color:#374151;font-size:14px;line-height:1.6">Your OTP for signup is:</p>
        <div style="background:#3b82f6;color:white;font-size:32px;font-weight:900;letter-spacing:8px;text-align:center;padding:20px;border-radius:12px;margin:16px 0">${otp}</div>
        <p style="color:#6b7280;font-size:12px">This OTP expires in 5 minutes.</p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0">
        <p style="color:#9ca3af;font-size:11px;text-align:center">LappuSawari — Share rides. Save money. Go together.</p>
      </div>`
    );

    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function verifyOtpAndSignUp(data: { email: string; otp: string }) {
  try {
    await connectToDatabase();
    const otps = getCollection('otps');
    const record = await otps.findOne({ email: data.email, otp: data.otp });
    if (!record) return { success: false, error: 'Invalid or expired OTP' };

    const hashed = await bcrypt.hash(record.password, 10);
    const users = getCollection('users');
    const riderId = `LSR-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const result = await users.insertOne({
      name: record.name,
      email: record.email,
      password: hashed,
      image: null,
      riderId,
      createdAt: new Date(),
    });

    const wallets = getCollection('wallets');
    await wallets.insertOne({ userId: fromObjectId(result.insertedId), balance: 0, createdAt: new Date() });

    await otps.deleteMany({ email: data.email });

    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getWallet(userId: string) {
  try {
    const wallets = getCollection('wallets');
    const transactions = getCollection('transactions');
    const wallet = await wallets.findOne({ userId });
    const txns = await transactions.find({ userId }).sort({ createdAt: -1 }).limit(20).toArray();
    return { success: true, wallet: wallet || { balance: 0 }, transactions: txns.map(t => ({ ...t, id: fromObjectId(t._id) })) };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function createRide(userId: string, data: { pickup: string; dest: string; lat: number; lng: number; destLat: number; destLng: number }) {
  try {
    const rides = getCollection('rides');
    // Remove old ride for this driver
    await rides.deleteMany({ driverId: userId });
    const result = await rides.insertOne({
      driverId: userId,
      pickup: data.pickup,
      dest: data.dest,
      location: { type: 'Point', coordinates: [data.lng, data.lat] },
      destLocation: { type: 'Point', coordinates: [data.destLng, data.destLat] },
      active: true,
      createdAt: new Date(),
    });
    return { success: true, id: fromObjectId(result.insertedId) };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function updateLocation(userId: string, lat: number, lng: number) {
  try {
    const rides = getCollection('rides');
    await rides.updateOne(
      { driverId: userId, active: true },
      { $set: { location: { type: 'Point', coordinates: [lng, lat] } } }
    );
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function stopRide(userId: string) {
  try {
    const rides = getCollection('rides');
    await rides.deleteMany({ driverId: userId });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function requestRecharge(userId: string, amount: number, transactionId: string, base64Image: string) {
  try {
    await connectToDatabase();
    let screenshotUrl = '';
    if (base64Image) {
      const matches = base64Image.match(/^data:image\/(\w+);base64,(.+)$/);
      if (matches) {
        const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
        await mkdir(uploadsDir, { recursive: true });
        const filename = `ss-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
        await writeFile(path.join(uploadsDir, filename), buffer);
        screenshotUrl = `/uploads/${filename}`;
      }
    }
    const requests = getCollection('rechargeRequests');
    await requests.insertOne({ userId, amount, transactionId, screenshotUrl, status: 'pending', createdAt: new Date() });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getMyRechargeRequests(userId: string) {
  try {
    await connectToDatabase();
    const requests = getCollection('rechargeRequests');
    const items = await requests.find({ userId }).sort({ createdAt: -1 }).toArray();
    return { success: true, requests: items.map(r => ({ ...r, id: fromObjectId(r._id) })) };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminGetUsers() {
  try {
    await connectToDatabase();
    const users = getCollection('users');
    const wallets = getCollection('wallets');
    const all = await users.find({}).toArray();
    const walletList = await wallets.find({}).toArray();
    const walletMap = Object.fromEntries(walletList.map(w => [w.userId, w.balance]));
    return {
      success: true,
      users: all.map(u => ({ id: fromObjectId(u._id), name: u.name, email: u.email, role: u.role || 'user', riderId: u.riderId || '', balance: walletMap[fromObjectId(u._id)] || 0 })),
    };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminGetRechargeRequests() {
  try {
    await connectToDatabase();
    const requests = getCollection('rechargeRequests');
    const users = getCollection('users');
    const items = await requests.find({ status: 'pending' }).sort({ createdAt: -1 }).toArray();
    const userIds = [...new Set(items.map(r => r.userId))];
    const userMap = Object.fromEntries((await users.find({ _id: { $in: userIds.map(id => toObjectId(id)) } }).toArray()).map(u => [fromObjectId(u._id), u.name]));
    return {
      success: true,
      requests: items.map(r => ({ id: fromObjectId(r._id), userId: r.userId, userName: userMap[r.userId] || 'Unknown', amount: r.amount, transactionId: r.transactionId, screenshotUrl: r.screenshotUrl, status: r.status, createdAt: r.createdAt })),
    };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminApproveRecharge(requestId: string) {
  try {
    await connectToDatabase();
    const requests = getCollection('rechargeRequests');
    const objId = toObjectId(requestId);
    const req = await requests.findOne({ _id: objId });
    if (!req || req.status !== 'pending') return { success: false, error: 'Request not found or already processed' };

    const wallets = getCollection('wallets');
    await wallets.updateOne({ userId: req.userId }, { $inc: { balance: req.amount } });

    const transactions = getCollection('transactions');
    await transactions.insertOne({ userId: req.userId, type: 'recharge', amount: req.amount, createdAt: new Date() });

    await requests.updateOne({ _id: objId }, { $set: { status: 'approved' } });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminRejectRecharge(requestId: string) {
  try {
    await connectToDatabase();
    const requests = getCollection('rechargeRequests');
    const objId = toObjectId(requestId);
    const req = await requests.findOne({ _id: objId });
    if (!req || req.status !== 'pending') return { success: false, error: 'Request not found or already processed' };

    await requests.updateOne({ _id: objId }, { $set: { status: 'rejected' } });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminGetUpiConfig() {
  try {
    await connectToDatabase();
    const config = getCollection('config');
    const doc = await config.findOne({ key: 'upi_config' });
    return { success: true, config: doc ? { upiId: doc.upiId, qrCodeUrl: doc.qrCodeUrl } : null };
  } catch (e: any) {
    return { success: false, error: e.message, config: null };
  }
}

export async function adminSaveUpiConfig(upiId: string, qrCodeUrl: string) {
  try {
    await connectToDatabase();
    const config = getCollection('config');
    await config.updateOne(
      { key: 'upi_config' },
      { $set: { upiId, qrCodeUrl } },
      { upsert: true }
    );
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminSaveUpiWithImage(upiId: string, base64Image: string | null, existingQrUrl: string) {
  try {
    await connectToDatabase();
    let qrCodeUrl = existingQrUrl;

    if (base64Image) {
      const matches = base64Image.match(/^data:image\/(\w+);base64,(.+)$/);
      if (!matches) return { success: false, error: 'Invalid image data' };
      const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
      const buffer = Buffer.from(matches[2], 'base64');
      const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
      await mkdir(uploadsDir, { recursive: true });
      const filename = `qr-${Date.now()}.${ext}`;
      await writeFile(path.join(uploadsDir, filename), buffer);
      qrCodeUrl = `/uploads/${filename}`;
    }

    const config = getCollection('config');
    await config.updateOne(
      { key: 'upi_config' },
      { $set: { upiId, qrCodeUrl } },
      { upsert: true }
    );
    return { success: true, qrCodeUrl };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getNearbyRides(lat: number, lng: number, pickup?: string, dest?: string) {
  try {
    const rides = getCollection('rides');
    const users = getCollection('users');

    const match: any = { active: true, location: { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: 2000 } } };
    if (pickup) match.pickup = pickup;
    if (dest) match.dest = dest;

    const nearby = await rides.aggregate([{ $match: match }]).toArray();

    const driverIds = [...new Set(nearby.map(r => r.driverId))];
    const drivers = await users.find({ _id: { $in: driverIds.map(id => toObjectId(id)) } }).toArray();
    const driverMap = Object.fromEntries(drivers.map(d => [fromObjectId(d._id), { id: fromObjectId(d._id), name: d.name, image: d.image }]));

    return {
      success: true,
      rides: nearby.map(r => ({
        id: fromObjectId(r._id),
        driverId: r.driverId,
        pickup: r.pickup,
        dest: r.dest,
        location: r.location,
        destLocation: r.destLocation,
        driver: driverMap[r.driverId] || null,
      })),
    };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getRiderProfile(userId: string) {
  try {
    await connectToDatabase();
    const users = getCollection('users');
    const user = await users.findOne({ _id: toObjectId(userId) });
    if (!user) return { success: false, error: 'User not found' };
    let riderId = user.riderId;
    if (!riderId) {
      riderId = `LSR-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      await users.updateOne({ _id: user._id }, { $set: { riderId } });
    }
    return { success: true, riderId, name: user.name, email: user.email };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getUserByRiderId(riderId: string) {
  try {
    await connectToDatabase();
    const users = getCollection('users');
    const user = await users.findOne({ riderId: riderId.toUpperCase() });
    if (!user) return { success: false, error: 'No user found with this Rider ID' };
    return { success: true, userId: fromObjectId(user._id), name: user.name, riderId: user.riderId };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function payToRider(senderUserId: string, receiverRiderId: string, amount: number) {
  try {
    await connectToDatabase();
    const wallets = getCollection('wallets');
    const users = getCollection('users');
    const transactions = getCollection('transactions');

    const receiver = await users.findOne({ riderId: receiverRiderId.toUpperCase() });
    if (!receiver) return { success: false, error: 'Invalid Rider ID' };
    const receiverUserId = fromObjectId(receiver._id);
    if (receiverUserId === senderUserId) return { success: false, error: 'Cannot pay yourself' };

    const senderWallet = await wallets.findOne({ userId: senderUserId });
    if (!senderWallet || senderWallet.balance < amount) return { success: false, error: 'Insufficient coins' };

    await wallets.updateOne({ userId: senderUserId }, { $inc: { balance: -amount } });
    await wallets.updateOne({ userId: receiverUserId }, { $inc: { balance: amount } });

    await transactions.insertOne({ userId: senderUserId, type: 'payment_sent', amount: -amount, peer: receiverRiderId, createdAt: new Date() });
    await transactions.insertOne({ userId: receiverUserId, type: 'payment_received', amount, peer: senderUserId, createdAt: new Date() });

    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function requestWithdrawal(userId: string, amount: number, upiId: string) {
  try {
    await connectToDatabase();
    const allowed = [50, 100, 150, 200, 250, 300];
    if (!allowed.includes(amount)) return { success: false, error: 'Invalid withdrawal amount' };

    const wallets = getCollection('wallets');
    const wallet = await wallets.findOne({ userId });
    if (!wallet || wallet.balance < amount) return { success: false, error: 'Insufficient coins' };

    const requests = getCollection('withdrawRequests');
    await requests.insertOne({ userId, amount, upiId, status: 'pending', createdAt: new Date() });

    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getMyWithdrawalRequests(userId: string) {
  try {
    await connectToDatabase();
    const requests = getCollection('withdrawRequests');
    const items = await requests.find({ userId }).sort({ createdAt: -1 }).toArray();
    return { success: true, requests: items.map(r => ({ ...r, id: fromObjectId(r._id) })) };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminGetWithdrawalRequests() {
  try {
    await connectToDatabase();
    const requests = getCollection('withdrawRequests');
    const users = getCollection('users');
    const items = await requests.find({ status: 'pending' }).sort({ createdAt: -1 }).toArray();
    const userIds = [...new Set(items.map(r => r.userId))];
    const userMap = Object.fromEntries((await users.find({ _id: { $in: userIds.map(id => toObjectId(id)) } }).toArray()).map(u => [fromObjectId(u._id), { name: u.name, riderId: u.riderId }]));
    return {
      success: true,
      requests: items.map(r => ({
        id: fromObjectId(r._id), userId: r.userId, amount: r.amount, upiId: r.upiId,
        userName: userMap[r.userId]?.name || 'Unknown',
        riderId: userMap[r.userId]?.riderId || '',
        status: r.status, createdAt: r.createdAt,
      })),
    };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminApproveWithdrawal(requestId: string) {
  try {
    await connectToDatabase();
    const requests = getCollection('withdrawRequests');
    const objId = toObjectId(requestId);
    const req = await requests.findOne({ _id: objId });
    if (!req || req.status !== 'pending') return { success: false, error: 'Request not found or already processed' };

    const fee = 5;
    const wallets = getCollection('wallets');
    await wallets.updateOne({ userId: req.userId }, { $inc: { balance: -req.amount } });

    const transactions = getCollection('transactions');
    await transactions.insertOne({ userId: req.userId, type: 'withdrawal', amount: -(req.amount), fee, netAmount: req.amount - fee, upiId: req.upiId, createdAt: new Date() });

    await requests.updateOne({ _id: objId }, { $set: { status: 'approved' } });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function adminRejectWithdrawal(requestId: string) {
  try {
    await connectToDatabase();
    const requests = getCollection('withdrawRequests');
    const objId = toObjectId(requestId);
    const req = await requests.findOne({ _id: objId });
    if (!req || req.status !== 'pending') return { success: false, error: 'Request not found or already processed' };

    await requests.updateOne({ _id: objId }, { $set: { status: 'rejected' } });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function getMyUpiId(userId: string) {
  try {
    await connectToDatabase();
    const users = getCollection('users');
    const user = await users.findOne({ _id: toObjectId(userId) });
    return { success: true, upiId: (user as any)?.upiId || '' };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function saveMyUpiId(userId: string, upiId: string) {
  try {
    await connectToDatabase();
    const users = getCollection('users');
    await users.updateOne({ _id: toObjectId(userId) }, { $set: { upiId } });
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
