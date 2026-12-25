import crypto from "crypto";
import clientPromise from "./_lib/mongodb.js";

function verifyScryptPassword(password, storedHash) {
  if (typeof storedHash !== "string" || !storedHash.startsWith("scrypt$")) {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  const expected = Buffer.from(hexHash, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { email, password } = body;

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || password.length > 256) {
      return res.status(400).json({ error: "Invalid email or password format" });
    }

    const dbName = process.env.MONGODB_DB;
    if (!dbName) {
      return res.status(503).json({ error: "Authentication service is not configured" });
    }

    const client = await clientPromise;
    const db = client.db(dbName);

    const user = await db.collection("users").findOne(
      { email: normalizedEmail },
      { projection: { _id: 1, email: 1, passwordHash: 1 } }
    );

    const valid = user && user.passwordHash ? verifyScryptPassword(password, user.passwordHash) : false;
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    return res.status(200).json({
      message: "Login successful",
      user: {
        id: String(user._id),
        email: user.email
      }
    });
  } catch (error) {
    console.error("[api/login] Error:", error?.message || error);
    return res.status(500).json({ error: "Unexpected authentication error" });
  }
}
