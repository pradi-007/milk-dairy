-- ==========================================
-- MILK DAIRY PRODUCTION MANAGEMENT SYSTEM
-- Database Schema & Sample Data Script
-- RDBMS: MySQL (Supports SQLite via compatibility mapping)
-- Project Name: Milk Dairy Production Management System
-- Author: Senior Full-Stack Developer
-- ==========================================

-- Create Database (Optional, run if needed)
-- CREATE DATABASE IF NOT EXISTS milk_dairy_db;
-- USE milk_dairy_db;

-- Drop tables in order of foreign key dependency if they exist
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `reports`;
DROP TABLE IF EXISTS `production`;
DROP TABLE IF EXISTS `payments`;
DROP TABLE IF EXISTS `sales`;
DROP TABLE IF EXISTS `inventory`;
DROP TABLE IF EXISTS `employees`;
DROP TABLE IF EXISTS `products`;
DROP TABLE IF EXISTS `customers`;
DROP TABLE IF EXISTS `milk_collections`;
DROP TABLE IF EXISTS `farmers`;
DROP TABLE IF EXISTS `admins`;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. ADMINS TABLE
-- Stores administrative credentials and roles for dashboard access
CREATE TABLE `admins` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(50) UNIQUE NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) UNIQUE NOT NULL,
  `role` VARCHAR(20) DEFAULT 'admin',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. FARMERS TABLE
-- Profile and banking details of dairy farmers supplying raw milk
CREATE TABLE `farmers` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `farmer_code` VARCHAR(20) UNIQUE NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(15) NOT NULL,
  `address` TEXT NOT NULL,
  `joined_date` DATE NOT NULL,
  `bank_acc_no` VARCHAR(25) NOT NULL,
  `bank_ifsc` VARCHAR(15) NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (`farmer_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. MILK COLLECTIONS TABLE
-- Daily milk delivery log per farmer (Shift-wise collection)
CREATE TABLE `milk_collections` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `farmer_id` INT NOT NULL,
  `collection_date` DATE NOT NULL,
  `shift` VARCHAR(10) NOT NULL CHECK (`shift` IN ('Morning', 'Evening')),
  `quantity_liters` DECIMAL(10,2) NOT NULL CHECK (`quantity_liters` > 0),
  `fat_percentage` DECIMAL(4,2) NOT NULL CHECK (`fat_percentage` >= 0 AND `fat_percentage` <= 15),
  `snf_percentage` DECIMAL(4,2) NOT NULL CHECK (`snf_percentage` >= 0 AND `snf_percentage` <= 15),
  `rate_per_liter` DECIMAL(8,2) NOT NULL CHECK (`rate_per_liter` >= 0),
  `total_amount` DECIMAL(10,2) NOT NULL CHECK (`total_amount` >= 0),
  `payment_status` VARCHAR(15) DEFAULT 'Pending' CHECK (`payment_status` IN ('Pending', 'Paid')),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE CASCADE,
  INDEX (`collection_date`),
  INDEX (`farmer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. CUSTOMERS TABLE
-- Roster of commercial and residential buyers of finished dairy products
CREATE TABLE `customers` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `customer_code` VARCHAR(20) UNIQUE NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(15) NOT NULL,
  `email` VARCHAR(100),
  `address` TEXT NOT NULL,
  `joined_date` DATE NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (`customer_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. PRODUCTS TABLE
-- Catalog of processed products sold at the dairy outlet
CREATE TABLE `products` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) UNIQUE NOT NULL,
  `description` TEXT,
  `unit` VARCHAR(15) NOT NULL, -- 'kg', 'liter', 'packet'
  `price_per_unit` DECIMAL(10,2) NOT NULL CHECK (`price_per_unit` >= 0),
  `stock_quantity` DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (`stock_quantity` >= 0),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. EMPLOYEES TABLE
-- Register of dairy plant operators, managers, and drivers
CREATE TABLE `employees` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `employee_code` VARCHAR(20) UNIQUE NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `role` VARCHAR(50) NOT NULL,
  `phone` VARCHAR(15) NOT NULL,
  `salary` DECIMAL(10,2) NOT NULL CHECK (`salary` >= 0),
  `joined_date` DATE NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (`employee_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. INVENTORY TABLE
-- Consumables, chemicals, fodder, and processing items
CREATE TABLE `inventory` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `item_name` VARCHAR(100) UNIQUE NOT NULL,
  `category` VARCHAR(50) NOT NULL CHECK (`category` IN ('Packaging', 'Chemical', 'Feed', 'Equipment', 'Other')),
  `quantity` DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (`quantity` >= 0),
  `unit` VARCHAR(15) NOT NULL,
  `reorder_level` DECIMAL(10,2) NOT NULL DEFAULT 5 CHECK (`reorder_level` >= 0),
  `last_updated` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. SALES TABLE
-- Log of transaction sales of packaged dairy items to customers
CREATE TABLE `sales` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `customer_id` INT,
  `sale_date` DATE NOT NULL,
  `product_id` INT NOT NULL,
  `quantity` DECIMAL(10,2) NOT NULL CHECK (`quantity` > 0),
  `rate_per_unit` DECIMAL(10,2) NOT NULL CHECK (`rate_per_unit` >= 0),
  `total_amount` DECIMAL(10,2) NOT NULL CHECK (`total_amount` >= 0),
  `payment_mode` VARCHAR(15) NOT NULL CHECK (`payment_mode` IN ('Cash', 'UPI', 'Card', 'Credit')),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  INDEX (`sale_date`),
  INDEX (`customer_id`),
  INDEX (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. PAYMENTS TABLE
-- Farmer payment records calculated over specified collection dates
CREATE TABLE `payments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `farmer_id` INT NOT NULL,
  `payment_date` DATE NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `total_liters` DECIMAL(10,2) NOT NULL CHECK (`total_liters` >= 0),
  `avg_fat` DECIMAL(4,2) NOT NULL CHECK (`avg_fat` >= 0),
  `avg_snf` DECIMAL(4,2) NOT NULL CHECK (`avg_snf` >= 0),
  `net_amount` DECIMAL(10,2) NOT NULL CHECK (`net_amount` >= 0),
  `payment_status` VARCHAR(20) DEFAULT 'Paid' CHECK (`payment_status` IN ('Paid', 'Processing', 'Failed')),
  `transaction_no` VARCHAR(50) UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`farmer_id`) REFERENCES `farmers`(`id`) ON DELETE CASCADE,
  INDEX (`payment_date`),
  INDEX (`farmer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. PRODUCTION TABLE
-- Tracks daily conversion of raw milk into final dairy SKU batches
CREATE TABLE `production` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `production_date` DATE NOT NULL,
  `batch_number` VARCHAR(30) UNIQUE NOT NULL,
  `product_id` INT NOT NULL,
  `quantity_produced` DECIMAL(10,2) NOT NULL CHECK (`quantity_produced` > 0),
  `milk_used_liters` DECIMAL(10,2) NOT NULL CHECK (`milk_used_liters` >= 0),
  `operator_id` INT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`operator_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL,
  INDEX (`production_date`),
  INDEX (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. REPORTS TABLE
-- Generated reporting summaries for audits and exporting logs
CREATE TABLE `reports` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `report_name` VARCHAR(100) NOT NULL,
  `report_type` VARCHAR(30) NOT NULL CHECK (`report_type` IN ('Collection', 'Sales', 'Inventory', 'Production', 'Payment')),
  `generated_date` DATE NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `generated_by` VARCHAR(50) NOT NULL,
  `file_path` VARCHAR(255),
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ==========================================
-- INSERT SAMPLE DATA (DML)
-- ==========================================

-- Admins
-- Password is 'admin123' (stored plain or hashed for verification, server.js handles auth check)
INSERT INTO `admins` (`id`, `username`, `password`, `full_name`, `email`, `role`) VALUES
(1, 'admin', 'admin123', 'Dairy Admin Manager', 'admin@cowdairy.com', 'Super Admin');

-- Farmers
INSERT INTO `farmers` (`id`, `farmer_code`, `name`, `phone`, `address`, `joined_date`, `bank_acc_no`, `bank_ifsc`) VALUES
(1, 'FRM001', 'Ramesh Kumar', '9876543210', 'Village Ramnagar, Lane 1', '2026-01-10', '123456789012', 'SBIN0001234'),
(2, 'FRM002', 'Suresh Patel', '9876543211', 'Sector 4, Greenfield Farm', '2026-01-15', '987654321098', 'HDFC0000456'),
(3, 'FRM003', 'Anita Sharma', '9876543212', 'Gokuldham Colony, Milk Road', '2026-02-01', '554433221100', 'ICIC0000889'),
(4, 'FRM004', 'Vijay Yadav', '9876543213', 'Krishna Nagar, Dairy Lane', '2026-02-20', '667788990011', 'BARB0CRINAG');

-- Products
INSERT INTO `products` (`id`, `name`, `description`, `unit`, `price_per_unit`, `stock_quantity`) VALUES
(1, 'Raw Milk', 'Fresh raw farm cow milk', 'liter', 60.00, 500.00),
(2, 'Fresh Curd', 'Probiotic fresh yogurt', 'kg', 80.00, 120.00),
(3, 'Salted Butter', 'Pasteurized rich table butter', 'kg', 450.00, 45.00),
(4, 'Pure Desi Ghee', 'Traditional clarified cow butter ghee', 'liter', 650.00, 75.00),
(5, 'Fresh Paneer', 'Soft cottage cheese chunks', 'kg', 350.00, 60.00);

-- Employees
INSERT INTO `employees` (`id`, `employee_code`, `name`, `role`, `phone`, `salary`, `joined_date`) VALUES
(1, 'EMP001', 'Mahesh Gowda', 'Plant Operator', '9988776655', 22000.00, '2026-01-05'),
(2, 'EMP002', 'Ravi Prakash', 'Collection Supervisor', '9988776656', 18000.00, '2026-01-12'),
(3, 'EMP003', 'Sunita Rao', 'Quality Control Inspector', '9988776657', 25000.00, '2026-02-05');

-- Customers
INSERT INTO `customers` (`id`, `customer_code`, `name`, `phone`, `email`, `address`, `joined_date`) VALUES
(1, 'CST001', 'Hotel Taj Premium', '9123456780', 'purchasing@tajhotels.com', 'M.G Road, Main Chowk', '2026-01-20'),
(2, 'CST002', 'Modern Bakery Hub', '9123456781', 'bakeryhub@gmail.com', 'Industrial Area, Gate 2', '2026-02-10'),
(3, 'CST003', 'Kiran General Store', '9123456782', 'kiranretail@yahoo.com', 'Gali 5, Sadar Bazaar', '2026-03-01'),
(4, 'CST004', 'Regular Household - Rahul', '9123456783', 'rahul22@gmail.com', 'Flat 402, Shanti Heights', '2026-03-15');

-- Milk Collections
INSERT INTO `milk_collections` (`farmer_id`, `collection_date`, `shift`, `quantity_liters`, `fat_percentage`, `snf_percentage`, `rate_per_liter`, `total_amount`, `payment_status`) VALUES
(1, '2026-06-01', 'Morning', 25.50, 4.20, 8.50, 42.00, 1071.00, 'Paid'),
(1, '2026-06-01', 'Evening', 20.00, 4.30, 8.60, 43.00, 860.00, 'Paid'),
(2, '2026-06-01', 'Morning', 50.00, 3.80, 8.20, 38.00, 1900.00, 'Pending'),
(2, '2026-06-01', 'Evening', 45.00, 3.90, 8.30, 39.00, 1755.00, 'Pending'),
(3, '2026-06-01', 'Morning', 15.00, 4.50, 8.80, 45.00, 675.00, 'Paid'),
(4, '2026-06-01', 'Morning', 35.00, 4.00, 8.40, 40.00, 1400.00, 'Pending'),
-- Day 2 Collections
(1, '2026-06-02', 'Morning', 24.00, 4.10, 8.50, 41.00, 984.00, 'Paid'),
(1, '2026-06-02', 'Evening', 22.00, 4.20, 8.50, 42.00, 924.00, 'Paid'),
(2, '2026-06-02', 'Morning', 48.00, 3.80, 8.20, 38.00, 1824.00, 'Pending'),
(3, '2026-06-02', 'Morning', 16.00, 4.40, 8.70, 44.00, 704.00, 'Paid');

-- Inventory
INSERT INTO `inventory` (`item_name`, `category`, `quantity`, `unit`, `reorder_level`) VALUES
-- Packaging supplies
('1L Milk Pouch Roll', 'Packaging', 15.0, 'kg', 3.0),
('Curd Plastic Cups 250g', 'Packaging', 1200.0, 'packet', 300.0),
-- Chemicals for testing/cleaning
('Sulfuric Acid 98%', 'Chemical', 25.0, 'liter', 5.0),
('Amyl Alcohol', 'Chemical', 10.0, 'liter', 2.0),
-- Cattle feed supplied to farmers
('High Protein Cattle Feed Block', 'Feed', 40.0, 'bag', 10.0),
-- Machinery spares
('Piston Seal for Homogenizer', 'Equipment', 4.0, 'unit', 1.0);

-- Sales
INSERT INTO `sales` (`customer_id`, `sale_date`, `product_id`, `quantity`, `rate_per_unit`, `total_amount`, `payment_mode`) VALUES
(1, '2026-06-01', 1, 200.00, 60.00, 12000.00, 'Credit'),
(1, '2026-06-01', 5, 20.00, 350.00, 7000.00, 'Credit'),
(2, '2026-06-02', 3, 10.00, 450.00, 4500.00, 'UPI'),
(2, '2026-06-02', 4, 15.00, 650.00, 9750.00, 'Card'),
(3, '2026-06-02', 2, 30.00, 80.00, 2400.00, 'Cash'),
(4, '2026-06-02', 1, 5.00, 60.00, 300.00, 'UPI');

-- Payments
INSERT INTO `payments` (`farmer_id`, `payment_date`, `start_date`, `end_date`, `total_liters`, `avg_fat`, `avg_snf`, `net_amount`, `payment_status`, `transaction_no`) VALUES
(1, '2026-06-03', '2026-06-01', '2026-06-02', 91.50, 4.20, 8.53, 3839.00, 'Paid', 'TXN99881122'),
(3, '2026-06-03', '2026-06-01', '2026-06-02', 31.00, 4.45, 8.75, 1379.00, 'Paid', 'TXN99881123');

-- Production Tracking
INSERT INTO `production` (`production_date`, `batch_number`, `product_id`, `quantity_produced`, `milk_used_liters`, `operator_id`) VALUES
('2026-06-01', 'BAT-CURD-001', 2, 80.00, 100.00, 1),
('2026-06-01', 'BAT-GHEE-001', 4, 15.00, 300.00, 1),
('2026-06-02', 'BAT-PANEER-001', 5, 25.00, 250.00, 3);

-- Reports Summary Registry
INSERT INTO `reports` (`report_name`, `report_type`, `generated_date`, `start_date`, `end_date`, `generated_by`, `file_path`) VALUES
('Monthly Milk Sales Audit', 'Sales', '2026-06-03', '2026-06-01', '2026-06-02', 'Admin', '/reports/sales_audit_jun26.pdf'),
('Farmer Collection Audit - W1', 'Collection', '2026-06-03', '2026-06-01', '2026-06-02', 'Admin', '/reports/collection_audit_jun26.pdf');
