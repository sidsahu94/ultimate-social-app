// backend/scripts/syncIndexes.js
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const connectDatabase = require('../config/db');

(async () => {
  try {
    const conn = await connectDatabase();
    if (typeof connectDatabase.ensureProductionIndexes === 'function') {
      await connectDatabase.ensureProductionIndexes(conn.connection || mongoose.connection);
    }
    console.log('✅ All production indexes synchronized successfully.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Index synchronization failed:', err.message);
    process.exit(1);
  }
})();
