const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db');
const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const workoutRoutes = require('./routes/workouts');
const dietRoutes = require('./routes/diet');
const chatRoutes = require('./routes/chat');
const coachRoutes = require('./routes/coach');
const socialRoutes = require('./routes/social');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve built React frontend first, then root assets (/icons, /docs)
const distDir = path.resolve(__dirname, '../../frontend/dist');
const rootDir = path.resolve(__dirname, '../../');
app.use(express.static(distDir));
app.use('/icons', express.static(path.join(rootDir, 'icons')));
app.use('/docs', express.static(path.join(rootDir, 'docs')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/workouts', workoutRoutes);
app.use('/api/diet', dietRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/coach', coachRoutes);
app.use('/api/social', socialRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// SPA fallback for React frontend routes
app.get(/^\/(?!api\/|icons\/|docs\/).*/, (req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

// Start Server after DB init
initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Peak-Forge Server running on http://localhost:${PORT}`);
      console.log(`Frontend accessible at: http://localhost:${PORT}/`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
  });
