require('module-alias/register');
require('dotenv').config();
const fs = require('fs');
const https = require('https');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const reminderRoutes = require('./routes/reminderRoutes');

const app = express();
connectDB();

// Persist every Whitebooks E-Way Bill API call (request + response) for audit.
const EwayBillApiLog = require('@models/EwayBillApiLog');
const { setAuditLogger } = require('@utils/whitebooksEwayBillService');
setAuditLogger(async (entry) => {
  await EwayBillApiLog.create(entry);
});

require('./invoiceReminderCron');
require('./quotationReminderCron');
require('./recurringInvoicesCron');

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reminders', reminderRoutes);

app.get("/", (req, res) => {
  res.send("App works properly!");
});

if (process.env.NODE_ENV === 'production') {

  const options = {
    key: fs.readFileSync(__dirname + '/ssl.key'),
    cert: fs.readFileSync(__dirname + '/ssl.crt'),
  };
  // Start HTTPS server
  const PORT = process.env.PORT || 3001;
  https.createServer(options, app).listen(PORT, () => {
    console.log(`HTTPS Server running on port ${PORT}`);
  });

} else {

  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}