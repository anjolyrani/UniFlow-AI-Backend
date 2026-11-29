
const jwt = require("jsonwebtoken");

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
module.exports = authenticateToken;
