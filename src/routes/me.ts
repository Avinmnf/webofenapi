import express from "express";
import jwt from "jsonwebtoken";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();
const secret = process.env.AUTH_SECRET; // must match auth.ts
if (!secret) throw new Error("AUTH_SECRET env variable not set");

router.get("/", async (req, res) => {
  const token = req.cookies.token;
<<<<<<< HEAD
  console.log(token);
  if (!token) return res.status(401).json({ message: 'Not logged in' });
=======
  if (!token) return res.status(401).json({ message: "Not logged in" });
>>>>>>> 7de9c6b02705af5040ed661d44c2ca0cb5ab8fa1

  try {
    // verify using the SAME secret from auth.ts
    const decoded = jwt.verify(token, secret) as { userId: string };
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

    if (!data.user) return res.status(404).json({ message: "User not found" });

    return res.json({ user: data.user });
  } catch (err) {
    console.error("Error in /me:", err);
    return res.status(401).json({ message: "Invalid token" });
  }
});

export default router;