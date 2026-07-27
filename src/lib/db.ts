import { MongoClient, Db, Collection, ObjectId, Document } from 'mongodb';
import bcrypt from 'bcryptjs';

const MONGODB_URI = process.env.DATABASE_URL || 'mongodb://localhost:27017/lappusawari';
const DB_NAME = 'lappusawari';

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;

export function getCollection<T extends Document = any>(name: string): Collection<T> {
  if (!cachedDb) throw new Error('Database not initialized');
  return cachedDb.collection<T>(name);
}

export function toObjectId(id: string): ObjectId {
  return new ObjectId(id);
}

export function fromObjectId(id: ObjectId): string {
  return id.toHexString();
}

export async function ensureCollections() {
  const db = await connectToDatabase();
  const collections = await db.listCollections().toArray();
  const names = collections.map(c => c.name);

  const required = ['users', 'rides', 'wallets', 'transactions', 'rechargeRequests', 'withdrawRequests', 'config'];
  for (const name of required) {
    if (!names.includes(name)) await db.createCollection(name);
  }

  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('rides').createIndex({ location: '2dsphere' });
  await db.collection('rides').createIndex({ driverId: 1 });
  await db.collection('wallets').createIndex({ userId: 1 }, { unique: true });
  await db.collection('otps').createIndex({ email: 1, otp: 1 });
  await db.collection('otps').createIndex({ createdAt: 1 }, { expireAfterSeconds: 300 });
  await db.collection('rechargeRequests').createIndex({ status: 1 });
  await db.collection('rechargeRequests').createIndex({ userId: 1 });
  await db.collection('users').createIndex({ riderId: 1 }, { unique: true, sparse: true });
  await db.collection('withdrawRequests').createIndex({ status: 1 });
  await db.collection('withdrawRequests').createIndex({ userId: 1 });

  // Seed admin user
  const adminEmail = 'krdevansh@admin.lappu';
  const existing = await db.collection('users').findOne({ email: adminEmail });
  if (!existing) {
    const hashed = await bcrypt.hash('Devansh@143', 10);
    const result = await db.collection('users').insertOne({
      name: 'krdevansh',
      email: adminEmail,
      password: hashed,
      image: null,
      role: 'admin',
      riderId: 'ADMIN-001',
      createdAt: new Date(),
    });
    await db.collection('wallets').insertOne({ userId: fromObjectId(result.insertedId), balance: 0, createdAt: new Date() });
  }
}

export async function connectToDatabase(): Promise<Db> {
  if (cachedDb) return cachedDb;
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  cachedClient = client;
  cachedDb = client.db(DB_NAME);
  await ensureCollections();
  return cachedDb;
}
