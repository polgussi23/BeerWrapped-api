import express from 'express';
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import beersRoutes from './routes/beers.routes.js';
import groupsRoutes from './routes/groups.routes.js';
import webRoutes from './routes/web.routes.js';
import versionRoutes from './routes/version.routes.js';
import notificacionRoutes from './routes/notification.routes.js';
import { runMigrations } from './config/migrate.js';
import { startMonthlyWrappedJob } from './jobs/monthlyWrapped.job.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3100;

app.use(express.json());

// Path absolut a la carpeta images (un nivell per sobre de src/)
app.use('/images', express.static(join(__dirname, '..', 'images')));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/beers', beersRoutes);
app.use('/api/groups', groupsRoutes);
app.use('/api/check-version', versionRoutes);
app.use('/api/notification/', notificacionRoutes);
app.use('/join', webRoutes)

app.get('/', (req, res) => {
  res.send('API està funcionant!');
});

// Sense les taules al dia no té sentit acceptar peticions
try {
  await runMigrations();
} catch (error) {
  console.error('No s\'ha pogut actualitzar la base de dades. L\'API no arrenca.', error);
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`Servidor escoltant al port ${PORT}`);
  startMonthlyWrappedJob();
});