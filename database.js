const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'events.db');
let readyResolve;
let readyReject;
const ready = new Promise((resolve, reject) => {
  readyResolve = resolve;
  readyReject = reject;
});

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    readyReject(err);
  } else {
    console.log('Connected to the SQLite database.');
    // Enable foreign keys at SQL engine level
    db.run('PRAGMA foreign_keys = ON', (err) => {
      if (err) {
        console.error('Failed to enable foreign keys:', err.message);
        readyReject(err);
        return;
      }

      // Initialize Schema
      initializeSchema().then(readyResolve).catch(readyReject);
    });
  }
});

// Promisified database operations
const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        reject(err);
      } else {
        resolve(this); // 'this' contains lastID and changes
      }
    });
  });
};

const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
};

const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
};

// Initializes the tables and upgrades the flat registrations table if present
async function initializeSchema() {
  try {
    // Check if registrations table exists and drop it if it is the old flat table schema
    const checkTable = await dbGet("SELECT name FROM sqlite_master WHERE type='table' AND name='registrations'");
    if (checkTable) {
      const columns = await dbAll("PRAGMA table_info(registrations)");
      const isOldTable = !columns.some(col => col.name === 'participant_id');
      if (isOldTable) {
        console.log('Detected old registrations table. Dropping to apply normalized schema...');
        await dbRun("DROP TABLE IF EXISTS registrations");
      }
    }

    // Create Participants Table
    await dbRun(`CREATE TABLE IF NOT EXISTS participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      contact_number TEXT NOT NULL
    )`);

    // Create Events Table
    await dbRun(`CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT UNIQUE NOT NULL,
      description TEXT,
      date TEXT NOT NULL,
      location TEXT NOT NULL,
      capacity INTEGER DEFAULT 50,
      status TEXT DEFAULT 'open' CHECK(status IN ('open', 'closed'))
    )`);

    const eventColumns = await dbAll("PRAGMA table_info(events)");
    if (!eventColumns.some(col => col.name === 'status')) {
      await dbRun("ALTER TABLE events ADD COLUMN status TEXT DEFAULT 'open' CHECK(status IN ('open', 'closed'))");
    }

    // Create Registrations Association Table
    await dbRun(`CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      participant_id INTEGER NOT NULL,
      event_id INTEGER NOT NULL,
      ticket_type TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
      UNIQUE(participant_id, event_id)
    )`);

    console.log('SQL relational schema active.');
    
    // Seed DB
    await seedDatabase();
  } catch (err) {
    console.error('Error initializing database schema:', err.message);
    throw err;
  }
}

// Auto-seeds mock entries if the database has no registration entries
async function seedDatabase() {
  try {
    const regCount = await dbGet("SELECT COUNT(*) as count FROM registrations");
    if (regCount.count === 0) {
      console.log('Database empty. Seeding initial mockup entries...');
      
      // Clear potential residual values to ensure clean links
      await dbRun("DELETE FROM participants");
      await dbRun("DELETE FROM events");
      
      // 1. Seed Events
      const eventsData = [
        ['AI Hackathon 2026', 'Develop next-generation AI agents in a 48-hour sprint.', '2026-08-15', 'Tech Hub Lab A', 50],
        ['Design Sprint Workshop', 'Learn UX research, user mapping, and high-fidelity prototyping.', '2026-09-02', 'Design Studio Room 4', 30],
        ['Web Dev Bootcamp', 'Full stack development bootcamp covering React, Node, and SQL.', '2026-10-10', 'Virtual Room Zoom-101', 100],
        ['CyberSecurity Forum', 'Discussion on modern threats, pen-testing, and encryption.', '2026-11-05', 'Main Conference Hall', 45]
      ];
      
      for (const evt of eventsData) {
        await dbRun(
          `INSERT INTO events (title, description, date, location, capacity) VALUES (?, ?, ?, ?, ?)`,
          evt
        );
      }
      
      // 2. Seed Participants
      const participantsData = [
        ['Alice Smith', 'alice@example.com', '9876543210'],
        ['Bob Jones', 'bob@example.com', '8765432109'],
        ['Charlie Brown', 'charlie@example.com', '7654321098'],
        ['Dana Scully', 'dscully@example.com', '5550199222'],
        ['Fox Mulder', 'fmulder@example.com', '5550199333']
      ];
      
      for (const part of participantsData) {
        await dbRun(
          `INSERT INTO participants (name, email, contact_number) VALUES (?, ?, ?)`,
          part
        );
      }
      
      // Retrieve IDs dynamically
      const dbEvents = await dbAll("SELECT id, title FROM events");
      const dbParts = await dbAll("SELECT id, email FROM participants");
      
      const getEventId = title => dbEvents.find(e => e.title === title).id;
      const getPartId = email => dbParts.find(p => p.email === email).id;
      
      // 3. Seed Registrations
      const regs = [
        [getPartId('alice@example.com'), getEventId('AI Hackathon 2026'), 'VIP'],
        [getPartId('bob@example.com'), getEventId('AI Hackathon 2026'), 'Standard'],
        [getPartId('charlie@example.com'), getEventId('Design Sprint Workshop'), 'Student'],
        [getPartId('alice@example.com'), getEventId('Web Dev Bootcamp'), 'Standard'],
        [getPartId('dscully@example.com'), getEventId('CyberSecurity Forum'), 'VIP'],
        [getPartId('fmulder@example.com'), getEventId('CyberSecurity Forum'), 'VIP']
      ];
      
      for (const reg of regs) {
        await dbRun(
          `INSERT INTO registrations (participant_id, event_id, ticket_type) VALUES (?, ?, ?)`,
          reg
        );
      }
      
      console.log('Database seeding complete. Loaded 6 initial registrations.');
    }
  } catch (err) {
    console.error('Failed to seed database:', err.message);
    throw err;
  }
}

module.exports = {
  ready,
  dbRun,
  dbAll,
  dbGet
};
