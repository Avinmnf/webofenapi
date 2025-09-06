// src/routes/auth.ts
import express from 'express';
import cookieParser from 'cookie-parser';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();
router.use(cookieParser());
router.use(express.json());

const JWT_SECRET = process.env.AUTH_SECRET;

router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  const mutation = `
    mutation($email: String!, $password: String!) {
      authenticateUserWithJWT(email: $email, password: $password) {
        token
        user {
          id
          name
          email
          role {
            id
            name
          }
        }
      }
    }
  `;

  try {
    const data = await graphqlRequest(mutation, { email, password });

    if (!data?.authenticateUserWithJWT) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const { token, user } = data.authenticateUserWithJWT;

    if (user.role?.name.toLowerCase() !== 'client') {
      return res.status(403).json({ error: 'ورود ناموفق بود' });
    }
const isProduction = process.env.NODE_ENV === 'production';

res.cookie('token', token, {
  httpOnly: true,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  sameSite: 'lax',
  secure: isProduction, // only secure in production
  domain: isProduction ? '.webofen.com' : undefined, // if needed for subdomains
});

    res.json({ user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Log out handler — clears the token cookie
router.post('/logout', (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production';

  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    domain: isProduction ? '.webofen.com' : undefined,
    path: '/', // always include path
  });

  res.json({ message: 'Logged out successfully' });
});


export default router;
