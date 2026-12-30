'use strict';

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : __dirname;
const DATA_FILE = path.join(DATA_DIR, 'tickets.json');

const STATUSES = ['Open', 'In Progress', 'Resolved'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const CATEGORIES = [
  'Security',
  'IT Support',
  'Hardware',
  'Software',
  'Network',
  'Facilities',
  'Other'
];

app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const sampleTickets = [
  {
    id: 'INC-1001',
    title: 'Suspicious sign-in attempt detected',
    category: 'Security',
    priority: 'Critical',
    status: 'In Progress',
    createdAt: '2026-12-28T08:42:00.000Z',
    updatedAt: '2026-12-29T10:15:00.000Z'
  },
  {
    id: 'INC-1002',
    title: 'Laptop frequently disconnects from Wi-Fi',
    category: 'Network',
    priority: 'High',
    status: 'Open',
    createdAt: '2026-12-29T06:20:00.000Z',
    updatedAt: '2026-12-29T06:20:00.000Z'
  },
  {
    id: 'INC-1003',
    title: 'Request access to project workspace',
    category: 'IT Support',
    priority: 'Medium',
    status: 'Resolved',
    createdAt: '2026-12-26T12:05:00.000Z',
    updatedAt: '2026-12-27T09:30:00.000Z'
  }
];

// Serialize writes and replace the file atomically to reduce corruption risk.
let writeQueue = Promise.resolve();

function persistTickets(tickets) {
  const snapshot = JSON.stringify(tickets, null, 2);
  writeQueue = writeQueue.then(async () => {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const tempFile = `${DATA_FILE}.tmp`;
    await fs.promises.writeFile(tempFile, snapshot, 'utf8');
    await fs.promises.rename(tempFile, DATA_FILE);
  });
  return writeQueue;
}

async function loadTickets() {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.promises.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Ticket data must be a JSON array.');
    }
    return parsed;
  } catch (error) {
    if (error.code === 'ENOENT') {
      await persistTickets(sampleTickets);
      return [...sampleTickets];
    }
    throw error;
  }
}

let tickets = [];

function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateEnum(value, allowed, field) {
  if (!allowed.includes(value)) {
    return `${field} must be one of: ${allowed.join(', ')}.`;
  }
  return null;
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/tickets', (req, res) => {
  const status = cleanString(req.query.status);
  const search = cleanString(req.query.search).toLowerCase();

  if (status && status !== 'All' && !STATUSES.includes(status)) {
    return sendError(res, 400, `status must be one of: All, ${STATUSES.join(', ')}.`);
  }

  let result = [...tickets];
  if (status && status !== 'All') {
    result = result.filter(ticket => ticket.status === status);
  }
  if (search) {
    result = result.filter(ticket =>
      [ticket.id, ticket.title, ticket.category, ticket.priority, ticket.status]
        .some(value => String(value || '').toLowerCase().includes(search))
    );
  }

  result.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.json(result);
});

app.post('/api/tickets', async (req, res, next) => {
  try {
    const title = cleanString(req.body?.title);
    if (!title) return sendError(res, 400, 'A non-empty title is required.');
    if (title.length > 160) return sendError(res, 400, 'Title must be 160 characters or fewer.');

    const category = cleanString(req.body.category) || 'Security';
    const priority = cleanString(req.body.priority) || 'Medium';
    const status = cleanString(req.body.status) || 'Open';

    const categoryError = validateEnum(category, CATEGORIES, 'category');
    const priorityError = validateEnum(priority, PRIORITIES, 'priority');
    const statusError = validateEnum(status, STATUSES, 'status');
    if (categoryError || priorityError || statusError) {
      return sendError(res, 400, categoryError || priorityError || statusError);
    }

    const now = new Date().toISOString();
    const ticket = {
      id: `INC-${randomUUID().slice(0, 8).toUpperCase()}`,
      title,
      category,
      priority,
      status,
      createdAt: now,
      updatedAt: now
    };

    tickets.push(ticket);
    await persistTickets(tickets);
    res.status(201).json(ticket);
  } catch (error) {
    next(error);
  }
});

app.patch('/api/tickets/:id', async (req, res, next) => {
  try {
    const ticket = tickets.find(item => item.id === req.params.id);
    if (!ticket) return sendError(res, 404, 'Ticket not found.');

    const allowedFields = ['title', 'category', 'priority', 'status'];
    const keys = Object.keys(req.body || {});
    if (keys.length === 0 || keys.some(key => !allowedFields.includes(key))) {
      return sendError(res, 400, `Provide one or more supported fields: ${allowedFields.join(', ')}.`);
    }

    const updates = {};
    if (Object.hasOwn(req.body, 'title')) {
      updates.title = cleanString(req.body.title);
      if (!updates.title) return sendError(res, 400, 'Title cannot be empty.');
      if (updates.title.length > 160) return sendError(res, 400, 'Title must be 160 characters or fewer.');
    }
    if (Object.hasOwn(req.body, 'category')) {
      updates.category = cleanString(req.body.category);
      const error = validateEnum(updates.category, CATEGORIES, 'category');
      if (error) return sendError(res, 400, error);
    }
    if (Object.hasOwn(req.body, 'priority')) {
      updates.priority = cleanString(req.body.priority);
      const error = validateEnum(updates.priority, PRIORITIES, 'priority');
      if (error) return sendError(res, 400, error);
    }
    if (Object.hasOwn(req.body, 'status')) {
      updates.status = cleanString(req.body.status);
      const error = validateEnum(updates.status, STATUSES, 'status');
      if (error) return sendError(res, 400, error);
    }

    Object.assign(ticket, updates, { updatedAt: new Date().toISOString() });
    await persistTickets(tickets);
    res.json(ticket);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/tickets/:id', async (req, res, next) => {
  try {
    const index = tickets.findIndex(item => item.id === req.params.id);
    if (index === -1) return sendError(res, 404, 'Ticket not found.');
    const [deleted] = tickets.splice(index, 1);
    await persistTickets(tickets);
    res.json({ message: 'Ticket deleted.', ticket: deleted });
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return sendError(res, 400, 'Request body contains invalid JSON.');
  }
  console.error(error);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

loadTickets()
  .then(initialTickets => {
    tickets = initialTickets;
    app.listen(PORT, () => {
      console.log(`Smart Incident & Support Ticket Portal running on port ${PORT}`);
      console.log(`Ticket store: ${DATA_FILE}`);
    });
  })
  .catch(error => {
    console.error('Unable to initialize ticket storage:', error);
    process.exit(1);
  });
