require("dotenv").config();
let express = require("express");
const path = require("path");
let app = express();
app.use(express.json());
const cors = require("cors");
app.use(cors());
const { Pool } = require("pg");
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
const PORT = process.env.PORT || 3000;

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/recipes", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT recipes.id, recipes.name, recipes.ingredients, recipes.instructions, users.name AS author, category.name AS category FROM mcc_recipes AS recipes JOIN mcc_users AS users ON recipes.author_id = users.id JOIN mcc_categories AS category ON recipes.category_id = category.id ORDER BY recipes.created_at DESC"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.get("/recipes/:id", async (req, res) => {
  const { id } = req.params;
  const recipeId = Number(id);
  if (!Number.isInteger(recipeId) || isNaN(recipeId)) {
    return res.status(400).json({ error: "ID must be a positive integer" });
  }
  try {
    const result = await pool.query(
      "SELECT recipes.id, recipes.name, recipes.ingredients, recipes.instructions, users.name AS author, category.name AS category FROM mcc_recipes AS recipes JOIN mcc_users AS users ON recipes.author_id = users.id JOIN mcc_categories AS category ON recipes.category_id = category.id WHERE recipes.id = $1", [recipeId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Recipe not found!" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.get("/users", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, email FROM mcc_users"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.get("/categories", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name from mcc_categories"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.post("/users", async (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: "All fields are required" });
  }
  try {
    const existing = await pool.query(
      "SELECT name, email FROM mcc_users WHERE name = $1 OR email = $2", [name, email]
    );
    if (existing.rows.some((user) => user.name === name || user.email === email)) {
      return res.status(409).json({ error: "Name or email already exists" });
    }

    const result = await pool.query(
      "INSERT INTO mcc_users (name, email) VALUES ($1, $2) RETURNING *", [name, email]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.post("/recipes", async (req, res) => {
  const { name, ingredients, author_id, category_id, instructions } = req.body;
  if (!name || !ingredients || !author_id || !category_id || !instructions) {
    return res.status(400).json({ error: "All recipe fields are required" });
  }
  try {
    const result = await pool.query(
      "INSERT INTO mcc_recipes (name, ingredients, author_id, category_id, instructions) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [name, ingredients, author_id, category_id, instructions]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.constraint === "mcc_recipes_author_id_fkey" || err.constraint === "mcc_recipes_category_id_fkey") {
      return res.status(400).json({ error: "author_id or category_id must reference existing records" });
    }
    if (err.constraint === "mcc_recipes_name_key") {
      return res.status(409).json({ error: "Recipe name already exists" });
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

/*app.post("/login", async (req, res) => {
  const { name, password } = req.body;
  try {
    const result = await pool.query(
      "SELECT id, name from mcc_users WHERE name = $1 AND password = $2", [name, password]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Invalid username or password" });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});*/

app.put("/recipes/:id", async (req, res) => {
  const { id } = req.params;
  const { name, ingredients, author_id, category_id, instructions } = req.body;
  const recipeId = Number(id);
  if (!name || !ingredients || !author_id || !category_id || !instructions) {
    return res.status(400).json({ error: "All fields are required" });
  }
  if (!Number.isInteger(recipeId) || recipeId <= 0) {
    return res.status(400).json({ error: "ID must be a positive integer" });
  }
  try {
    const result = await pool.query(
      "UPDATE mcc_recipes SET name = $1, ingredients = $2, author_id = $3, category_id = $4, instructions = $5 WHERE id = $6 RETURNING *",
      [name, ingredients, author_id, category_id, instructions, recipeId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Recipe not found" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === "23503") {
      return res.status(400).json({ error: "author_id or category_id must reference existing records" });
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.delete("/recipes/:id", async (req, res) => {
  const { id } = req.params;
  const recipeId = Number(id);
  if (!Number.isInteger(recipeId) || recipeId <= 0) {
    return res.status(400).json({ error: "ID must be a positive integer" });
  }
  try {
    const result = await pool.query(
      "DELETE FROM mcc_recipes WHERE id = $1 RETURNING *", [recipeId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Recipe not found" });
    }
    res.json({ message: "Recipe deleted!", recipe: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`App is listening on port ${PORT}`);
});
