require("dotenv").config();
const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 8080;
app.use(cors({ origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",") : true }));
app.use(express.json({ limit: "1mb" }));

const BUSINESS_ID = 1; // Single-business demo. Add authentication before multi-tenant production use.

app.get("/", (_req, res) => res.json({ name: "ShopSaathi AI API", status: "running" }));
app.get("/health", async (_req, res) => {
  try { await db.query("SELECT 1"); res.json({ status: "healthy", database: "connected" }); }
  catch (e) { res.status(503).json({ status: "unhealthy", database: "disconnected" }); }
});

app.get("/api/business", async (_req, res, next) => {
  try {
    const [rows] = await db.execute("SELECT * FROM businesses WHERE id=?", [BUSINESS_ID]);
    res.json(rows[0] || null);
  } catch (e) { next(e); }
});
app.put("/api/business", async (req, res, next) => {
  try {
    const { business_name, business_type, owner_name, phone } = req.body;
    if (!business_name?.trim()) return res.status(400).json({ error: "Business name is required" });
    await db.execute("UPDATE businesses SET business_name=?, business_type=?, owner_name=?, phone=? WHERE id=?",
      [business_name.trim(), business_type || "Retail", owner_name || null, phone || null, BUSINESS_ID]);
    res.json({ message: "Business profile updated" });
  } catch (e) { next(e); }
});

app.get("/api/dashboard", async (_req, res, next) => {
  try {
    const [[sales]] = await db.execute("SELECT COALESCE(SUM(total_amount),0) total FROM sales WHERE business_id=?", [BUSINESS_ID]);
    const [[expenses]] = await db.execute("SELECT COALESCE(SUM(amount),0) total FROM expenses WHERE business_id=?", [BUSINESS_ID]);
    const [[products]] = await db.execute("SELECT COUNT(*) total FROM products WHERE business_id=?", [BUSINESS_ID]);
    const [[customers]] = await db.execute("SELECT COUNT(*) total FROM customers WHERE business_id=?", [BUSINESS_ID]);
    const [recent] = await db.execute("SELECT s.id,s.total_amount,s.sale_date,c.name customer FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.business_id=? ORDER BY s.sale_date DESC LIMIT 6", [BUSINESS_ID]);
    const [lowStock] = await db.execute("SELECT id,name,stock FROM products WHERE business_id=? AND stock<=5 ORDER BY stock ASC LIMIT 8", [BUSINESS_ID]);
    const [monthly] = await db.execute("SELECT DATE_FORMAT(sale_date,'%b') month, SUM(total_amount) total FROM sales WHERE business_id=? AND sale_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) GROUP BY YEAR(sale_date),MONTH(sale_date),DATE_FORMAT(sale_date,'%b') ORDER BY YEAR(MIN(sale_date)),MONTH(MIN(sale_date))", [BUSINESS_ID]);
    res.json({ sales: Number(sales.total), expenses: Number(expenses.total), difference: Number(sales.total)-Number(expenses.total), products: products.total, customers: customers.total, recent, lowStock, monthly });
  } catch (e) { next(e); }
});

function crudRoute(table, fields, required) {
  app.get(`/api/${table}`, async (_req,res,next) => {
    try { const [rows] = await db.execute(`SELECT * FROM ${table} WHERE business_id=? ORDER BY id DESC`, [BUSINESS_ID]); res.json(rows); }
    catch(e) { next(e); }
  });
  app.post(`/api/${table}`, async (req,res,next) => {
    try {
      for (const key of required) if (req.body[key] === undefined || req.body[key] === "") return res.status(400).json({error:`${key} is required`});
      const values = fields.map(f => req.body[f] ?? null);
      const placeholders = fields.map(()=>"?").join(",");
      const [r] = await db.execute(`INSERT INTO ${table} (business_id,${fields.join(",")}) VALUES (?,${placeholders})`, [BUSINESS_ID,...values]);
      const [rows] = await db.execute(`SELECT * FROM ${table} WHERE id=?`, [r.insertId]);
      res.status(201).json(rows[0]);
    } catch(e) { next(e); }
  });
  app.put(`/api/${table}/:id`, async (req,res,next) => {
    try {
      for (const key of required) if (req.body[key] === undefined || req.body[key] === "") return res.status(400).json({error:`${key} is required`});
      const values = fields.map(f=>req.body[f] ?? null);
      const [r] = await db.execute(`UPDATE ${table} SET ${fields.map(f=>`${f}=?`).join(",")} WHERE id=? AND business_id=?`, [...values,req.params.id,BUSINESS_ID]);
      if (!r.affectedRows) return res.status(404).json({error:"Record not found"});
      res.json({message:"Updated"});
    } catch(e) { next(e); }
  });
  app.delete(`/api/${table}/:id`, async (req,res,next) => {
    try {
      const [r] = await db.execute(`DELETE FROM ${table} WHERE id=? AND business_id=?`, [req.params.id,BUSINESS_ID]);
      if (!r.affectedRows) return res.status(404).json({error:"Record not found"});
      res.json({message:"Deleted"});
    } catch(e) { next(e); }
  });
}
crudRoute("products", ["name","category","price","stock"], ["name","price"]);
crudRoute("customers", ["name","phone"], ["name"]);
crudRoute("expenses", ["title","amount","category","expense_date"], ["title","amount"]);

app.get("/api/sales", async (_req,res,next) => {
  try {
    const [rows] = await db.execute("SELECT s.*,c.name customer FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.business_id=? ORDER BY s.id DESC", [BUSINESS_ID]);
    res.json(rows);
  } catch(e) { next(e); }
});
app.post("/api/sales", async (req,res,next) => {
  const conn = await db.getConnection();
  try {
    const { customer_id, items } = req.body;
    if (!Array.isArray(items) || !items.length) return res.status(400).json({error:"Add at least one product"});
    await conn.beginTransaction();
    let total = 0, checked = [];
    for (const item of items) {
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty <= 0) throw new Error("Quantity must be a positive whole number");
      const [p] = await conn.execute("SELECT id,name,price,stock FROM products WHERE id=? AND business_id=? FOR UPDATE", [item.product_id,BUSINESS_ID]);
      if (!p.length) throw new Error("A selected product was not found");
      if (p[0].stock < qty) throw new Error(`Insufficient stock for ${p[0].name}`);
      const price = Number(p[0].price);
      total += price * qty;
      checked.push({id:p[0].id,qty,price});
    }
    if (customer_id) {
      const [c] = await conn.execute("SELECT id FROM customers WHERE id=? AND business_id=?", [customer_id,BUSINESS_ID]);
      if (!c.length) throw new Error("Selected customer was not found");
    }
    const [sale] = await conn.execute("INSERT INTO sales (business_id,customer_id,total_amount) VALUES (?,?,?)", [BUSINESS_ID,customer_id || null,total]);
    for (const item of checked) {
      await conn.execute("INSERT INTO sale_items (sale_id,product_id,quantity,price) VALUES (?,?,?,?)", [sale.insertId,item.id,item.qty,item.price]);
      await conn.execute("UPDATE products SET stock=stock-? WHERE id=?", [item.qty,item.id]);
    }
    await conn.commit();
    res.status(201).json({id:sale.insertId,total_amount:total,message:"Sale recorded and stock updated"});
  } catch(e) {
    await conn.rollback();
    res.status(400).json({error:e.message || "Unable to record sale"});
  } finally { conn.release(); }
});

app.post("/api/ai/chat", async (req,res) => {
  try {
    const question = String(req.body.message || "").trim();
    if (!question) return res.status(400).json({error:"Enter a question"});
    const [[s]] = await db.execute("SELECT COALESCE(SUM(total_amount),0) total FROM sales WHERE business_id=?", [BUSINESS_ID]);
    const [[x]] = await db.execute("SELECT COALESCE(SUM(amount),0) total FROM expenses WHERE business_id=?", [BUSINESS_ID]);
    const [low] = await db.execute("SELECT name,stock FROM products WHERE business_id=? AND stock<=5 ORDER BY stock", [BUSINESS_ID]);
    const [top] = await db.execute("SELECT p.name,SUM(si.quantity) units FROM sale_items si JOIN products p ON p.id=si.product_id JOIN sales sa ON sa.id=si.sale_id WHERE sa.business_id=? GROUP BY p.id,p.name ORDER BY units DESC LIMIT 5", [BUSINESS_ID]);
    const context = {totalSales:Number(s.total),totalExpenses:Number(x.total),salesMinusExpenses:Number(s.total)-Number(x.total),lowStock:low,bestSellingProducts:top};
    if (process.env.GEMINI_API_KEY) {
      const { GoogleGenAI } = require("@google/genai");
      const ai = new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY});
      const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        contents: `You are ShopSaathi AI, a practical assistant for a small shop. Use only this business data; do not invent figures. Clearly say when data is absent. Data: ${JSON.stringify(context)}. User question: ${question}`
      });
      return res.json({reply:response.text,mode:"AI"});
    }
    res.json({mode:"data-summary",reply:`Here is the current recorded business snapshot:\n• Total sales: ₹${context.totalSales.toFixed(2)}\n• Total expenses: ₹${context.totalExpenses.toFixed(2)}\n• Sales minus expenses: ₹${context.salesMinusExpenses.toFixed(2)}\n• Low-stock products: ${low.length ? low.map(p=>`${p.name} (${p.stock})`).join(", ") : "None recorded"}\n\nAdd a Gemini API key on the server to enable conversational AI. This response is a database summary, not an AI-generated answer.`});
  } catch(e) { console.error(e); res.status(500).json({error:"AI assistant is temporarily unavailable"}); }
});

app.use((err,_req,res,_next) => {
  console.error(err);
  res.status(500).json({error:"Server error. Check server logs and database connection."});
});

app.listen(PORT,"0.0.0.0",()=>console.log(`ShopSaathi API listening on ${PORT}`));
