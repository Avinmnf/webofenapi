import express from 'express';
import cookieParser from 'cookie-parser';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();
router.use(cookieParser());
router.use(express.json());

const isProduction = process.env.NODE_ENV === 'production';
const COOKIE_DOMAIN = isProduction ? '.webofen.com' : undefined;
const JWT_SECRET = process.env.AUTH_SECRET;
if (!JWT_SECRET) throw new Error("AUTH_SECRET env variable not set");

// ---------- COOKIE OPTIONS BASE ----------
const cookieOptionsBase: any = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
  secure: isProduction,
};
if (COOKIE_DOMAIN) cookieOptionsBase.domain = COOKIE_DOMAIN;

// ---------- LOGIN / LOGOUT ----------
router.post('/', async (req, res) => {
  const { email, password, action } = req.body;

  if (action === 'login') {
    try {
      const mutation = `
        mutation($email: String!, $password: String!) {
          authenticateUserWithJWT(email: $email, password: $password) {
            token
            user { id name email role { name } }
          }
        }
      `;
      const data = await graphqlRequest(mutation, { email, password });
      if (!data?.authenticateUserWithJWT) return res.status(401).json({ error: 'Invalid credentials' });

      const { token, user } = data.authenticateUserWithJWT;
      if (user.role?.name.toLowerCase() !== 'client') return res.status(403).json({ error: 'ورود ناموفق بود' });

      res.cookie('token', token, { ...cookieOptionsBase, maxAge: 7 * 24 * 60 * 60 * 1000 });
      return res.json({ user });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Login failed' });
    }
  }

  if (action === 'logout') {
    res.cookie('token', '', { ...cookieOptionsBase, expires: new Date(0) });
    return res.json({ message: 'Logged out successfully' });
  }

  return res.status(400).json({ error: 'Invalid action' });
});

export default router;
