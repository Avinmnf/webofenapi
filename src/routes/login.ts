import express from 'express';
import fetch from 'node-fetch'; // or native fetch if available
const router = express.Router();

const KEYSTONE_GRAPHQL_URL = 'http://localhost:3000/api/graphql';

router.post('/', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  try {
    const graphqlResponse = await fetch(KEYSTONE_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `
    mutation AuthenticateUser($email: String!, $password: String!) {
      authenticateUserWithJWT(email: $email, password: $password) {
        token
        user {
          id
          email
          name
          role {
            name
          }
        }
      }
    }
  `,
        variables: { email, password },
      }),

    });

    const json = await graphqlResponse.json();
    console.log('Login response from Keystone:', JSON.stringify(json, null, 2));

    if (json.errors || !json.data?.authenticateUserWithJWT) {
      return res.status(401).json({ message: 'Invalid credentials', errors: json.errors });
    }

    return res.json(json.data.authenticateUserWithJWT);
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

export default router;
