// routes/auth/signup.ts
import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

router.post('/', async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'All fields are required' });
  }

  try {
    // Check for existing user
    const checkUser = await graphqlRequest(`
      query ($email: String!) {
        user(where: { email: $email }) { id }
      }
    `, { email });

    if (checkUser?.user) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create new user with default role: 'client'
    const response = await graphqlRequest(`
      mutation ($data: UserCreateInput!) {
        createUser(data: $data) {
          id
          name
          email
        }
      }
    `, {
      data: {
        name,
        email,
        password,
        role: { connect: { name: 'client' } }
      }

    });

    res.status(201).json({ user: response.createUser, message: 'User created successfully' });

  } catch (error: any) {
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Server error during signup' });
  }
});

export default router;
