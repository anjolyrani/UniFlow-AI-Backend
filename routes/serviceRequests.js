
const express = require("express");
const db = require("../db");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

// All routes require login
router.use(authenticateToken);

// CREATE SERVICE REQUEST
router.post("/", (req, res) => {
  const { service_type, subject, description } = req.body || {};

  if (
    typeof service_type !== "string" ||
    typeof subject !== "string" ||
    typeof description !== "string" ||
    !service_type.trim() ||
    !subject.trim() ||
    !description.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide all required fields.",
    });
  }

  if (
    service_type.trim().length > 100 ||
    subject.trim().length > 200
  ) {
    return res.status(400).json({
      success: false,
      message: "Service type or subject is too long.",
    });
  }

  const sql = `
    INSERT INTO service_requests
    (user_id, service_type, subject, description)
    VALUES (?, ?, ?, ?)
  `;

  db.query(
    sql,
    [
      req.user.id,
      service_type.trim(),
      subject.trim(),
      description.trim(),
    ],
    (err, result) => {
      if (err) {
        console.error("Create request error:", err.message);
        return res.status(500).json({
          success: false,
          message: "Could not create service request.",
        });
      }

      return res.status(201).json({
        success: true,
        message: "Service request submitted successfully!",
        request: {
          id: result.insertId,
          service_type: service_type.trim(),
          subject: subject.trim(),
          description: description.trim(),
          status: "Pending",
        },
      });
    }
  );
});

// GET ALL REQUESTS OF LOGGED-IN USER
router.get("/", (req, res) => {
  const sql = `
    SELECT id, service_type, subject, description,
           status, admin_note, created_at, updated_at
    FROM service_requests
    WHERE user_id = ?
    ORDER BY created_at DESC
  `;

  db.query(sql, [req.user.id], (err, results) => {
    if (err) {
      console.error("Fetch requests error:", err.message);
      return res.status(500).json({
        success: false,
        message: "Could not retrieve service requests.",
      });
    }

    return res.json({
      success: true,
      total: results.length,
      requests: results,
    });
  });
});

// GET SINGLE REQUEST
router.get("/:id", (req, res) => {
  const requestId = Number(req.params.id);

  if (!Number.isSafeInteger(requestId) || requestId < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid request ID.",
    });
  }

  const sql = `
    SELECT id, service_type, subject, description,
           status, admin_note, created_at, updated_at
    FROM service_requests
    WHERE id = ? AND user_id = ?
    LIMIT 1
  `;

  db.query(sql, [requestId, req.user.id], (err, results) => {
    if (err) {
      console.error("Fetch request error:", err.message);
      return res.status(500).json({
        success: false,
        message: "Could not retrieve request.",
      });
    }

    if (results.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }

    return res.json({
      success: true,
      request: results[0],
    });
  });
});

// UPDATE OWN PENDING REQUEST
router.put("/:id", (req, res) => {
  const requestId = Number(req.params.id);
  const { service_type, subject, description } = req.body || {};

  if (!Number.isSafeInteger(requestId) || requestId < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid request ID.",
    });
  }

  if (
    typeof service_type !== "string" ||
    typeof subject !== "string" ||
    typeof description !== "string" ||
    !service_type.trim() ||
    !subject.trim() ||
    !description.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide all required fields.",
    });
  }

  if (
    service_type.trim().length > 100 ||
    subject.trim().length > 200
  ) {
    return res.status(400).json({
      success: false,
      message: "Service type or subject is too long.",
    });
  }

  const sql = `
    UPDATE service_requests
    SET service_type = ?, subject = ?, description = ?
    WHERE id = ? AND user_id = ? AND status = 'Pending'
  `;

  db.query(
    sql,
    [
      service_type.trim(),
      subject.trim(),
      description.trim(),
      requestId,
      req.user.id,
    ],
    (err, result) => {
      if (err) {
        console.error("Update request error:", err.message);
        return res.status(500).json({
          success: false,
          message: "Could not update service request.",
        });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: "Request not found or can no longer be edited.",
        });
      }

      return res.json({
        success: true,
        message: "Service request updated successfully!",
      });
    }
  );
});

// DELETE OWN PENDING REQUEST
router.delete("/:id", (req, res) => {
  const requestId = Number(req.params.id);

  if (!Number.isSafeInteger(requestId) || requestId < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid request ID.",
    });
  }

  const sql = `
    DELETE FROM service_requests
    WHERE id = ? AND user_id = ? AND status = 'Pending'
  `;

  db.query(sql, [requestId, req.user.id], (err, result) => {
    if (err) {
      console.error("Delete request error:", err.message);
      return res.status(500).json({
        success: false,
        message: "Could not delete service request.",
      });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Request not found or can no longer be deleted.",
      });
    }

    return res.json({
      success: true,
      message: "Service request deleted successfully!",
    });
  });
});

module.exports = router;
