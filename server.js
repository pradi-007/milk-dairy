const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./config/database');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Simple API Authorization middleware (Token-based)
function requireAuth(req, res, next) {
  const token = req.headers['authorization'] || req.headers['x-admin-token'];
  if (!token || token !== 'admin-logged-in-token') {
    return res.status(401).json({ error: 'Unauthorized. Please login first.' });
  }
  next();
}

// // ==========================================
// // AUTHENTICATION ENDPOINTS
// // ==========================================

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const admin = await db.query(
      'SELECT * FROM admins WHERE username = ? AND password = ?',
      [username, password]
    );

    if (admin && admin.length > 0) {
      res.json({
        success: true,
        token: 'admin-logged-in-token',
        admin: {
          username: admin[0].username,
          full_name: admin[0].full_name,
          role: admin[0].role
        }
      });
    } else {
      res.status(401).json({ error: 'Invalid username or password' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// // ==========================================
// // DASHBOARD STATISTICS
// // ==========================================

app.get('/api/dashboard/stats', requireAuth, async (req, res) => {
  try {
    // 1. Total active farmers
    const farmersCount = await db.query('SELECT COUNT(*) as count FROM farmers');
    
    // 2. Today's collections summary
    const today = new Date().toISOString().split('T')[0];
    const collectionsToday = await db.query(
      'SELECT SUM(quantity_liters) as liters, COUNT(id) as count FROM milk_collections WHERE collection_date = ?',
      [today]
    );

    // 3. Monthly Sales Revenue
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    const somString = startOfMonth.toISOString().split('T')[0];
    
    const monthlySales = await db.query(
      'SELECT SUM(total_amount) as revenue FROM sales WHERE sale_date >= ?',
      [somString]
    );

    // 4. Low stock inventory items
    const lowStockAlerts = await db.query(
      'SELECT COUNT(*) as count FROM inventory WHERE quantity <= reorder_level'
    );

    // 5. Collection graph data (last 7 days)
    const collectionGraph = await db.query(`
      SELECT collection_date as date, SUM(quantity_liters) as liters 
      FROM milk_collections 
      GROUP BY collection_date 
      ORDER BY collection_date DESC 
      LIMIT 7
    `);

    // 6. Sales graph data (last 7 days)
    const salesGraph = await db.query(`
      SELECT sale_date as date, SUM(total_amount) as revenue 
      FROM sales 
      GROUP BY sale_date 
      ORDER BY sale_date DESC 
      LIMIT 7
    `);

    // 7. Dynamic Alert list for products below threshold
    const lowStockItems = await db.query(
      'SELECT item_name, quantity, unit, reorder_level FROM inventory WHERE quantity <= reorder_level'
    );

    res.json({
      farmersCount: farmersCount[0]?.count || 0,
      todayLiters: parseFloat(collectionsToday[0]?.liters || 0),
      todayCollectionsCount: collectionsToday[0]?.count || 0,
      monthlyRevenue: parseFloat(monthlySales[0]?.revenue || 0),
      lowStockAlerts: lowStockAlerts[0]?.count || 0,
      lowStockItems,
      collectionChart: collectionGraph.reverse(),
      salesChart: salesGraph.reverse()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// // ==========================================
// // FARMER CRUD ENDPOINTS
// // ==========================================

app.get('/api/farmers', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = 'SELECT * FROM farmers';
    let params = [];
    if (search) {
      queryStr += ' WHERE name LIKE ? OR farmer_code LIKE ? OR phone LIKE ?';
      params = [`%${search}%`, `%${search}%`, `%${search}%`];
    }
    queryStr += ' ORDER BY farmer_code ASC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/farmers', requireAuth, async (req, res) => {
  const { name, phone, address, joined_date, bank_acc_no, bank_ifsc } = req.body;
  if (!name || !phone || !address || !joined_date || !bank_acc_no || !bank_ifsc) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    // Generate unique farmer code automatically
    const lastFarmer = await db.query('SELECT farmer_code FROM farmers ORDER BY id DESC LIMIT 1');
    let nextNum = 1;
    if (lastFarmer && lastFarmer.length > 0) {
      const match = lastFarmer[0].farmer_code.match(/\d+/);
      if (match) nextNum = parseInt(match[0]) + 1;
    }
    const farmer_code = `FRM${String(nextNum).padStart(3, '0')}`;

    const result = await db.query(
      'INSERT INTO farmers (farmer_code, name, phone, address, joined_date, bank_acc_no, bank_ifsc) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [farmer_code, name, phone, address, joined_date, bank_acc_no, bank_ifsc]
    );
    res.status(201).json({ id: result.insertId, farmer_code, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/farmers/:id', requireAuth, async (req, res) => {
  const { name, phone, address, joined_date, bank_acc_no, bank_ifsc } = req.body;
  const { id } = req.params;
  try {
    await db.query(
      'UPDATE farmers SET name = ?, phone = ?, address = ?, joined_date = ?, bank_acc_no = ?, bank_ifsc = ? WHERE id = ?',
      [name, phone, address, joined_date, bank_acc_no, bank_ifsc, id]
    );
    res.json({ message: 'Farmer updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/farmers/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM farmers WHERE id = ?', [id]);
    res.json({ message: 'Farmer deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // MILK COLLECTION CRUD ENDPOINTS
// // ==========================================

app.get('/api/collections', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = `
      SELECT mc.*, f.name as farmer_name, f.farmer_code 
      FROM milk_collections mc 
      JOIN farmers f ON mc.farmer_id = f.id
    `;
    let params = [];
    if (search) {
      queryStr += ' WHERE f.name LIKE ? OR f.farmer_code LIKE ? OR mc.collection_date = ?';
      params = [`%${search}%`, `%${search}%`, search];
    }
    queryStr += ' ORDER BY mc.collection_date DESC, mc.id DESC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/collections', requireAuth, async (req, res) => {
  const { farmer_id, collection_date, shift, quantity_liters, fat_percentage, snf_percentage } = req.body;
  
  if (!farmer_id || !collection_date || !shift || !quantity_liters || !fat_percentage || !snf_percentage) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  // Calculate rate based on real dairy industry formula: Rate = FAT * 6 + SNF * 3
  const rate_per_liter = parseFloat(fat_percentage) * 6.0 + parseFloat(snf_percentage) * 3.0;
  const total_amount = parseFloat(quantity_liters) * rate_per_liter;

  try {
    const result = await db.query(
      'INSERT INTO milk_collections (farmer_id, collection_date, shift, quantity_liters, fat_percentage, snf_percentage, rate_per_liter, total_amount, payment_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "Pending")',
      [farmer_id, collection_date, shift, quantity_liters, fat_percentage, snf_percentage, rate_per_liter, total_amount]
    );

    // Dynamic stock adjustment: Add raw milk collected directly to Products "Raw Milk" stock (product_id = 1)
    await db.query(
      'UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = 1',
      [quantity_liters]
    );

    res.status(201).json({ id: result.insertId, rate_per_liter, total_amount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/collections/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    // Revert stock changes on delete
    const collection = await db.query('SELECT quantity_liters, farmer_id FROM milk_collections WHERE id = ?', [id]);
    if (collection && collection.length > 0) {
      await db.query('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = 1', [collection[0].quantity_liters]);
    }
    
    await db.query('DELETE FROM milk_collections WHERE id = ?', [id]);
    res.json({ message: 'Collection log deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // CUSTOMER CRUD ENDPOINTS
// // ==========================================

app.get('/api/customers', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = 'SELECT * FROM customers';
    let params = [];
    if (search) {
      queryStr += ' WHERE name LIKE ? OR customer_code LIKE ? OR phone LIKE ?';
      params = [`%${search}%`, `%${search}%`, `%${search}%`];
    }
    queryStr += ' ORDER BY customer_code ASC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers', requireAuth, async (req, res) => {
  const { name, phone, email, address, joined_date } = req.body;
  if (!name || !phone || !address || !joined_date) {
    return res.status(400).json({ error: 'Name, phone, address, and joined date are required' });
  }

  try {
    // Generate code
    const lastCust = await db.query('SELECT customer_code FROM customers ORDER BY id DESC LIMIT 1');
    let nextNum = 1;
    if (lastCust && lastCust.length > 0) {
      const match = lastCust[0].customer_code.match(/\d+/);
      if (match) nextNum = parseInt(match[0]) + 1;
    }
    const customer_code = `CST${String(nextNum).padStart(3, '0')}`;

    const result = await db.query(
      'INSERT INTO customers (customer_code, name, phone, email, address, joined_date) VALUES (?, ?, ?, ?, ?, ?)',
      [customer_code, name, phone, email || null, address, joined_date]
    );
    res.status(201).json({ id: result.insertId, customer_code });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/customers/:id', requireAuth, async (req, res) => {
  const { name, phone, email, address, joined_date } = req.body;
  const { id } = req.params;
  try {
    await db.query(
      'UPDATE customers SET name = ?, phone = ?, email = ?, address = ?, joined_date = ? WHERE id = ?',
      [name, phone, email, address, joined_date, id]
    );
    res.json({ message: 'Customer updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customers/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM customers WHERE id = ?', [id]);
    res.json({ message: 'Customer deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // PRODUCT CRUD ENDPOINTS
// // ==========================================

app.get('/api/products', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = 'SELECT * FROM products';
    let params = [];
    if (search) {
      queryStr += ' WHERE name LIKE ? OR description LIKE ?';
      params = [`%${search}%`, `%${search}%`];
    }
    queryStr += ' ORDER BY name ASC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', requireAuth, async (req, res) => {
  const { name, description, unit, price_per_unit, stock_quantity } = req.body;
  if (!name || !unit || price_per_unit === undefined) {
    return res.status(400).json({ error: 'Name, unit, and price are required' });
  }

  try {
    const result = await db.query(
      'INSERT INTO products (name, description, unit, price_per_unit, stock_quantity) VALUES (?, ?, ?, ?, ?)',
      [name, description || '', unit, price_per_unit, stock_quantity || 0]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/products/:id', requireAuth, async (req, res) => {
  const { name, description, unit, price_per_unit, stock_quantity } = req.body;
  const { id } = req.params;
  try {
    await db.query(
      'UPDATE products SET name = ?, description = ?, unit = ?, price_per_unit = ?, stock_quantity = ? WHERE id = ?',
      [name, description, unit, price_per_unit, stock_quantity, id]
    );
    res.json({ message: 'Product updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (parseInt(id) === 1) {
    return res.status(400).json({ error: 'Cannot delete raw milk catalog item (Required for collections)' });
  }
  try {
    await db.query('DELETE FROM products WHERE id = ?', [id]);
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // SALES ENDPOINTS
// // ==========================================

app.get('/api/sales', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = `
      SELECT s.*, p.name as product_name, c.name as customer_name, c.customer_code 
      FROM sales s 
      JOIN products p ON s.product_id = p.id 
      LEFT JOIN customers c ON s.customer_id = c.id
    `;
    let params = [];
    if (search) {
      queryStr += ' WHERE p.name LIKE ? OR c.name LIKE ? OR s.sale_date = ?';
      params = [`%${search}%`, `%${search}%`, search];
    }
    queryStr += ' ORDER BY s.sale_date DESC, s.id DESC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sales', requireAuth, async (req, res) => {
  const { customer_id, sale_date, product_id, quantity, payment_mode } = req.body;
  if (!sale_date || !product_id || !quantity || !payment_mode) {
    return res.status(400).json({ error: 'Sale date, product, quantity, and payment mode are required' });
  }

  try {
    // Get product details
    const product = await db.query('SELECT price_per_unit, stock_quantity, name FROM products WHERE id = ?', [product_id]);
    if (!product || product.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const currentStock = parseFloat(product[0].stock_quantity);
    const saleQty = parseFloat(quantity);

    if (currentStock < saleQty) {
      return res.status(400).json({ error: `Insufficient stock for ${product[0].name}. Available: ${currentStock}` });
    }

    const rate = parseFloat(product[0].price_per_unit);
    const total = saleQty * rate;

    // Record sale
    const result = await db.query(
      'INSERT INTO sales (customer_id, sale_date, product_id, quantity, rate_per_unit, total_amount, payment_mode) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [customer_id || null, sale_date, product_id, quantity, rate, total, payment_mode]
    );

    // Deduct stock
    await db.query('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?', [quantity, product_id]);

    res.status(201).json({ id: result.insertId, total_amount: total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sales/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const sale = await db.query('SELECT product_id, quantity FROM sales WHERE id = ?', [id]);
    if (sale && sale.length > 0) {
      // Revert stock quantity
      await db.query(
        'UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?',
        [sale[0].quantity, sale[0].product_id]
      );
    }
    await db.query('DELETE FROM sales WHERE id = ?', [id]);
    res.json({ message: 'Sale deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // EMPLOYEE CRUD ENDPOINTS
// // ==========================================

app.get('/api/employees', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = 'SELECT * FROM employees';
    let params = [];
    if (search) {
      queryStr += ' WHERE name LIKE ? OR role LIKE ? OR employee_code LIKE ?';
      params = [`%${search}%`, `%${search}%`, `%${search}%`];
    }
    queryStr += ' ORDER BY employee_code ASC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/employees', requireAuth, async (req, res) => {
  const { name, role, phone, salary, joined_date } = req.body;
  if (!name || !role || !phone || !salary || !joined_date) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    // Generate Code
    const lastEmp = await db.query('SELECT employee_code FROM employees ORDER BY id DESC LIMIT 1');
    let nextNum = 1;
    if (lastEmp && lastEmp.length > 0) {
      const match = lastEmp[0].employee_code.match(/\d+/);
      if (match) nextNum = parseInt(match[0]) + 1;
    }
    const employee_code = `EMP${String(nextNum).padStart(3, '0')}`;

    const result = await db.query(
      'INSERT INTO employees (employee_code, name, role, phone, salary, joined_date) VALUES (?, ?, ?, ?, ?, ?)',
      [employee_code, name, role, phone, salary, joined_date]
    );
    res.status(201).json({ id: result.insertId, employee_code });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/employees/:id', requireAuth, async (req, res) => {
  const { name, role, phone, salary, joined_date } = req.body;
  const { id } = req.params;
  try {
    await db.query(
      'UPDATE employees SET name = ?, role = ?, phone = ?, salary = ?, joined_date = ? WHERE id = ?',
      [name, role, phone, salary, joined_date, id]
    );
    res.json({ message: 'Employee updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/employees/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM employees WHERE id = ?', [id]);
    res.json({ message: 'Employee deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // INVENTORY CRUD ENDPOINTS
// // ==========================================

app.get('/api/inventory', requireAuth, async (req, res) => {
  const search = req.query.search || '';
  try {
    let queryStr = 'SELECT * FROM inventory';
    let params = [];
    if (search) {
      queryStr += ' WHERE item_name LIKE ? OR category LIKE ?';
      params = [`%${search}%`, `%${search}%`];
    }
    queryStr += ' ORDER BY item_name ASC';
    const rows = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/inventory', requireAuth, async (req, res) => {
  const { item_name, category, quantity, unit, reorder_level } = req.body;
  if (!item_name || !category || quantity === undefined || !unit || reorder_level === undefined) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    const result = await db.query(
      'INSERT INTO inventory (item_name, category, quantity, unit, reorder_level) VALUES (?, ?, ?, ?, ?)',
      [item_name, category, quantity, unit, reorder_level]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/inventory/:id', requireAuth, async (req, res) => {
  const { item_name, category, quantity, unit, reorder_level } = req.body;
  const { id } = req.params;
  try {
    await db.query(
      'UPDATE inventory SET item_name = ?, category = ?, quantity = ?, unit = ?, reorder_level = ? WHERE id = ?',
      [item_name, category, quantity, unit, reorder_level, id]
    );
    res.json({ message: 'Inventory item updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/inventory/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM inventory WHERE id = ?', [id]);
    res.json({ message: 'Inventory item deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // DAILY PRODUCTION TRACKING ENDPOINTS
// // ==========================================

app.get('/api/production', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT pd.*, p.name as product_name, e.name as operator_name 
      FROM production pd 
      JOIN products p ON pd.product_id = p.id 
      LEFT JOIN employees e ON pd.operator_id = e.id 
      ORDER BY pd.production_date DESC, pd.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/production', requireAuth, async (req, res) => {
  const { production_date, product_id, quantity_produced, milk_used_liters, operator_id } = req.body;
  if (!production_date || !product_id || !quantity_produced || !milk_used_liters) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    // 1. Verify Raw Milk stock (product_id = 1) contains enough liters to convert
    const rawMilk = await db.query('SELECT stock_quantity FROM products WHERE id = 1');
    if (!rawMilk || rawMilk.length === 0) {
      return res.status(500).json({ error: 'Raw milk product catalog missing.' });
    }

    const availableMilk = parseFloat(rawMilk[0].stock_quantity);
    const neededMilk = parseFloat(milk_used_liters);

    if (availableMilk < neededMilk) {
      return res.status(400).json({ error: `Insufficient Raw Milk in stock. Available: ${availableMilk} L` });
    }

    // Generate batch number BAT-YYYYMMDD-ID
    const batch_number = `BAT-${production_date.replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;

    // 2. Perform Transaction operations:
    // Insert production batch
    const result = await db.query(
      'INSERT INTO production (production_date, batch_number, product_id, quantity_produced, milk_used_liters, operator_id) VALUES (?, ?, ?, ?, ?, ?)',
      [production_date, batch_number, product_id, quantity_produced, milk_used_liters, operator_id || null]
    );

    // Decrement raw milk stock
    await db.query('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = 1', [neededMilk]);

    // Increment finished product stock
    await db.query('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?', [quantity_produced, product_id]);

    res.status(201).json({ id: result.insertId, batch_number });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/production/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const batch = await db.query('SELECT product_id, quantity_produced, milk_used_liters FROM production WHERE id = ?', [id]);
    if (batch && batch.length > 0) {
      // Revert stock changes (add back raw milk, remove produced item)
      await db.query('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = 1', [batch[0].milk_used_liters]);
      await db.query(
        'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?',
        [batch[0].quantity_produced, batch[0].product_id]
      );
    }
    await db.query('DELETE FROM production WHERE id = ?', [id]);
    res.json({ message: 'Production batch record deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // FARMER PAYMENTS & SETTLEMENTS
// // ==========================================

app.get('/api/payments', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT p.*, f.name as farmer_name, f.farmer_code 
      FROM payments p 
      JOIN farmers f ON p.farmer_id = f.id 
      ORDER BY p.payment_date DESC, p.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Calculate farmer collections for a date range without submitting
app.get('/api/payments/calculate', requireAuth, async (req, res) => {
  const { farmer_id, start_date, end_date } = req.query;
  if (!farmer_id || !start_date || !end_date) {
    return res.status(400).json({ error: 'Farmer, start date, and end date are required' });
  }

  try {
    const summary = await db.query(`
      SELECT 
        COUNT(id) as collection_count,
        SUM(quantity_liters) as total_liters,
        AVG(fat_percentage) as avg_fat,
        AVG(snf_percentage) as avg_snf,
        SUM(total_amount) as net_amount
      FROM milk_collections 
      WHERE farmer_id = ? AND collection_date BETWEEN ? AND ? AND payment_status = 'Pending'
    `, [farmer_id, start_date, end_date]);

    res.json({
      farmer_id,
      start_date,
      end_date,
      collection_count: summary[0]?.collection_count || 0,
      total_liters: parseFloat(summary[0]?.total_liters || 0),
      avg_fat: parseFloat(summary[0]?.avg_fat || 0).toFixed(2),
      avg_snf: parseFloat(summary[0]?.avg_snf || 0).toFixed(2),
      net_amount: parseFloat(summary[0]?.net_amount || 0).toFixed(2)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Execute settlement: Record payout and mark collections as Paid
app.post('/api/payments', requireAuth, async (req, res) => {
  const { farmer_id, start_date, end_date, total_liters, avg_fat, avg_snf, net_amount } = req.body;
  if (!farmer_id || !start_date || !end_date || net_amount === undefined) {
    return res.status(400).json({ error: 'Missing calculation fields for execution.' });
  }

  if (parseFloat(net_amount) <= 0) {
    return res.status(400).json({ error: 'Cannot process payout: total outstanding amount is zero.' });
  }

  try {
    const payment_date = new Date().toISOString().split('T')[0];
    const transaction_no = `TXN${Date.now().toString()}`;

    // Insert payout record
    const result = await db.query(
      'INSERT INTO payments (farmer_id, payment_date, start_date, end_date, total_liters, avg_fat, avg_snf, net_amount, payment_status, transaction_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "Paid", ?)',
      [farmer_id, payment_date, start_date, end_date, total_liters, avg_fat, avg_snf, net_amount, transaction_no]
    );

    // Update individual collection logs to 'Paid'
    await db.query(
      'UPDATE milk_collections SET payment_status = "Paid" WHERE farmer_id = ? AND collection_date BETWEEN ? AND ? AND payment_status = "Pending"',
      [farmer_id, start_date, end_date]
    );

    res.status(201).json({ id: result.insertId, transaction_no, payment_date });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// // ==========================================
// // REPORTS ENDPOINTS
// // ==========================================

app.get('/api/reports', requireAuth, async (req, res) => {
  try {
    const rows = await db.query('SELECT * FROM reports ORDER BY generated_date DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Logs generated PDF reports to database
app.post('/api/reports', requireAuth, async (req, res) => {
  const { report_name, report_type, start_date, end_date, file_path } = req.body;
  
  if (!report_name || !report_type || !start_date || !end_date) {
    return res.status(400).json({ error: 'Missing report descriptors' });
  }

  try {
    const generated_date = new Date().toISOString().split('T')[0];
    const generated_by = 'System Admin';

    const result = await db.query(
      'INSERT INTO reports (report_name, report_type, generated_date, start_date, end_date, generated_by, file_path) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [report_name, report_type, generated_date, start_date, end_date, generated_by, file_path || '']
    );

    res.status(201).json({ id: result.insertId, generated_date });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fetch detailed data for manual report queries
app.get('/api/reports/query', requireAuth, async (req, res) => {
  const { type, start_date, end_date } = req.query;
  
  if (!type || !start_date || !end_date) {
    return res.status(400).json({ error: 'Report type and date ranges are required.' });
  }

  try {
    let data = [];
    if (type === 'Collection') {
      data = await db.query(`
        SELECT mc.collection_date, mc.shift, mc.quantity_liters, mc.fat_percentage, mc.snf_percentage, mc.total_amount, f.name as farmer_name 
        FROM milk_collections mc 
        JOIN farmers f ON mc.farmer_id = f.id 
        WHERE mc.collection_date BETWEEN ? AND ? 
        ORDER BY mc.collection_date ASC
      `, [start_date, end_date]);
    } else if (type === 'Sales') {
      data = await db.query(`
        SELECT s.sale_date, s.quantity, s.rate_per_unit, s.total_amount, s.payment_mode, p.name as product_name, c.name as customer_name 
        FROM sales s 
        JOIN products p ON s.product_id = p.id 
        LEFT JOIN customers c ON s.customer_id = c.id 
        WHERE s.sale_date BETWEEN ? AND ? 
        ORDER BY s.sale_date ASC
      `, [start_date, end_date]);
    } else if (type === 'Production') {
      data = await db.query(`
        SELECT pd.production_date, pd.batch_number, pd.quantity_produced, pd.milk_used_liters, p.name as product_name, e.name as operator_name 
        FROM production pd 
        JOIN products p ON pd.product_id = p.id 
        LEFT JOIN employees e ON pd.operator_id = e.id 
        WHERE pd.production_date BETWEEN ? AND ? 
        ORDER BY pd.production_date ASC
      `, [start_date, end_date]);
    } else if (type === 'Payment') {
      data = await db.query(`
        SELECT p.payment_date, p.start_date, p.end_date, p.total_liters, p.net_amount, p.transaction_no, f.name as farmer_name 
        FROM payments p 
        JOIN farmers f ON p.farmer_id = f.id 
        WHERE p.payment_date BETWEEN ? AND ? 
        ORDER BY p.payment_date ASC
      `, [start_date, end_date]);
    } else if (type === 'Inventory') {
      // Inventory reports just show the current status of all supplies
      data = await db.query('SELECT item_name, category, quantity, unit, reorder_level FROM inventory');
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Fallback path handler to index.html (SPA or single-entry static client fallback)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Network IP detector helper for mobile connection support
function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// Global initialization logic on app bootstrap
async function startServer() {
  try {
    await db.initializeDatabase();
    app.listen(PORT, '0.0.0.0', () => {
      const localIp = getLocalIpAddress();
      console.log(`===========================================================`);
      console.log(`  MILK DAIRY PRODUCTION MANAGEMENT SYSTEM STARTED SUCCESSFULLY`);
      console.log(`  Desktop Access URL: http://localhost:${PORT}`);
      console.log(`  Mobile Access URL:  http://${localIp}:${PORT}`);
      console.log(`  Active Database Type:  [${db.getDbType().toUpperCase()}]`);
      console.log(`===========================================================`);
    });
  } catch (err) {
    console.error('Fatal: Failed to boot server. Reason:', err.message);
    process.exit(1);
  }
}

startServer();
