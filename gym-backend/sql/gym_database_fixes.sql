-- ============================================================
-- Gym DB fixes: expiry_date + one trainer per member
-- Run this script in MySQL (Workbench or: mysql -u root -p gym < gym_database_fixes.sql)
-- ============================================================
USE gym;

-- ------------------------------------------------------------
-- 1) Members.expiry_date (safe to re-run; skips if column exists)
-- ------------------------------------------------------------
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Members' AND COLUMN_NAME = 'expiry_date'
);
SET @ddl := IF(@col_exists > 0,
  'SELECT ''Members.expiry_date already present — OK'' AS notice',
  'ALTER TABLE Members ADD COLUMN expiry_date DATE NULL'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- 2) MemberTrainer: one row per member (PRIMARY KEY member_id only)
--
--    If ALTER ... DROP PRIMARY KEY failed with a foreign-key / index error,
--    MySQL is protecting the old PK used by FKs. Rebuilding the table avoids that.
-- ------------------------------------------------------------
DROP TABLE IF EXISTS MemberTrainer_backup;

CREATE TABLE MemberTrainer_backup AS
SELECT * FROM MemberTrainer;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS MemberTrainer;

CREATE TABLE MemberTrainer (
    member_id INT NOT NULL,
    trainer_id INT NOT NULL,
    PRIMARY KEY (member_id),
    FOREIGN KEY (member_id) REFERENCES Members(member_id),
    FOREIGN KEY (trainer_id) REFERENCES Trainers(trainer_id)
) ENGINE=InnoDB;

INSERT INTO MemberTrainer (member_id, trainer_id)
SELECT member_id, MAX(trainer_id) AS trainer_id
FROM MemberTrainer_backup
GROUP BY member_id;

DROP TABLE IF EXISTS MemberTrainer_backup;
SET FOREIGN_KEY_CHECKS = 1;

-- Done. Restart: node server.js
