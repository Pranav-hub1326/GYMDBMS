-- ============================================================
-- Corrected full schema for a NEW empty `gym` database
-- (Use this if you DROP DATABASE gym and start clean.)
-- ============================================================
CREATE DATABASE IF NOT EXISTS gym;
USE gym;

CREATE TABLE IF NOT EXISTS Members (
    member_id INT PRIMARY KEY AUTO_INCREMENT,
    fname VARCHAR(50),
    lname VARCHAR(50),
    age INT,
    gender VARCHAR(10),
    phone VARCHAR(15),
    join_date DATE,
    expiry_date DATE NULL
);

CREATE TABLE IF NOT EXISTS Trainers (
    trainer_id INT PRIMARY KEY AUTO_INCREMENT,
    fname VARCHAR(50),
    lname VARCHAR(50),
    specialization VARCHAR(50),
    phone VARCHAR(15)
);

CREATE TABLE IF NOT EXISTS MembershipPlans (
    plan_id INT PRIMARY KEY AUTO_INCREMENT,
    plan_name VARCHAR(50),
    duration INT,
    fee DECIMAL(10,2)
);

CREATE TABLE IF NOT EXISTS DietPlans (
    diet_id INT PRIMARY KEY AUTO_INCREMENT,
    plan_name VARCHAR(50),
    calories INT,
    goal VARCHAR(50),
    description VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS Payments (
    pay_id INT PRIMARY KEY AUTO_INCREMENT,
    member_id INT,
    amount DECIMAL(10,2),
    date DATE,
    mode VARCHAR(20),
    FOREIGN KEY (member_id) REFERENCES Members(member_id)
);

CREATE TABLE IF NOT EXISTS MemberTrainer (
    member_id INT PRIMARY KEY,
    trainer_id INT NOT NULL,
    FOREIGN KEY (member_id) REFERENCES Members(member_id),
    FOREIGN KEY (trainer_id) REFERENCES Trainers(trainer_id)
);

CREATE TABLE IF NOT EXISTS Enrollments (
    member_id INT,
    plan_id INT,
    PRIMARY KEY (member_id, plan_id),
    FOREIGN KEY (member_id) REFERENCES Members(member_id),
    FOREIGN KEY (plan_id) REFERENCES MembershipPlans(plan_id)
);

CREATE TABLE IF NOT EXISTS MemberDiet (
    member_id INT,
    diet_id INT,
    PRIMARY KEY (member_id, diet_id),
    FOREIGN KEY (member_id) REFERENCES Members(member_id),
    FOREIGN KEY (diet_id) REFERENCES DietPlans(diet_id)
);

ALTER TABLE Members ADD UNIQUE (phone);
ALTER TABLE Trainers ADD UNIQUE (phone);
ALTER TABLE MembershipPlans ADD UNIQUE (plan_name);
ALTER TABLE DietPlans ADD UNIQUE (plan_name);
