const express = require('express');
const bodyParser = require('body-parser');
const cron = require('node-cron');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 7783;

// Data file paths
const DATA_DIR = path.join(__dirname, 'data');
const GAMES_FILE = path.join(DATA_DIR, 'games.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// In-memory storage (will be loaded from files)
let games = [];
let activeGameId = null;
let settings = {
    colors: {
        daily: {
            positive: '#00ff88',
            negative: '#ff4757'
        },
        weekly: {
            positive: '#00ff88',
            negative: '#ff4757'
        }
    }
};

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Data persistence functions
function saveGames() {
    try {
        fs.writeFileSync(GAMES_FILE, JSON.stringify(games, null, 2));
    } catch (error) {
        console.error('Error saving games:', error);
    }
}

function loadGames() {
    try {
        if (fs.existsSync(GAMES_FILE)) {
            const data = fs.readFileSync(GAMES_FILE, 'utf8');
            games = JSON.parse(data);
            console.log(`Loaded ${games.length} games from storage`);
        }
    } catch (error) {
        console.error('Error loading games:', error);
        games = [];
    }
}

function saveSettings() {
    try {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
    } catch (error) {
        console.error('Error saving settings:', error);
    }
}

function loadSettings() {
    try {
        if (fs.existsSync(SETTINGS_FILE)) {
            const data = fs.readFileSync(SETTINGS_FILE, 'utf8');
            settings = JSON.parse(data);
            console.log('Loaded settings from storage');
        }
    } catch (error) {
        console.error('Error loading settings:', error);
        // Keep default settings if loading fails
    }
}

function saveState() {
    try {
        const state = { activeGameId };
        fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    } catch (error) {
        console.error('Error saving state:', error);
    }
}

function loadState() {
    try {
        if (fs.existsSync(STATE_FILE)) {
            const data = fs.readFileSync(STATE_FILE, 'utf8');
            const state = JSON.parse(data);
            activeGameId = state.activeGameId;
            if (activeGameId) {
                console.log(`Restored active game: ${activeGameId}`);
            }
        }
    } catch (error) {
        console.error('Error loading state:', error);
        activeGameId = null;
    }
}

// Load data on startup
loadGames();
loadSettings();
loadState();

// Helper function to find game by ID or slug
function findGame(identifier) {
    return games.find(game => game.id === identifier || game.slug === identifier);
}

// Helper function to get active game
function getActiveGame() {
    return games.find(game => game.id === activeGameId);
}

// Routes

// Dashboard route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// Settings route
app.get('/settings', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'settings.html'));
});

// API Routes

// Get all games
app.get('/api/games', (req, res) => {
    res.json({
        games,
        activeGameId
    });
});

// Add new game
app.post('/api/games', (req, res) => {
    const { name, slug } = req.body;
    
    if (!name || !slug) {
        return res.status(400).json({ error: 'Name and slug are required' });
    }
    
    // Check if slug already exists
    if (games.find(game => game.slug === slug)) {
        return res.status(400).json({ error: 'Slug already exists' });
    }
    
    const newGame = {
        id: uuidv4(),
        name,
        slug,
        dailyScore: 0,
        weeklyScore: 0,
        createdAt: new Date().toISOString()
    };
    
    games.push(newGame);
    
    // Set as active if it's the first game
    if (games.length === 1) {
        activeGameId = newGame.id;
        saveState();
    }
    
    saveGames();
    res.json(newGame);
});

// Delete game
app.delete('/api/games/:id', (req, res) => {
    const gameIndex = games.findIndex(game => game.id === req.params.id);
    
    if (gameIndex === -1) {
        return res.status(404).json({ error: 'Game not found' });
    }
    
    const deletedGame = games.splice(gameIndex, 1)[0];
    
    // If deleted game was active, set new active game
    if (activeGameId === deletedGame.id) {
        activeGameId = games.length > 0 ? games[0].id : null;
        saveState();
    }
    
    saveGames();
    res.json({ message: 'Game deleted successfully' });
});

// Webhook Routes

// Activate Game Webhook (GET and POST)
app.get('/webhook/activate/:identifier', (req, res) => {
    const game = findGame(req.params.identifier);
    
    if (!game) {
        return res.status(404).json({ error: 'Game not found' });
    }
    
    activeGameId = game.id;
    saveState();
    res.json({ message: `Game '${game.name}' activated`, activeGame: game });
});

app.post('/webhook/activate', (req, res) => {
    const { gameId, slug } = req.body;
    const identifier = gameId || slug;
    
    if (!identifier) {
        return res.status(400).json({ error: 'gameId or slug is required' });
    }
    
    const game = findGame(identifier);
    
    if (!game) {
        return res.status(404).json({ error: 'Game not found' });
    }
    
    activeGameId = game.id;
    saveState();
    res.json({ message: `Game '${game.name}' activated`, activeGame: game });
});

// Score Update Webhook (GET and POST)
app.get('/webhook/score/:score', (req, res) => {
    const activeGame = getActiveGame();
    
    if (!activeGame) {
        return res.status(400).json({ error: 'No active game set' });
    }
    
    const scoreChange = parseInt(req.params.score);
    
    if (isNaN(scoreChange)) {
        return res.status(400).json({ error: 'Invalid score format. Use +number or -number' });
    }
    
    activeGame.dailyScore += scoreChange;
    saveGames();
    
    res.json({ 
        message: `Score updated by ${scoreChange > 0 ? '+' : ''}${scoreChange}`,
        game: activeGame
    });
});

app.post('/webhook/score', (req, res) => {
    const { score } = req.body;
    const activeGame = getActiveGame();
    
    if (!activeGame) {
        return res.status(400).json({ error: 'No active game set' });
    }
    
    const scoreChange = parseInt(score);
    
    if (isNaN(scoreChange)) {
        return res.status(400).json({ error: 'Invalid score format. Use +number or -number' });
    }
    
    activeGame.dailyScore += scoreChange;
    saveGames();
    
    res.json({ 
        message: `Score updated by ${scoreChange > 0 ? '+' : ''}${scoreChange}`,
        game: activeGame
    });
});

// Daily-to-Weekly Transfer Webhook (GET and POST)
app.get('/webhook/transfer', (req, res) => {
    const activeGame = getActiveGame();
    
    if (!activeGame) {
        return res.status(400).json({ error: 'No active game set' });
    }
    
    activeGame.weeklyScore += activeGame.dailyScore;
    const transferredScore = activeGame.dailyScore;
    activeGame.dailyScore = 0;
    saveGames();
    
    res.json({ 
        message: `Transferred ${transferredScore > 0 ? '+' : ''}${transferredScore} to weekly score`,
        game: activeGame
    });
});

app.post('/webhook/transfer', (req, res) => {
    const activeGame = getActiveGame();
    
    if (!activeGame) {
        return res.status(400).json({ error: 'No active game set' });
    }
    
    activeGame.weeklyScore += activeGame.dailyScore;
    const transferredScore = activeGame.dailyScore;
    activeGame.dailyScore = 0;
    saveGames();
    
    res.json({ 
        message: `Transferred ${transferredScore > 0 ? '+' : ''}${transferredScore} to weekly score`,
        game: activeGame
    });
});

// Reset All Scores Webhook (GET and POST)
app.get('/webhook/reset', (req, res) => {
    games.forEach(game => {
        game.dailyScore = 0;
        game.weeklyScore = 0;
    });
    saveGames();
    
    res.json({ message: 'All scores reset to 0' });
});

app.post('/webhook/reset', (req, res) => {
    games.forEach(game => {
        game.dailyScore = 0;
        game.weeklyScore = 0;
    });
    saveGames();
    
    res.json({ message: 'All scores reset to 0' });
});

// OBS Display Routes

// Daily score display
app.get('/display/daily', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'daily-display.html'));
});

// Weekly score display
app.get('/display/weekly', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'weekly-display.html'));
});

// Blank daily score display (number only)
app.get('/display/daily-blank', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'daily-blank.html'));
});

// Blank weekly score display (number only)
app.get('/display/weekly-blank', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'weekly-blank.html'));
});

// API endpoint for OBS displays
app.get('/api/active-game', (req, res) => {
    const activeGame = getActiveGame();
    
    if (!activeGame) {
        return res.json({ 
            name: 'No Active Game',
            dailyScore: 0,
            weeklyScore: 0,
            colors: settings.colors
        });
    }
    
    res.json({
        ...activeGame,
        colors: settings.colors
    });
});

// Settings API endpoints
app.get('/api/settings', (req, res) => {
    res.json(settings);
});

app.post('/api/settings/colors', (req, res) => {
    const { type, positive, negative } = req.body;
    
    if (!type || !positive || !negative) {
        return res.status(400).json({ error: 'Missing required fields: type, positive, negative' });
    }
    
    if (!['daily', 'weekly'].includes(type)) {
        return res.status(400).json({ error: 'Invalid type. Must be "daily" or "weekly"' });
    }
    
    // Validate hex colors
    const hexColorRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
    if (!hexColorRegex.test(positive) || !hexColorRegex.test(negative)) {
        return res.status(400).json({ error: 'Invalid hex color format' });
    }
    
    // Update settings
    settings.colors[type] = {
        positive,
        negative
    };
    saveSettings();
    
    res.json({ 
        success: true, 
        message: `${type} colors updated successfully`,
        colors: settings.colors[type]
    });
});

app.post('/api/settings/colors/:type/reset', (req, res) => {
    const { type } = req.params;
    
    if (!['daily', 'weekly'].includes(type)) {
        return res.status(400).json({ error: 'Invalid type. Must be "daily" or "weekly"' });
    }
    
    // Reset to default colors
    settings.colors[type] = {
        positive: '#00ff88',
        negative: '#ff4757'
    };
    saveSettings();
    
    res.json({ 
        success: true, 
        message: `${type} colors reset to default`,
        colors: settings.colors[type]
    });
});

// Automated daily transfer at UK midnight
// This runs at midnight UK time (accounting for DST)
cron.schedule('0 0 * * *', () => {
    console.log('Running automated daily-to-weekly transfer...');
    
    games.forEach(game => {
        game.weeklyScore += game.dailyScore;
        console.log(`Transferred ${game.dailyScore} from daily to weekly for ${game.name}`);
        game.dailyScore = 0;
    });
    
    saveGames();
    console.log('Automated transfer completed');
}, {
    timezone: "Europe/London"
});

// Start server
app.listen(PORT, () => {
    console.log(`Daily Win Counter server running on http://localhost:${PORT}`);
    console.log(`Dashboard: http://localhost:${PORT}`);
    console.log(`Settings: http://localhost:${PORT}/settings`);
    console.log(`Daily Display (OBS): http://localhost:${PORT}/display/daily`);
    console.log(`Weekly Display (OBS): http://localhost:${PORT}/display/weekly`);
    console.log(`Daily Blank (OBS): http://localhost:${PORT}/display/daily-blank`);
    console.log(`Weekly Blank (OBS): http://localhost:${PORT}/display/weekly-blank`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    process.exit(0);
});