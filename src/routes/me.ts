import express from 'express';
import jwt from 'jsonwebtoken';
import fetch from 'node-fetch';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_here';
const KEYSTONE_GRAPHQL_URL = 'http://localhost:3000/api/graphql';

router.get('/', async (req, res) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };

    // Fetch user info from Keystone by userId
    const graphqlResponse = await fetch(KEYSTONE_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `
          query GetUser($id: ID!) {
            User(where: { id: $id }) {
              id
              email
              name
              role {
                name
              }
            }
          }
        `,
        variables: { id: decoded.userId },
      }),
    });

    const json = await graphqlResponse.json();

    if (!json.data.User) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({
      id: json.data.User.id,
      email: json.data.User.email,
      name: json.data.User.name,
      role: json.data.User.role?.name ?? null,
    });
  } catch (error) {
    console.error('Error verifying token:', error);
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
});

export default router;
