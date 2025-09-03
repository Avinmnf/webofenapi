import express from 'express';
import jwt from 'jsonwebtoken';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();
const JWT_SECRET = process.env.AUTH_SECRET;
if (!JWT_SECRET) throw new Error('AUTH_SECRET env variable not set');

router.get('/', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ message: 'Not logged in' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
    const userId = decoded.userId;

    const query = `
      query GetUser($id: ID!) {
        user(where: { id: $id }) {
          id
          name
          email
          role {
            id
            name
          }
        }
      }
    `;

    const data = await graphqlRequest(query, { id: userId });
    if (!data.user) return res.status(404).json({ message: 'User not found' });

    res.json({ user: data.user });
  } catch (err) {
    console.error('Error in /me:', err);
    res.status(401).json({ message: 'Invalid token' });
  }
});

export default router;
