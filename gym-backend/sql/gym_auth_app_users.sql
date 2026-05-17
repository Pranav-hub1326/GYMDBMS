-- Run once against your `gym` database (after core schema exists).
-- Creates app login accounts separate from member records.

USE gym;

CREATE TABLE IF NOT EXISTS AppUsers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(512) NOT NULL,
    role ENUM('admin', 'member') NOT NULL,
    member_id INT NULL,
    UNIQUE KEY uq_appusers_email (email),
    CONSTRAINT fk_appusers_member FOREIGN KEY (member_id) REFERENCES Members (member_id) ON DELETE CASCADE
);

CREATE INDEX idx_appusers_member ON AppUsers (member_id);

-- Default admin is also created automatically on server start if none exists.
-- Email: admin@irongym.local  Password: admin123  (change after first login via DB or new tooling)
