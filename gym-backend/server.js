const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const { hashPassword, verifyPassword, signToken, requireAdmin, requireMember } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'Pranav_2727',
    database: 'gym',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

const MEMBER_DASH_SQL = `
        SELECT
            m.*,
            CONCAT(COALESCE(t.fname, ''), CASE WHEN t.lname IS NULL THEN '' ELSE ' ' END, COALESCE(t.lname, '')) AS trainer_name,
            mp.plan_name AS enrolled_plan_name,
            CASE
                WHEN mp.plan_id IS NOT NULL
                     AND COALESCE(m.expiry_date, DATE_ADD(m.join_date, INTERVAL mp.duration MONTH)) >= CURDATE()
                THEN mp.plan_name
                ELSE 'No Active Plan'
            END AS active_plan_name,
            CASE
                WHEN mp.plan_id IS NOT NULL
                THEN COALESCE(m.expiry_date, DATE_ADD(m.join_date, INTERVAL mp.duration MONTH))
                ELSE NULL
            END AS membership_expiry_date,
            CASE
                WHEN mp.plan_id IS NOT NULL
                     AND COALESCE(m.expiry_date, DATE_ADD(m.join_date, INTERVAL mp.duration MONTH)) >= CURDATE()
                THEN 1
                ELSE 0
            END AS has_active_plan
        FROM Members m
        LEFT JOIN MemberTrainer mt ON m.member_id = mt.member_id
        LEFT JOIN Trainers t ON mt.trainer_id = t.trainer_id
        LEFT JOIN (
            SELECT member_id, MAX(plan_id) AS plan_id
            FROM Enrollments
            GROUP BY member_id
        ) e ON m.member_id = e.member_id
        LEFT JOIN MembershipPlans mp ON e.plan_id = mp.plan_id
        WHERE m.member_id = ?
        LIMIT 1`;

// Test Connection
db.getConnection((err, connection) => {
    if (err) console.error('❌ DB Error:', err.message);
    else { 
        console.log('✅ Connected to MySQL!'); 
        connection.release(); 
    }
});

app.post('/api/auth/login', (req, res) => {
    const email = String(req.body.email || '')
        .trim()
        .toLowerCase();
    const password = req.body.password;
    if (!email || password == null || password === '') {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    db.query(
        'SELECT id, email, password_hash, role, member_id FROM AppUsers WHERE email = ?',
        [email],
        (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!rows || rows.length === 0) {
                return res.status(401).json({ error: 'Invalid email or password' });
            }
            const row = rows[0];
            if (!verifyPassword(password, row.password_hash)) {
                return res.status(401).json({ error: 'Invalid email or password' });
            }
            const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
            const token = signToken({
                sub: row.id,
                role: row.role,
                member_id: row.member_id,
                email: row.email,
                exp,
            });
            res.json({
                token,
                role: row.role,
                member_id: row.member_id,
                email: row.email,
            });
        }
    );
});

app.get('/api/me/dashboard', requireMember, (req, res) => {
    const memberId = parseInt(req.auth.member_id, 10);
    if (Number.isNaN(memberId)) {
        return res.status(400).json({ error: 'Invalid session' });
    }
    db.query(MEMBER_DASH_SQL, [memberId], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Member profile not found' });
        }
        db.query(
            `SELECT dp.diet_id, dp.plan_name, dp.calories, dp.goal, dp.description
             FROM MemberDiet md
             JOIN DietPlans dp ON md.diet_id = dp.diet_id
             WHERE md.member_id = ?
             ORDER BY dp.plan_name`,
            [memberId],
            (e2, diets) => {
                if (e2) return res.status(500).json({ error: e2.message });
                res.json({ profile: rows[0], diets: diets || [] });
            }
        );
    });
});

// ---------- Members ----------
// Combined Member Fetch: includes basic info
app.get('/api/members', requireAdmin, (req, res) => {
    db.query('SELECT * FROM Members ORDER BY member_id DESC', (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// Detailed Member Fetch: includes Plan and Trainer name for your Level 3 requirements
app.get('/api/members-detailed', requireAdmin, (req, res) => {
    const sql = `
        SELECT
            m.*,
            CONCAT(COALESCE(t.fname, ''), CASE WHEN t.lname IS NULL THEN '' ELSE ' ' END, COALESCE(t.lname, '')) AS trainer_name,
            mp.plan_name AS enrolled_plan_name,
            CASE
                WHEN mp.plan_id IS NOT NULL
                     AND COALESCE(m.expiry_date, DATE_ADD(m.join_date, INTERVAL mp.duration MONTH)) >= CURDATE()
                THEN mp.plan_name
                ELSE 'No Active Plan'
            END AS active_plan_name,
            CASE
                WHEN mp.plan_id IS NOT NULL
                THEN COALESCE(m.expiry_date, DATE_ADD(m.join_date, INTERVAL mp.duration MONTH))
                ELSE NULL
            END AS membership_expiry_date,
            CASE
                WHEN mp.plan_id IS NOT NULL
                     AND COALESCE(m.expiry_date, DATE_ADD(m.join_date, INTERVAL mp.duration MONTH)) >= CURDATE()
                THEN 1
                ELSE 0
            END AS has_active_plan
        FROM Members m
        LEFT JOIN MemberTrainer mt ON m.member_id = mt.member_id
        LEFT JOIN Trainers t ON mt.trainer_id = t.trainer_id
        LEFT JOIN (
            SELECT member_id, MAX(plan_id) AS plan_id
            FROM Enrollments
            GROUP BY member_id
        ) e ON m.member_id = e.member_id
        LEFT JOIN MembershipPlans mp ON e.plan_id = mp.plan_id
        ORDER BY m.member_id DESC`;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/members', requireAdmin, (req, res) => {
    const { fname, lname, age, gender, phone, join_date } = req.body;
    const sql = 'INSERT INTO Members (fname, lname, age, gender, phone, join_date) VALUES (?, ?, ?, ?, ?, ?)';
    db.query(sql, [fname, lname, age, gender, phone, join_date], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: 'Success!', member_id: result.insertId });
    });
});

// NEW: Delete Member (Cleanly removes from system)
app.post('/api/members/:id/login-credentials', requireAdmin, (req, res) => {
    const memberId = parseInt(req.params.id, 10);
    if (Number.isNaN(memberId)) {
        return res.status(400).json({ error: 'Invalid member id' });
    }
    const email = String(req.body.email || '')
        .trim()
        .toLowerCase();
    const password = req.body.password;
    if (!email || password == null || String(password).length < 6) {
        return res.status(400).json({ error: 'Valid email and password (at least 6 characters) required' });
    }
    db.query('SELECT member_id FROM Members WHERE member_id = ?', [memberId], (err, mrows) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!mrows || mrows.length === 0) {
            return res.status(404).json({ error: 'Member not found' });
        }
        const ph = hashPassword(password);
        db.query('SELECT id FROM AppUsers WHERE member_id = ?', [memberId], (e2, existing) => {
            if (e2) return res.status(500).json({ error: e2.message });
            const assignDietIfRequested = (loginErr) => {
                if (loginErr) {
                    if (loginErr.code === 'ER_DUP_ENTRY') {
                        return res.status(400).json({ error: 'That email is already used by another account' });
                    }
                    return res.status(500).json({ error: loginErr.message });
                }
                const dietRaw = req.body.diet_id;
                if (dietRaw === undefined || dietRaw === null || String(dietRaw).trim() === '') {
                    return res.status(201).json({
                        message: 'Login saved. This member can sign in with the email and password you set.',
                    });
                }
                const dietId = parseInt(dietRaw, 10);
                if (Number.isNaN(dietId)) {
                    return res.status(400).json({ error: 'diet_id must be a valid number' });
                }
                db.query('SELECT diet_id FROM DietPlans WHERE diet_id = ?', [dietId], (dErr, dRows) => {
                    if (dErr) return res.status(500).json({ error: dErr.message });
                    if (!dRows || dRows.length === 0) {
                        return res.status(400).json({ error: 'Unknown diet plan — pick one from the list' });
                    }
                    db.query('DELETE FROM MemberDiet WHERE member_id = ?', [memberId], (delErr) => {
                        if (delErr) return res.status(500).json({ error: delErr.message });
                        db.query(
                            'INSERT INTO MemberDiet (member_id, diet_id) VALUES (?, ?)',
                            [memberId, dietId],
                            (insErr) => {
                                if (insErr) return res.status(500).json({ error: insErr.message });
                                res.status(201).json({
                                    message:
                                        'Login saved and diet plan assigned. Member will see it after signing in.',
                                });
                            }
                        );
                    });
                });
            };

            if (existing && existing.length > 0) {
                db.query(
                    'UPDATE AppUsers SET email = ?, password_hash = ?, role = ?, member_id = ? WHERE member_id = ?',
                    [email, ph, 'member', memberId, memberId],
                    assignDietIfRequested
                );
            } else {
                db.query(
                    'INSERT INTO AppUsers (email, password_hash, role, member_id) VALUES (?, ?, ?, ?)',
                    [email, ph, 'member', memberId],
                    assignDietIfRequested
                );
            }
        });
    });
});

app.delete('/api/members/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const memberId = parseInt(id, 10);

    if (Number.isNaN(memberId)) {
        return res.status(400).json({ error: 'Invalid member id' });
    }

    db.getConnection((connErr, connection) => {
        if (connErr) return res.status(500).json({ error: connErr.message });

        connection.beginTransaction((txErr) => {
            if (txErr) {
                connection.release();
                return res.status(500).json({ error: txErr.message });
            }

            const rollbackWithError = (message) => {
                connection.rollback(() => {
                    connection.release();
                    res.status(500).json({ error: message });
                });
            };

            connection.query('DELETE FROM Payments WHERE member_id = ?', [memberId], (err1) => {
                if (err1) return rollbackWithError(err1.message);

                connection.query('DELETE FROM Enrollments WHERE member_id = ?', [memberId], (err2) => {
                    if (err2) return rollbackWithError(err2.message);

                    connection.query('DELETE FROM MemberTrainer WHERE member_id = ?', [memberId], (err3) => {
                        if (err3) return rollbackWithError(err3.message);

                        connection.query('DELETE FROM MemberDiet WHERE member_id = ?', [memberId], (err4) => {
                            if (err4) return rollbackWithError(err4.message);

                            connection.query('DELETE FROM AppUsers WHERE member_id = ?', [memberId], (errApp) => {
                                if (errApp) return rollbackWithError(errApp.message);

                            connection.query('DELETE FROM Members WHERE member_id = ?', [memberId], (err5, result) => {
                                if (err5) return rollbackWithError(err5.message);
                                if (result.affectedRows === 0) {
                                    connection.rollback(() => {
                                        connection.release();
                                        res.status(404).json({ error: 'Member not found' });
                                    });
                                    return;
                                }

                                connection.commit((commitErr) => {
                                    if (commitErr) return rollbackWithError(commitErr.message);
                                    connection.release();
                                    res.json({ message: 'Member deleted successfully' });
                                });
                            });
                        });
                    });
                });
            });
        });
    });
    });
});

// ---------- Trainers ----------
app.get('/api/trainers', requireAdmin, (req, res) => {
    db.query('SELECT * FROM Trainers ORDER BY trainer_id', (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ---------- MembershipPlans ----------
app.get('/api/plans', requireAdmin, (req, res) => {
    db.query('SELECT * FROM MembershipPlans ORDER BY plan_id', (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// ---------- DietPlans (Merged duplicates) ----------
app.get('/api/diets', requireAdmin, (req, res) => {
    db.query('SELECT * FROM DietPlans ORDER BY diet_id', (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/diets', requireAdmin, (req, res) => {
    const { plan_name, calories, goal, description } = req.body;
    db.query(
        'INSERT INTO DietPlans (plan_name, calories, goal, description) VALUES (?, ?, ?, ?)',
        [plan_name, calories, goal, description ?? null],
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ message: 'OK', diet_id: result.insertId });
        }
    );
});

// ---------- Payments (Merged with JOIN for Member Names) ----------
app.get('/api/payments', requireAdmin, (req, res) => {
    const sql = `
        SELECT p.*, m.fname AS member_fname, m.lname AS member_lname
        FROM Payments p 
        JOIN Members m ON p.member_id = m.member_id 
        ORDER BY p.date DESC`;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.post('/api/payments', requireAdmin, (req, res) => {
    const { member_id, amount, date, mode } = req.body;
    db.query(
        'INSERT INTO Payments (member_id, amount, date, mode) VALUES (?, ?, ?, ?)',
        [member_id, amount, date, mode],
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            res.status(201).json({ message: 'OK', pay_id: result.insertId });
        }
    );
});

// ---------- Relationship Routes (Trainers/Enrolls/Diets) ----------

// Assign or update trainer (one active trainer per member)
app.post('/api/member-trainers/assign', requireAdmin, (req, res) => {
    const memberId = parseInt(req.body.member_id, 10);
    const trainerId = parseInt(req.body.trainer_id, 10);

    if (Number.isNaN(memberId) || Number.isNaN(trainerId)) {
        return res.status(400).json({ error: 'member_id and trainer_id must be numbers' });
    }

    db.getConnection((connErr, connection) => {
        if (connErr) return res.status(500).json({ error: connErr.message });

        connection.beginTransaction((txErr) => {
            if (txErr) {
                connection.release();
                return res.status(500).json({ error: txErr.message });
            }

            const rollbackWithError = (message) => {
                connection.rollback(() => {
                    connection.release();
                    res.status(500).json({ error: message });
                });
            };

            connection.query('DELETE FROM MemberTrainer WHERE member_id = ?', [memberId], (err1) => {
                if (err1) return rollbackWithError(err1.message);

                connection.query(
                    'INSERT INTO MemberTrainer (member_id, trainer_id) VALUES (?, ?)',
                    [memberId, trainerId],
                    (err2) => {
                        if (err2) return rollbackWithError(err2.message);

                        connection.commit((commitErr) => {
                            if (commitErr) return rollbackWithError(commitErr.message);
                            connection.release();
                            res.status(201).json({ message: 'Trainer assigned successfully' });
                        });
                    }
                );
            });
        });
    });
});

// Enroll in Plan (sets member expiry from join_date + plan duration to match Members.expiry_date column)
app.post('/api/enrollments', requireAdmin, (req, res) => {
    const memberId = parseInt(req.body.member_id, 10);
    const planId = parseInt(req.body.plan_id, 10);
    if (Number.isNaN(memberId) || Number.isNaN(planId)) {
        return res.status(400).json({ error: 'member_id and plan_id must be numbers' });
    }

    db.getConnection((connErr, connection) => {
        if (connErr) return res.status(500).json({ error: connErr.message });
        connection.beginTransaction((txErr) => {
            if (txErr) {
                connection.release();
                return res.status(500).json({ error: txErr.message });
            }
            const rollback = (msg) => {
                connection.rollback(() => {
                    connection.release();
                    res.status(500).json({ error: msg });
                });
            };
            connection.query(
                'INSERT INTO Enrollments (member_id, plan_id) VALUES (?, ?)',
                [memberId, planId],
                (insErr) => {
                    if (insErr) return rollback(insErr.message);
                    connection.query(
                        `UPDATE Members m
                         JOIN MembershipPlans mp ON mp.plan_id = ?
                         SET m.expiry_date = DATE_ADD(m.join_date, INTERVAL mp.duration MONTH)
                         WHERE m.member_id = ?`,
                        [planId, memberId],
                        (upErr) => {
                            if (upErr) return rollback(upErr.message);
                            connection.commit((cErr) => {
                                if (cErr) return rollback(cErr.message);
                                connection.release();
                                res.status(201).json({ message: 'OK' });
                            });
                        }
                    );
                }
            );
        });
    });
});

// Membership payment flow:
// 1) charge plan fee from MembershipPlans (client does not send amount)
// 2) record payment
// 3) replace enrollment + set expiry from payment date
// 4) optionally assign trainer
app.post('/api/membership-payment', requireAdmin, (req, res) => {
    const memberId = parseInt(req.body.member_id, 10);
    const planId = parseInt(req.body.plan_id, 10);
    let trainerId = null;
    const trRaw = req.body.trainer_id;
    if (trRaw !== undefined && trRaw !== null && String(trRaw).trim() !== '') {
        trainerId = parseInt(trRaw, 10);
        if (Number.isNaN(trainerId)) {
            return res.status(400).json({ error: 'trainer_id must be a valid number' });
        }
    }
    const mode = typeof req.body.mode === 'string' ? req.body.mode.trim() : '';
    const paymentDate = req.body.date || new Date().toISOString().split('T')[0];
    let dietId = null;
    const dietRaw = req.body.diet_id;
    if (dietRaw !== undefined && dietRaw !== null && String(dietRaw).trim() !== '') {
        dietId = parseInt(dietRaw, 10);
        if (Number.isNaN(dietId)) {
            return res.status(400).json({ error: 'diet_id must be a valid number' });
        }
    }

    if (Number.isNaN(memberId) || Number.isNaN(planId) || !mode) {
        return res.status(400).json({ error: 'member_id, plan_id, and mode are required' });
    }

    db.getConnection((connErr, connection) => {
        if (connErr) return res.status(500).json({ error: connErr.message });

        connection.beginTransaction((txErr) => {
            if (txErr) {
                connection.release();
                return res.status(500).json({ error: txErr.message });
            }

            const rollbackWithError = (message) => {
                connection.rollback(() => {
                    connection.release();
                    res.status(500).json({ error: message });
                });
            };

            const rollbackBadRequest = (message) => {
                connection.rollback(() => {
                    connection.release();
                    res.status(400).json({ error: message });
                });
            };

            const isFkError = (err) =>
                err && (err.errno === 1452 || err.code === 'ER_NO_REFERENCED_ROW_2');

            connection.query(
                'SELECT fee FROM MembershipPlans WHERE plan_id = ?',
                [planId],
                (planErr, planRows) => {
                    if (planErr) return rollbackWithError(planErr.message);
                    if (!planRows || planRows.length === 0) {
                        return rollbackBadRequest('Unknown plan — pick a valid membership plan from the list');
                    }
                    const amount = parseFloat(planRows[0].fee);
                    if (Number.isNaN(amount) || amount < 0) {
                        return rollbackBadRequest('Plan fee in the database is invalid');
                    }

                    connection.query(
                        'INSERT INTO Payments (member_id, amount, date, mode) VALUES (?, ?, ?, ?)',
                        [memberId, amount, paymentDate, mode],
                        (payErr) => {
                            if (payErr) {
                                if (isFkError(payErr)) {
                                    return rollbackBadRequest('Member not found — choose a member from the list');
                                }
                                return rollbackWithError(payErr.message);
                            }

                            connection.query('DELETE FROM Enrollments WHERE member_id = ?', [memberId], (enDeleteErr) => {
                                if (enDeleteErr) return rollbackWithError(enDeleteErr.message);

                                connection.query(
                                    'INSERT INTO Enrollments (member_id, plan_id) VALUES (?, ?)',
                                    [memberId, planId],
                                    (enInsertErr) => {
                                        if (enInsertErr) {
                                            if (isFkError(enInsertErr)) {
                                                return rollbackBadRequest('Could not enroll — check member and plan exist');
                                            }
                                            return rollbackWithError(enInsertErr.message);
                                        }

                                        connection.query(
                                            `UPDATE Members m
                                             JOIN MembershipPlans mp ON mp.plan_id = ?
                                             SET m.expiry_date = DATE_ADD(?, INTERVAL mp.duration MONTH)
                                             WHERE m.member_id = ?`,
                                            [planId, paymentDate, memberId],
                                            (expErr) => {
                                                if (expErr) return rollbackWithError(expErr.message);

                                                const finishTransaction = () => {
                                                    const commitAndRespond = () => {
                                                        connection.commit((commitErr) => {
                                                            if (commitErr) return rollbackWithError(commitErr.message);
                                                            connection.release();
                                                            res.status(201).json({
                                                                message: 'Payment done and plan activated',
                                                                amount_charged: amount,
                                                                diet_assigned: dietId !== null,
                                                            });
                                                        });
                                                    };

                                                    if (dietId === null) return commitAndRespond();

                                                    connection.query(
                                                        'SELECT diet_id FROM DietPlans WHERE diet_id = ?',
                                                        [dietId],
                                                        (dietLookupErr, dietRows) => {
                                                            if (dietLookupErr) return rollbackWithError(dietLookupErr.message);
                                                            if (!dietRows || dietRows.length === 0) {
                                                                return rollbackBadRequest(
                                                                    'Diet plan not found — pick a valid diet from the list'
                                                                );
                                                            }
                                                            connection.query(
                                                                'DELETE FROM MemberDiet WHERE member_id = ?',
                                                                [memberId],
                                                                (mdDelErr) => {
                                                                    if (mdDelErr) return rollbackWithError(mdDelErr.message);
                                                                    connection.query(
                                                                        'INSERT INTO MemberDiet (member_id, diet_id) VALUES (?, ?)',
                                                                        [memberId, dietId],
                                                                        (mdInsErr) => {
                                                                            if (mdInsErr) {
                                                                                if (isFkError(mdInsErr)) {
                                                                                    return rollbackBadRequest(
                                                                                        'Could not assign diet — check member exists'
                                                                                    );
                                                                                }
                                                                                return rollbackWithError(mdInsErr.message);
                                                                            }
                                                                            commitAndRespond();
                                                                        }
                                                                    );
                                                                }
                                                            );
                                                        }
                                                    );
                                                };

                                                const assignTrainerThenFinish = () => {
                                                    if (trainerId === null) return finishTransaction();

                                                    connection.query('DELETE FROM MemberTrainer WHERE member_id = ?', [memberId], (trDeleteErr) => {
                                                        if (trDeleteErr) return rollbackWithError(trDeleteErr.message);

                                                        connection.query(
                                                            'INSERT INTO MemberTrainer (member_id, trainer_id) VALUES (?, ?)',
                                                            [memberId, trainerId],
                                                            (trInsertErr) => {
                                                                if (trInsertErr) {
                                                                    if (isFkError(trInsertErr)) {
                                                                        return rollbackBadRequest(
                                                                            'Trainer not found — pick a trainer from the list or None'
                                                                        );
                                                                    }
                                                                    return rollbackWithError(trInsertErr.message);
                                                                }
                                                                finishTransaction();
                                                            }
                                                        );
                                                    });
                                                };

                                                assignTrainerThenFinish();
                                            }
                                        );
                                    }
                                );
                            });
                        }
                    );
                }
            );
        });
    });
});

function ensureAuthSchemaAndSeed(callback) {
    const ddl = `CREATE TABLE IF NOT EXISTS AppUsers (
        id INT PRIMARY KEY AUTO_INCREMENT,
        email VARCHAR(255) NOT NULL,
        password_hash VARCHAR(512) NOT NULL,
        role ENUM('admin', 'member') NOT NULL,
        member_id INT NULL,
        UNIQUE KEY uq_appusers_email (email),
        CONSTRAINT fk_appusers_member FOREIGN KEY (member_id) REFERENCES Members(member_id) ON DELETE CASCADE
    )`;
    db.query(ddl, (err) => {
        if (err) return callback(err);
        db.query("SELECT id FROM AppUsers WHERE role = 'admin' LIMIT 1", (e2, rows) => {
            if (e2) return callback(e2);
            if (rows && rows.length > 0) return callback(null);
            const em = 'admin@irongym.local';
            const ph = hashPassword('admin123');
            db.query(
                "INSERT INTO AppUsers (email, password_hash, role, member_id) VALUES (?, ?, 'admin', NULL)",
                [em, ph],
                (e3) => {
                    if (!e3) {
                        console.log('Seeded default admin — email: admin@irongym.local  password: admin123');
                    }
                    callback(e3 || null);
                }
            );
        });
    });
}

ensureAuthSchemaAndSeed((seedErr) => {
    if (seedErr) console.error('Auth schema / seed error:', seedErr.message);
    app.listen(3000, '0.0.0.0', () => console.log('✅ Backend running on port 3000'));
});