import { Router } from 'express';
import { getAdminByEmail, touchUserLastSeen, upsertStudent } from '../db/database.js';
import {
  clearSessionCookie,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.js';
import { toPublicUser } from '../types.js';
import { sanitizeText, verifyPassword } from '../utils/security.js';

export const authRouter = Router();

authRouter.get('/me', (req, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: req.user });
});

authRouter.post('/admin/login', (req, res) => {
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Please enter both email and password.' });
    return;
  }

  const admin = getAdminByEmail(email);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    res.status(401).json({ error: 'Invalid administrator email or password.' });
    return;
  }

  touchUserLastSeen(admin.id);
  const rememberMe = req.body?.rememberMe !== false;
  const publicUser = toPublicUser(admin);
  const token = signSessionToken(publicUser, rememberMe);
  setSessionCookie(req, res, token, rememberMe);

  res.json({ user: publicUser });
});

authRouter.post('/student/register', (req, res) => {
  const fullName = sanitizeText(req.body?.fullName, 120);
  const rollNumber = sanitizeText(req.body?.rollNumber, 40);
  const department = sanitizeText(req.body?.department, 80);
  const classYear = sanitizeText(req.body?.classYear, 40);
  const emailRaw = sanitizeText(req.body?.email, 160);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!rollNumber) {
    res.status(400).json({ error: 'Please enter your college roll number.' });
    return;
  }
  if (!department) {
    res.status(400).json({ error: 'Please select your department.' });
    return;
  }
  if (!classYear) {
    res.status(400).json({ error: 'Please select your class / year.' });
    return;
  }
  if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
    res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
    return;
  }

  const student = upsertStudent({
    fullName,
    rollNumber,
    department,
    classYear,
    email: emailRaw || null,
  });

  const token = signSessionToken(student);
  setSessionCookie(req, res, token);

  res.status(201).json({ user: student });
});

authRouter.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});
