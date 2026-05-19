CREATE DATABASE IF NOT EXISTS gym;
USE gym;

-- 1. TABLES
CREATE TABLE IF NOT EXISTS Members (
    member_id INT PRIMARY KEY AUTO_INCREMENT,
    fname VARCHAR(50),
    lname VARCHAR(50),
    age INT,
    gender VARCHAR(10),
    phone VARCHAR(15),
    join_date DATE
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
    duration INT, -- in months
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

-- RELATION TABLES
CREATE TABLE IF NOT EXISTS MemberTrainer (
    member_id INT,
    trainer_id INT,
    PRIMARY KEY (member_id, trainer_id),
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

-- 2. SEED DATA (Run this so your app has data to display!)
INSERT INTO Trainers (fname, lname, specialization, phone) VALUES 
('Clark', 'Kent', 'Strength & Conditioning', '555-0101'),
('Diana', 'Prince', 'Agility & Combat', '555-0102');


INSERT INTO MembershipPlans (plan_name, duration, fee) VALUES 
('Gold Plan', 12, 500.00),
('Silver Plan', 6, 300.00),
('Bronze Plan', 1, 60.00);

INSERT INTO Members (fname, lname, age, gender, phone, join_date) VALUES 
('Bruce', 'Wayne', 35, 'Male', '555-0199', '2023-10-26');