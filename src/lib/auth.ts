import NextAuth, { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import bcrypt from 'bcryptjs';
import { connectToDatabase, getCollection, toObjectId, fromObjectId } from '@/lib/db';

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    }),
    CredentialsProvider({
      name: 'Email',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Email and password required');
        }
        await connectToDatabase();
        const users = getCollection('users');
        const user = await users.findOne({ email: credentials.email });
        if (!user) throw new Error('No user found');
        const valid = await bcrypt.compare(credentials.password, user.password);
        if (!valid) throw new Error('Invalid password');
        return { id: fromObjectId(user._id), email: user.email, name: user.name, role: user.role || 'user' };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === 'google') {
        await connectToDatabase();
        const users = getCollection('users');
        const existing = await users.findOne({ email: user.email });
        if (!existing) {
          const riderId = `LSR-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
          const result = await users.insertOne({
            email: user.email,
            name: user.name,
            password: '',
            image: user.image,
            riderId,
            createdAt: new Date(),
          });
          const wallets = getCollection('wallets');
          await wallets.insertOne({ userId: fromObjectId(result.insertedId), balance: 0, createdAt: new Date() });
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) { token.id = user.id; token.role = user.role; }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) { session.user.id = token.id; session.user.role = token.role; }
      return session;
    },
  },
  pages: { signIn: '/signin' },
  session: { strategy: 'jwt' },
  secret: process.env.NEXTAUTH_SECRET || 'lappu-sawari-secret',
};

export default authOptions;
