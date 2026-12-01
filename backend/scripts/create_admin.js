// backend/scripts/create_admin.js
const mongoose = require('mongoose');
require('dotenv').config();
const User = require('../models/User');

const createAdmin = async () => {
  if (!process.env.MONGO_URI) {
    console.error('❌ MONGO_URI is required');
    process.exit(1);
  }
  const email = process.env.ADMIN_EMAIL || 'teamuniversal49@gmail.com';
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 10) {
    console.error('❌ ADMIN_PASSWORD environment variable (min 10 chars) is required.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);

  // User model pre('save') hook hashes password automatically — do not pre-hash here
  let admin = await User.findOne({ email });
  if (admin) {
    console.log('Admin already exists. Updating role and password...');
    admin.role = 'admin';
    admin.isFounder = true;
    admin.isVerified = true;
    admin.password = password;
    await admin.save();
  } else {
    console.log('Creating new SocialVerse admin...');
    admin = await User.create({
      name: 'Sidhanta Sahu (Founder)',
      username: 'sidsahu',
      email,
      password,
      role: 'admin',
      isFounder: true,
      isVerified: true
    });
  }

  console.log(`Admin ready for ${email}.`);
  process.exit(0);
};

createAdmin();