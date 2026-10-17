import { testConnection } from '../db/index.js';
import * as dotenv from 'dotenv';

dotenv.config();

async function main() {
  console.log('Testing database connection...');

  const connected = await testConnection();

  if (connected) {
    console.log('✅ Database connection successful!');
    process.exit(0);
  } else {
    console.log('❌ Database connection failed!');
    console.log('\nPlease check:');
    console.log('1. Is PostgreSQL running?');
    console.log('2. Is DATABASE_URL set correctly in .env file?');
    console.log('3. Does the database exist?');
    process.exit(1);
  }
}

main().catch(console.error);