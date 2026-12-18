const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const validationResult = require('express-validator').validationResult;
const LoginActivity = require('@models/LoginActivity');
const parser = require('ua-parser-js');
const geoip = require('geoip-lite');

exports.register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      errors: errors.array().map((err) => err.msg),
    });
  }

  const { firstName, lastName, email, phone, password } = req.body;

  try {
    // Step 1: Check if any admin already exists
    const existingAdmin = await User.findOne({ user_type: 1 });
    if (existingAdmin) {
      return res.status(403).json({
        message: 'Admin account already exists. Only one admin is allowed.',
      });
    }

    // Step 2: Check for duplicate email
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        message: 'Email already exists',
      });
    }

    // Step 3: Create Admin
    const user = await User.create({
      firstName,
      lastName,
      email,
      phone,
      password,
      user_type: 1, // Mark as admin
    });

    res.status(201).json({
      message: 'Admin account created successfully',
      token: generateToken(user._id),
      user: user,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      errors: errors.array().map(err => err.msg),
    });
  }
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const ipAddress =
      req.headers['x-forwarded-for']?.split(',')[0] ||
      req.connection.remoteAddress ||
      req.socket.remoteAddress ||
      'Unknown';

    const ua = parser(req.headers['user-agent']);
    const browser = ua.browser.name || 'Unknown';
    const device = ua.device.model
      ? `${ua.device.vendor || 'Unknown'} ${ua.device.model}`
      : 'Desktop';

    const geo = geoip.lookup(ipAddress);
    const location = geo
      ? `${geo.city || 'Unknown'}, ${geo.country || 'Unknown'}`
      : 'Unknown';

    await LoginActivity.create({
      user: user._id,
      ipAddress,
      browser,
      device,
      location
    });

    res.json({
      message: 'Login successful',
      token: generateToken(user._id),
      user
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.logout = (req, res) => {
  res.json({ message: 'Logout successful (handled client-side)' });
};
