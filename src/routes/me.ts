// routes/auth/me.ts
import express from 'express';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { graphqlRequest } from '../../lib/graphqlClient';

dotenv.config();
const router = express.Router();
const secret = process.env.JWT_SECRET;

router.get('/', async (req, res) => {
  const token = req.cookies.token;
  console.log(token);
  if (!token) return res.status(401).json({ message: 'Not logged in' });

  try {
    console.log('Token from cookie:', token);
    const decoded = jwt.verify(token, secret!) as { userId: string };
    const query = `
      query GetUser($id: ID!) {
        user(where: { id: $id }) {
          id
          name
          email
          role
          {
          id
          name
          }
        }
      }
    `;

    const data = await graphqlRequest(query, { id: decoded.userId });
    if (!data.user) return res.status(404).json({ message: 'User not found' });

    return res.json({ user: data.user });
  } catch (err) {
    return res.status(401).json({ message: 'Invalid token' });
  }
});

export default router;
