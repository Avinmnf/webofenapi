// routes/auth/login.ts
import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';
import bcrypt from 'bcryptjs'; // If your Keystone stores hashed passwords
const router = express.Router();

router.post('/', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ message: 'Email and password are required' });

  try {
    const result = await graphqlRequest(`
      query ($email: String!) {
        user(where: { email: $email }) {
          id
          name
          email
          password
          role
        }
      }
    `, { email });

    const user = result?.user;

    if (!user)
      return res.status(401).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch)
      return res.status(401).json({ message: 'Invalid credentials' });

    // Optional: Generate and send token/cookie here

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      message: 'Login successful'
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error during login' });
  }
});

export default router;
