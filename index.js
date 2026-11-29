const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const db = require("./db");
const serviceRequestsRouter = require("./routes/serviceRequests");

const app = express();
const PORT = process.env.PORT || 5000;

// Check JWT Secret
if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from server/.env");
}

// ===============================
// MIDDLEWARE
// ===============================

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

// Cookie configuration
const cookieOptions = {
  httpOnly: true,
  secure: false,
  sameSite: "lax",
  maxAge: 60 * 60 * 1000,
  path: "/",
};

// ===============================
// HOME API
// ===============================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to UniFlow AI Backend!",
  });
});

// ===============================
// HEALTH CHECK
// ===============================

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "Backend is running",
    project: "UniFlow AI",
  });
});

// ===============================
// DATABASE TEST
// ===============================

app.get("/api/db-test", (req, res) => {
  db.query("SELECT 1 AS result", (err, results) => {
    if (err) {
      console.error("Database test error:", err.message);

      return res.status(500).json({
        success: false,
        message: "Database connection failed.",
      });
    }

    res.json({
      success: true,
      message: "MySQL database connected successfully!",
      result: results[0].result,
    });
  });
});

// ===============================
// REGISTER API
// ===============================

app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof confirmPassword !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all fields.",
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name must not exceed 100 characters.",
      });
    }

    if (
      cleanEmail.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    if (
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and at most 72 bytes.",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match.",
      });
    }

    db.query(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [cleanEmail],
      async (err, results) => {
        if (err) {
          console.error("Registration lookup error:", err.message);

          return res.status(500).json({
            success: false,
            message: "Could not process registration.",
          });
        }

        if (results.length > 0) {
          return res.status(409).json({
            success: false,
            message: "This email is already registered.",
          });
        }

        try {
          const hashedPassword = await bcrypt.hash(password, 12);

          const sql = `
            INSERT INTO users (name, email, password)
            VALUES (?, ?, ?)
          `;

          db.query(
            sql,
            [cleanName, cleanEmail, hashedPassword],
            (insertErr, result) => {
              if (insertErr) {
                if (insertErr.code === "ER_DUP_ENTRY") {
                  return res.status(409).json({
                    success: false,
                    message: "This email is already registered.",
                  });
                }

                console.error("Registration database error:", insertErr.message);

                return res.status(500).json({
                  success: false,
                  message: "Registration failed. Please try again.",
                });
              }

              return res.status(201).json({
                success: true,
                message: "Account created successfully!",
                user: {
                  id: result.insertId,
                  name: cleanName,
                  email: cleanEmail,
                },
              });
            }
          );
        } catch (hashError) {
          console.error("Password hashing error:", hashError.message);

          return res.status(500).json({
            success: false,
            message: "Could not process registration.",
          });
        }
      }
    );
  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Something went wrong. Please try again.",
    });
  }
});

// ===============================
// LOGIN API
// ===============================

app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required.",
    });
  }

  const cleanEmail = email.trim().toLowerCase();

  db.query(
    "SELECT id, name, email, password FROM users WHERE email = ? LIMIT 1",
    [cleanEmail],
    async (err, results) => {
      if (err) {
        console.error("Login database error:", err.message);

        return res.status(500).json({
          success: false,
          message: "Login failed. Please try again.",
        });
      }

      if (results.length === 0) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password.",
        });
      }

      try {
        const user = results[0];

        const passwordMatches = await bcrypt.compare(
          password,
          user.password
        );

        if (!passwordMatches) {
          return res.status(401).json({
            success: false,
            message: "Invalid email or password.",
          });
        }

        const token = jwt.sign(
          {
            id: user.id,
            email: user.email,
          },
          process.env.JWT_SECRET,
          { expiresIn: "1h" }
        );

        res.cookie("uniflow_token", token, cookieOptions);

        return res.json({
          success: true,
          message: "Login successful!",
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
          },
        });
      } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
          success: false,
          message: "Login failed. Please try again.",
        });
      }
    }
  );
});

// ===============================
// AUTHENTICATION MIDDLEWARE
// ===============================

function authenticateToken(req, res, next) {
  const token = req.cookies?.uniflow_token;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Please log in first.",
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).json({
        success: false,
        message: "Session expired. Please log in again.",
      });
    }

    req.user = decoded;
    next();
  });
}

// ===============================
// CURRENT USER API
// ===============================

app.get("/api/auth/me", authenticateToken, (req, res) => {
  db.query(
    "SELECT id, name, email FROM users WHERE id = ? LIMIT 1",
    [req.user.id],
    (err, results) => {
      if (err) {
        console.error("Current user error:", err.message);

        return res.status(500).json({
          success: false,
          message: "Could not retrieve user information.",
        });
      }

      if (results.length === 0) {
        return res.status(401).json({
          success: false,
          message: "User account not found.",
        });
      }

      return res.json({
        success: true,
        user: results[0],
      });
    }
  );
});

// ===============================
// LOGOUT API
// ===============================

app.post("/api/logout", (req, res) => {
  res.clearCookie("uniflow_token", {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/",
  });

  return res.json({
    success: true,
    message: "Logged out successfully.",
  });
});

// ===============================
// SERVICE REQUEST API
// ===============================

app.use("/api/requests", serviceRequestsRouter);

// ===============================
// START SERVER
// ===============================

app.listen(PORT, () => {
  console.log(`UniFlow AI Backend running at http://localhost:${PORT}`);
});