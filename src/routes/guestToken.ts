import express from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto"; // don't forget to import this!

const router = express.Router();

const JWT_SECRET = process.env.AUTH_SECRET;
if (!JWT_SECRET) {
  throw new Error("AUTH_SECRET is not defined in environment variables");
}

router.get("/", (req, res) => {
  try {
    const guestId = crypto.randomUUID();

    const token = jwt.sign(
      { guestId, type: "guest" },
      JWT_SECRET, // now guaranteed to be string
      { expiresIn: "2d" }
    );

    res.json({ token });
  } catch (err) {
    console.error("Error generating guest token:", err);
    res.status(500).json({ error: "Failed to generate token" });
  }
});

export default router;
