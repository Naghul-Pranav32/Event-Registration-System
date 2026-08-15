const express = require('express');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Helpers to escape CSV fields
function escapeCSV(str) {
  if (str === null || str === undefined) return '';
  const stringified = String(str);
  if (stringified.includes(',') || stringified.includes('"') || stringified.includes('\n')) {
    return `"${stringified.replace(/"/g, '""')}"`;
  }
  return stringified;
}

function normalizeRegistrationPayload(body) {
  return {
    participant_name: String(body.participant_name || '').trim(),
    participant_email: String(body.participant_email || '').trim().toLowerCase(),
    contact_number: String(body.contact_number || '').trim(),
    event_name: String(body.event_name || '').trim(),
    event_date: String(body.event_date || '').trim(),
    event_location: String(body.event_location || '').trim(),
    event_capacity: Number.parseInt(body.event_capacity, 10),
    ticket_type: String(body.ticket_type || '').trim()
  };
}

function validateRegistrationPayload(payload) {
  const requiredFields = [
    'participant_name',
    'participant_email',
    'contact_number',
    'event_name',
    'event_date',
    'event_location',
    'ticket_type'
  ];

  if (requiredFields.some(field => !payload[field])) {
    return 'All fields are required.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.participant_email)) {
    return 'Please enter a valid email address.';
  }

  const contactDigits = payload.contact_number.replace(/\D/g, '');
  if (contactDigits.length < 7 || contactDigits.length > 15) {
    return 'Please enter a valid contact number with 7 to 15 digits.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.event_date) || Number.isNaN(Date.parse(`${payload.event_date}T00:00:00Z`))) {
    return 'Please enter a valid event date.';
  }

  if (!Number.isInteger(payload.event_capacity) || payload.event_capacity < 1 || payload.event_capacity > 10000) {
    return 'Please enter an event capacity between 1 and 10000.';
  }

  if (!['Standard', 'VIP', 'Student'].includes(payload.ticket_type)) {
    return 'Please select a valid ticket type.';
  }

  return null;
}

function normalizeEventStatus(status) {
  const normalized = String(status || '').trim().toLowerCase();
  return ['open', 'closed'].includes(normalized) ? normalized : null;
}

function normalizeEventPayload(body) {
  return {
    title: String(body.event_name || body.title || '').trim(),
    date: String(body.event_date || body.date || '').trim(),
    location: String(body.event_location || body.location || '').trim(),
    capacity: Number.parseInt(body.event_capacity || body.capacity, 10),
    description: String(body.description || '').trim(),
    status: normalizeEventStatus(body.event_status || body.status) || 'open'
  };
}

function validateEventPayload(payload) {
  if (!payload.title || !payload.date || !payload.location) {
    return 'Event Title, Date, and Location are required.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.date) || Number.isNaN(Date.parse(`${payload.date}T00:00:00Z`))) {
    return 'Please enter a valid event date.';
  }
  if (!Number.isInteger(payload.capacity) || payload.capacity < 1 || payload.capacity > 10000) {
    return 'Please enter an event capacity between 1 and 10000.';
  }
  return null;
}

async function getRegistrationById(id) {
  return db.dbGet(`
    SELECT 
      r.id as id,
      p.name as participant_name,
      p.email as participant_email,
      p.contact_number as contact_number,
      e.title as event_name,
      e.date as event_date,
      e.location as event_location,
      e.capacity as event_capacity,
      e.status as event_status,
      r.ticket_type as ticket_type,
      r.created_at as created_at
    FROM registrations r
    JOIN participants p ON r.participant_id = p.id
    JOIN events e ON r.event_id = e.id
    WHERE r.id = ?
  `, [id]);
}

async function getOrCreateParticipant(payload, currentParticipantId = null) {
  const participant = await db.dbGet('SELECT id FROM participants WHERE email = ?', [payload.participant_email]);

  if (participant) {
    if (!currentParticipantId || participant.id === currentParticipantId) {
      await db.dbRun('UPDATE participants SET name = ?, contact_number = ? WHERE id = ?', [
        payload.participant_name,
        payload.contact_number,
        participant.id
      ]);
    }

    return participant.id;
  }

  const result = await db.dbRun(
    'INSERT INTO participants (name, email, contact_number) VALUES (?, ?, ?)',
    [payload.participant_name, payload.participant_email, payload.contact_number]
  );

  return result.lastID;
}

async function getOrCreateEvent(payload, currentEventId = null) {
  const event = await db.dbGet('SELECT id, capacity, status FROM events WHERE title = ?', [payload.event_name]);

  if (event) {
    let eventCapacity = event.capacity;

    if (currentEventId && event.id === currentEventId) {
      const usage = await db.dbGet('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?', [event.id]);
      if ((usage.count || 0) <= 1) {
        await db.dbRun('UPDATE events SET date = ?, location = ?, capacity = ? WHERE id = ?', [
          payload.event_date,
          payload.event_location,
          payload.event_capacity,
          event.id
        ]);
        eventCapacity = payload.event_capacity;
      }
    }

    return {
      eventId: event.id,
      eventCapacity,
      eventStatus: event.status
    };
  }

  const result = await db.dbRun(
    'INSERT INTO events (title, date, location, capacity, status) VALUES (?, ?, ?, ?, ?)',
    [payload.event_name, payload.event_date, payload.event_location, payload.event_capacity, 'open']
  );

  return {
    eventId: result.lastID,
    eventCapacity: payload.event_capacity,
    eventStatus: 'open'
  };
}

// --------------------------------------------------------------------------
// API: EXPORT REGISTRATIONS AS CSV
// --------------------------------------------------------------------------
app.get('/api/registrations/export', async (req, res) => {
  try {
    const query = `
      SELECT 
        r.id as id,
        p.name as participant_name,
        p.email as participant_email,
        p.contact_number as contact_number,
        e.title as event_name,
        e.date as event_date,
        e.location as event_location,
        e.capacity as event_capacity,
        e.status as event_status,
        r.ticket_type as ticket_type,
        r.created_at as created_at
      FROM registrations r
      JOIN participants p ON r.participant_id = p.id
      JOIN events e ON r.event_id = e.id
      ORDER BY r.created_at DESC
    `;
    const rows = await db.dbAll(query);

    let csvContent = "Registration ID,Participant Name,Email,Contact Number,Event Name,Event Date,Event Location,Event Capacity,Event Status,Ticket Type,Registration Date\n";
    
    rows.forEach(row => {
      csvContent += [
        row.id,
        escapeCSV(row.participant_name),
        escapeCSV(row.participant_email),
        escapeCSV(row.contact_number),
        escapeCSV(row.event_name),
        escapeCSV(row.event_date),
        escapeCSV(row.event_location),
        escapeCSV(row.event_capacity),
        escapeCSV(row.event_status),
        escapeCSV(row.ticket_type),
        escapeCSV(row.created_at)
      ].join(',') + '\n';
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="event_registrations.csv"');
    res.send(csvContent);
  } catch (error) {
    console.error('Failed to export CSV:', error);
    res.status(500).json({ error: 'Internal Server Error exporting CSV.' });
  }
});

// --------------------------------------------------------------------------
// API: METRICS STATS
// --------------------------------------------------------------------------
app.get('/api/stats', async (req, res) => {
  try {
    const totalRow = await db.dbGet('SELECT COUNT(*) as total FROM registrations');
    const eventsRow = await db.dbGet('SELECT COUNT(*) as events FROM events');
    const todayRow = await db.dbGet(
      "SELECT COUNT(*) as today FROM registrations WHERE date(created_at, 'localtime') = date('now', 'localtime')"
    );

    res.json({
      total: totalRow.total || 0,
      events: eventsRow.events || 0,
      today: todayRow.today || 0
    });
  } catch (error) {
    console.error('Failed to fetch stats:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// --------------------------------------------------------------------------
// API: READ EVENTS SUMMARY
// --------------------------------------------------------------------------
app.get('/api/events', async (req, res) => {
  try {
    const events = await db.dbAll(`
      SELECT
        e.id as id,
        e.title as event_name,
        e.date as event_date,
        e.location as event_location,
        e.capacity as event_capacity,
        e.status as event_status,
        e.description as description,
        COUNT(r.id) as registered_count
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      GROUP BY e.id
      ORDER BY e.date ASC, e.title ASC
    `);

    res.json(events);
  } catch (error) {
    console.error('Failed to fetch events:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// --------------------------------------------------------------------------
// API: UPDATE EVENT STATUS
// --------------------------------------------------------------------------
app.patch('/api/events/:id/status', async (req, res) => {
  const { id } = req.params;
  const status = normalizeEventStatus(req.body.status);

  if (!status) {
    return res.status(400).json({ error: 'Event status must be open or closed.' });
  }

  try {
    const event = await db.dbGet('SELECT id FROM events WHERE id = ?', [id]);
    if (!event) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    await db.dbRun('UPDATE events SET status = ? WHERE id = ?', [status, id]);

    const updatedEvent = await db.dbGet(`
      SELECT
        e.id as id,
        e.title as event_name,
        e.date as event_date,
        e.location as event_location,
        e.capacity as event_capacity,
        e.status as event_status,
        COUNT(r.id) as registered_count
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      WHERE e.id = ?
      GROUP BY e.id
    `, [id]);

    res.json(updatedEvent);
  } catch (error) {
    console.error('Failed to update event status:', error);
    res.status(500).json({ error: 'Failed to update event status.' });
  }
});

// --------------------------------------------------------------------------
// API: CREATE EVENT EXPLICITLY
// --------------------------------------------------------------------------
app.post('/api/events', async (req, res) => {
  const payload = normalizeEventPayload(req.body);
  const validationError = validateEventPayload(payload);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const existing = await db.dbGet('SELECT id FROM events WHERE title = ?', [payload.title]);
    if (existing) {
      return res.status(400).json({ error: `An event with the title "${payload.title}" already exists.` });
    }

    const result = await db.dbRun(
      'INSERT INTO events (title, date, location, capacity, description, status) VALUES (?, ?, ?, ?, ?, ?)',
      [payload.title, payload.date, payload.location, payload.capacity, payload.description, payload.status]
    );

    const newEvent = await db.dbGet(`
      SELECT
        e.id as id,
        e.title as event_name,
        e.date as event_date,
        e.location as event_location,
        e.capacity as event_capacity,
        e.status as event_status,
        e.description as description,
        0 as registered_count
      FROM events e
      WHERE e.id = ?
    `, [result.lastID]);

    res.status(201).json(newEvent);
  } catch (error) {
    console.error('Failed to create event:', error);
    res.status(500).json({ error: 'Database execution failed: ' + error.message });
  }
});

// --------------------------------------------------------------------------
// API: UPDATE EVENT EXPLICITLY
// --------------------------------------------------------------------------
app.put('/api/events/:id', async (req, res) => {
  const { id } = req.params;
  const payload = normalizeEventPayload(req.body);
  const validationError = validateEventPayload(payload);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const event = await db.dbGet('SELECT id FROM events WHERE id = ?', [id]);
    if (!event) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const titleCheck = await db.dbGet('SELECT id FROM events WHERE title = ? AND id != ?', [payload.title, id]);
    if (titleCheck) {
      return res.status(400).json({ error: `Another event with the title "${payload.title}" already exists.` });
    }

    const countRow = await db.dbGet('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?', [id]);
    const registeredCount = countRow.count || 0;
    if (payload.capacity < registeredCount) {
      return res.status(400).json({
        error: `Cannot reduce capacity to ${payload.capacity}: ${registeredCount} participants are already registered.`
      });
    }

    await db.dbRun(
      'UPDATE events SET title = ?, date = ?, location = ?, capacity = ?, description = ?, status = ? WHERE id = ?',
      [payload.title, payload.date, payload.location, payload.capacity, payload.description, payload.status, id]
    );

    const updatedEvent = await db.dbGet(`
      SELECT
        e.id as id,
        e.title as event_name,
        e.date as event_date,
        e.location as event_location,
        e.capacity as event_capacity,
        e.status as event_status,
        e.description as description,
        COUNT(r.id) as registered_count
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      WHERE e.id = ?
      GROUP BY e.id
    `, [id]);

    res.json(updatedEvent);
  } catch (error) {
    console.error('Failed to update event:', error);
    res.status(500).json({ error: 'Database execution failed: ' + error.message });
  }
});

// --------------------------------------------------------------------------
// API: DELETE EVENT (CASCADES REGISTRATIONS)
// --------------------------------------------------------------------------
app.delete('/api/events/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const event = await db.dbGet('SELECT id FROM events WHERE id = ?', [id]);
    if (!event) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    await db.dbRun('DELETE FROM events WHERE id = ?', [id]);
    res.json({ message: 'Event and associated registrations deleted successfully.', id });
  } catch (error) {
    console.error('Failed to delete event:', error);
    res.status(500).json({ error: 'Failed to delete event from database.' });
  }
});

// --------------------------------------------------------------------------
// API: READ REGISTRATIONS (JOINED)
// --------------------------------------------------------------------------
app.get('/api/registrations', async (req, res) => {
  try {
    const search = req.query.search || '';
    const ticketType = req.query.ticket_type || '';
    
    let query = `
      SELECT 
        r.id as id,
        p.name as participant_name,
        p.email as participant_email,
        p.contact_number as contact_number,
        e.title as event_name,
        e.date as event_date,
        e.location as event_location,
        e.capacity as event_capacity,
        e.status as event_status,
        r.ticket_type as ticket_type,
        r.created_at as created_at
      FROM registrations r
      JOIN participants p ON r.participant_id = p.id
      JOIN events e ON r.event_id = e.id
    `;
    let conditions = [];
    let params = [];

    if (search.trim() !== '') {
      conditions.push(`(p.name LIKE ? OR p.email LIKE ? OR e.title LIKE ? OR p.contact_number LIKE ?)`);
      const searchParam = `%${search}%`;
      params.push(searchParam, searchParam, searchParam, searchParam);
    }

    if (ticketType.trim() !== '') {
      conditions.push(`r.ticket_type = ?`);
      params.push(ticketType);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY r.created_at DESC';

    const registrations = await db.dbAll(query, params);
    res.json(registrations);
  } catch (error) {
    console.error('Failed to fetch registrations:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// --------------------------------------------------------------------------
// API: CREATE REGISTRATION (TRANSACTION WITH VALIDATION)
// --------------------------------------------------------------------------
app.post('/api/registrations', async (req, res) => {
  const payload = normalizeRegistrationPayload(req.body);
  const validationError = validateRegistrationPayload(payload);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    await db.dbRun('BEGIN IMMEDIATE TRANSACTION');

    const participantId = await getOrCreateParticipant(payload);
    const { eventId, eventCapacity, eventStatus } = await getOrCreateEvent(payload);

    if (eventStatus === 'closed') {
      await db.dbRun('ROLLBACK');
      return res.status(400).json({ error: `Event Closed: "${payload.event_name}" is not accepting registrations.` });
    }

    // 3. Double-Booking Constraint Check
    const doubleBookingCheck = await db.dbGet(
      'SELECT id FROM registrations WHERE participant_id = ? AND event_id = ?',
      [participantId, eventId]
    );
    if (doubleBookingCheck) {
      await db.dbRun('ROLLBACK');
      return res.status(400).json({ error: `Double-booking detected: You are already registered for the event "${payload.event_name}".` });
    }

    // 4. Capacity Constraints Verification
    const countRow = await db.dbGet('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?', [eventId]);
    const currentRegistrationCount = countRow.count || 0;
    if (currentRegistrationCount >= eventCapacity) {
      await db.dbRun('ROLLBACK');
      return res.status(400).json({ error: `Event Capacity Limit reached: "${payload.event_name}" is fully booked (Limit: ${eventCapacity}).` });
    }

    // 5. Insert Registration Record
    const regResult = await db.dbRun(
      'INSERT INTO registrations (participant_id, event_id, ticket_type) VALUES (?, ?, ?)',
      [participantId, eventId, payload.ticket_type]
    );

    await db.dbRun('COMMIT');

    const newRecord = await getRegistrationById(regResult.lastID);

    res.status(201).json(newRecord);
  } catch (error) {
    try {
      await db.dbRun('ROLLBACK');
    } catch (rollbackError) {
      if (!rollbackError.message.includes('no transaction is active')) {
        console.error('Failed to roll back create registration:', rollbackError);
      }
    }
    console.error('Failed to create registration:', error);
    if (error.message.includes('UNIQUE constraint failed: registrations.participant_id, registrations.event_id')) {
      return res.status(400).json({ error: `Double-booking detected: You are already registered for the event "${payload.event_name}".` });
    }
    res.status(500).json({ error: 'Database execution failed: ' + error.message });
  }
});

// --------------------------------------------------------------------------
// API: UPDATE REGISTRATION (RELATIONAL TABLES MODIFICATION)
// --------------------------------------------------------------------------
app.put('/api/registrations/:id', async (req, res) => {
  const { id } = req.params;
  const payload = normalizeRegistrationPayload(req.body);
  const validationError = validateRegistrationPayload(payload);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    await db.dbRun('BEGIN IMMEDIATE TRANSACTION');

    // Check if registration exists
    const registration = await db.dbGet('SELECT participant_id, event_id FROM registrations WHERE id = ?', [id]);
    if (!registration) {
      await db.dbRun('ROLLBACK');
      return res.status(404).json({ error: 'Registration record not found.' });
    }

    const participantId = await getOrCreateParticipant(payload, registration.participant_id);
    const { eventId, eventCapacity, eventStatus } = await getOrCreateEvent(payload, registration.event_id);

    if (eventStatus === 'closed' && eventId !== registration.event_id) {
      await db.dbRun('ROLLBACK');
      return res.status(400).json({ error: `Event Closed: "${payload.event_name}" is not accepting registrations.` });
    }

    const countRow = await db.dbGet(
      'SELECT COUNT(*) as count FROM registrations WHERE event_id = ? AND id != ?',
      [eventId, id]
    );
    const currentRegistrationCount = countRow.count || 0;
    if (currentRegistrationCount >= eventCapacity) {
      await db.dbRun('ROLLBACK');
      return res.status(400).json({ error: `Event Capacity Limit reached: "${payload.event_name}" is fully booked (Limit: ${eventCapacity}).` });
    }

    const doubleBookingCheck = await db.dbGet(
      'SELECT id FROM registrations WHERE participant_id = ? AND event_id = ? AND id != ?',
      [participantId, eventId, id]
    );
    if (doubleBookingCheck) {
      await db.dbRun('ROLLBACK');
      return res.status(400).json({ error: `Double-booking detected: You are already registered for the event "${payload.event_name}".` });
    }

    // Update Registration Fields
    await db.dbRun(
      'UPDATE registrations SET participant_id = ?, event_id = ?, ticket_type = ? WHERE id = ?',
      [participantId, eventId, payload.ticket_type, id]
    );

    await db.dbRun('COMMIT');

    const updatedRecord = await getRegistrationById(id);

    res.json(updatedRecord);
  } catch (error) {
    try {
      await db.dbRun('ROLLBACK');
    } catch (rollbackError) {
      if (!rollbackError.message.includes('no transaction is active')) {
        console.error('Failed to roll back update registration:', rollbackError);
      }
    }
    console.error('Failed to update registration:', error);
    // Capture email unique violations or database schema failures
    if (error.message.includes('UNIQUE constraint failed: participants.email')) {
      return res.status(400).json({ error: 'An entry already exists with that email address.' });
    }
    res.status(500).json({ error: 'Database execution failed: ' + error.message });
  }
});

// --------------------------------------------------------------------------
// API: DELETE REGISTRATION
// --------------------------------------------------------------------------
app.delete('/api/registrations/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const record = await db.dbGet('SELECT id FROM registrations WHERE id = ?', [id]);
    if (!record) {
      return res.status(404).json({ error: 'Registration record not found.' });
    }

    await db.dbRun('DELETE FROM registrations WHERE id = ?', [id]);
    res.json({ message: 'Registration record deleted successfully.', id });
  } catch (error) {
    console.error('Failed to delete registration:', error);
    res.status(500).json({ error: 'Failed to delete record from database.' });
  }
});

// Start Server after database schema and seed data are ready.
db.ready
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server is running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Server startup failed because the database is not ready:', error.message);
    process.exit(1);
  });
