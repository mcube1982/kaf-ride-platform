import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  dbClient: (process.env.DB_CLIENT || (process.env.DATABASE_URL?.startsWith('postgres') ? 'postgres' : 'sqlite')) as
    | 'sqlite'
    | 'postgres',
  sqlitePath: process.env.SQLITE_PATH || path.resolve(__dirname, '../data/kaf.sqlite'),
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'kaf_accra_dev_super_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: process.env.CORS_ORIGINS || '*',
  paymentProvider: (process.env.PAYMENT_PROVIDER || 'sandbox') as 'sandbox' | 'paystack',
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY || '',
  smsProvider: (process.env.SMS_PROVIDER || 'console') as 'console' | 'hubtel',
  hubtelClientId: process.env.HUBTEL_CLIENT_ID || '',
  hubtelClientSecret: process.env.HUBTEL_CLIENT_SECRET || '',
  hubtelSenderId: process.env.HUBTEL_SENDER_ID || 'KAF',
  fcmServerKey: process.env.FCM_SERVER_KEY || '',
};
