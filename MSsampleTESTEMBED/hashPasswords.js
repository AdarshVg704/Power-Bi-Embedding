const bcrypt = require("bcrypt");
const { Pool } = require("pg");
require("dotenv").config();

console.log("🔍 Checking DB Connection Details...");
console.log("DB User:", process.env.DB_USER);
console.log("DB Host:", process.env.DB_HOST);
console.log("DB Name:", process.env.DB_NAME);
console.log("DB Port:", process.env.DB_PORT);
console.log("DB Password Type:", typeof process.env.DB_PASSWORD);

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: String(process.env.DB_PASSWORD),
  port: process.env.DB_PORT || 5432,
});

async function alterTableAndSeedSuperAdmin() {
  try {
    // Alter table: Add the "role" column if it does not already exist
    await pool.query(`
      ALTER TABLE master_data.users 
      ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user'
    `);
    console.log("✅ 'role' column ensured in master_data.users table.");

    // Check if the super admin already exists
    const result = await pool.query(
      "SELECT * FROM master_data.users WHERE username = $1",
      ["superadmin"]
    );

    if (result.rows.length > 0) {
      console.log("⏩ Super admin already exists. Skipping seeding.");
    } else {
      // Define the plain text password for the super admin account
      // Make sure to replace this with a strong, secure password.
      const plainTextPassword = "SuperAdmin@123";
      const hashedPassword = await bcrypt.hash(plainTextPassword, 10);
      await pool.query(
        "INSERT INTO master_data.users (username, password, role) VALUES ($1, $2, $3)",
        ["superadmin", hashedPassword, "super_admin"]
      );
      console.log("✅ Super admin account seeded successfully.");
    }
  } catch (error) {
    console.error("❌ Error in altering table and seeding super admin:", error);
  }
}

async function hashExistingPasswords() {
  try {
    console.log("🔄 Fetching users from the database...");
    // Fetch all users' passwords
    const users = await pool.query("SELECT username, password FROM master_data.users");

    for (let user of users.rows) {
      const storedPassword = user.password;

      // Check if the password is valid
      if (!storedPassword) {
        console.warn(`⚠️ Skipping user ${user.username}: Password is NULL or empty.`);
        continue;
      }

      // Check if the password is already hashed (bcrypt hashes typically start with "$2b$")
      if (!storedPassword.startsWith("$2b$")) {
        console.log(`🔒 Hashing password for user: ${user.username}`);
        // Hash the password
        const hashedPassword = await bcrypt.hash(storedPassword, 10);
        // Update the password in the database
        await pool.query("UPDATE master_data.users SET password = $1 WHERE username = $2", [
          hashedPassword,
          user.username,
        ]);
        console.log(`✅ Password updated for user: ${user.username}`);
      } else {
        console.log(`⏩ Skipping user: ${user.username}, password already hashed.`);
      }
    }
    console.log("🎉 All passwords updated successfully!");
  } catch (error) {
    console.error("❌ Error updating passwords:", error);
  }
}

async function main() {
  await alterTableAndSeedSuperAdmin();
  await hashExistingPasswords();
  pool.end();
}

main();
