# Daily Win Counter

A Node.js-based live streaming game win tracker with web dashboard and dynamic score displays for OBS integration.

## Features

### 🎮 Web Dashboard
- Add and manage multiple games
- Real-time score tracking (daily and weekly)
- Set active game for streaming
- Clean, modern interface
- Persistent storage with automatic data saving
- Custom color configuration for positive/negative scores

### 🔗 Webhook API
- **Activate Game**: Set current active game via ID or slug
- **Score Updates**: Add/subtract points with `+number` or `-number` format
- **Daily Transfer**: Move daily scores to weekly totals
- **Reset Scores**: Clear all scores across all games
- Support for both GET and POST requests

### 📺 OBS Integration
- Dedicated display pages for daily and weekly scores
- Real-time updates every 2 seconds
- Customizable themes via URL parameters
- Transparent backgrounds for overlay use

### ⏰ Automation
- Automatic daily-to-weekly transfer at UK midnight
- Accounts for GMT/BST timezone changes
- Runs for all games simultaneously

## Quick Start

### Installation

1. **Clone or download** this project to your desired directory

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the server**:
   ```bash
   npm start
   ```
   
   For development with auto-restart:
   ```bash
   npm run dev
   ```

4. **Access the dashboard**:
   Open `http://localhost:7783` in your browser

## Usage

### Dashboard

1. **Add Games**: Use the "Add New Game" form to create games with unique names and slugs
2. **Manage Games**: View daily/weekly scores, activate games, or delete them
3. **Monitor Status**: See which game is currently active and real-time score updates

### Webhook Endpoints

All webhooks support both GET and POST methods:

#### Activate Game
```bash
# Using GET with game ID or slug
GET /webhook/activate/{gameId or slug}

# Using POST with JSON body
POST /webhook/activate
Content-Type: application/json
{
  "gameId": "uuid-here",
  "slug": "valorant"
}
```

#### Update Score
```bash
# Using GET
GET /webhook/score/+5    # Add 5 points
GET /webhook/score/-3    # Subtract 3 points

# Using POST
POST /webhook/score
Content-Type: application/json
{
  "score": "+5"   # or "-3"
}
```

#### Transfer Daily to Weekly
```bash
# Moves current active game's daily score to weekly, resets daily to 0
GET /webhook/transfer
# or
POST /webhook/transfer
```

#### Reset All Scores
```bash
# Resets all daily and weekly scores for all games to 0
GET /webhook/reset
# or
POST /webhook/reset
```

### OBS Browser Sources

Add these URLs as Browser Sources in OBS:

#### Daily Score Display
```
http://localhost:7783/display/daily
```

#### Weekly Score Display
```
http://localhost:7783/display/weekly
```

#### Display Customization

Add theme parameters to customize the appearance:

```
# Dark theme
http://localhost:7783/display/daily?theme=dark

# Gaming theme
http://localhost:7783/display/weekly?theme=gaming

# Minimal theme
http://localhost:7783/display/daily?theme=minimal
```

### OBS Setup Instructions

1. **Add Browser Source**:
   - In OBS, click the `+` in Sources
   - Select "Browser"
   - Name it (e.g., "Daily Score")

2. **Configure Browser Source**:
   - **URL**: `http://localhost:7783/display/daily`
   - **Width**: 400
   - **Height**: 200
   - **FPS**: 30
   - ✅ Check "Shutdown source when not visible"
   - ✅ Check "Refresh browser when scene becomes active"

3. **Position and Style**:
   - Drag to desired position on your stream
   - Resize as needed
   - The background is transparent for overlay use

## API Reference

### Game Management

#### Get All Games
```bash
GET /api/games
```
Returns list of all games and current active game ID.

#### Add New Game
```bash
POST /api/games
Content-Type: application/json
{
  "name": "Valorant",
  "slug": "valorant"
}
```

#### Delete Game
```bash
DELETE /api/games/{gameId}
```

#### Get Active Game Info
```bash
GET /api/active-game
```
Returns current active game with scores (used by OBS displays).

## Configuration

### Port Configuration
By default, the server runs on port 7783. To change this:

```bash
# Windows
set PORT=8080 && npm start

# Linux/Mac
PORT=8080 npm start
```

### Timezone
The automatic daily transfer is set to UK timezone (Europe/London) which handles GMT/BST automatically. To change this, modify the timezone in `server.js`:

```javascript
cron.schedule('0 0 * * *', () => {
    // Transfer logic here
}, {
    timezone: "America/New_York"  // Change this
});
```

### Data Storage
All application data is automatically saved to JSON files in the `data/` directory:
- `data/games.json` - Game data and scores
- `data/settings.json` - Color preferences and configuration
- `data/state.json` - Active game state

Data is automatically saved on every change and restored when the server starts.

## Integration Examples

### Streamlabs/StreamElements
Use the webhook URLs in your chatbot commands:

```
# Streamlabs Custom Command
!addcom !win $(urlfetch http://localhost:7783/webhook/score/+1)
!addcom !loss $(urlfetch http://localhost:7783/webhook/score/-1)
```

### Stream Deck
Create buttons that call the webhook URLs:

1. Add "Website" action
2. Set URL to `http://localhost:7783/webhook/score/+1`
3. Customize button appearance

### External Applications
Any application that can make HTTP requests can integrate:

```python
# Python example
import requests

# Add a win
response = requests.get('http://localhost:7783/webhook/score/+1')
print(response.json())

# Switch to different game
requests.post('http://localhost:7783/webhook/activate', 
              json={'slug': 'apex-legends'})
```

## Troubleshooting

### Common Issues

**Server won't start**:
- Check if port 7783 is already in use
- Run `npm install` to ensure dependencies are installed

**OBS display shows "Connection Error"**:
- Verify the server is running
- Check the URL in OBS Browser Source
- Ensure no firewall is blocking the connection

**Webhooks not working**:
- Verify the server is accessible from the calling application
- Check that you have an active game set
- Ensure the score format includes + or - prefix

**Automatic transfer not working**:
- Check server logs for cron job execution
- Verify timezone settings match your location

### Logs
The server outputs helpful information to the console:
- Server startup confirmation
- Webhook calls and responses
- Automated transfer execution
- Error messages

## Development

### File Structure
```
Daily Win Counter/
├── server.js              # Main server file
├── package.json           # Dependencies and scripts
├── .gitignore            # Git ignore rules
├── data/                 # Persistent storage (auto-created)
│   ├── games.json        # Game data and scores
│   ├── settings.json     # Color preferences
│   └── state.json        # Active game state
├── public/
│   ├── dashboard.html     # Web dashboard
│   ├── settings.html      # Settings and color configuration
│   ├── daily-display.html # OBS daily score display (full)
│   ├── weekly-display.html# OBS weekly score display (full)
│   ├── daily-blank.html   # OBS daily score display (number only)
│   └── weekly-blank.html  # OBS weekly score display (number only)
└── README.md             # This file
```

### Adding Features
The codebase is designed to be easily extensible:

- **New webhook endpoints**: Add routes in `server.js`
- **Display customization**: Modify CSS in display HTML files
- **Additional game data**: Extend the game object structure
- **Persistent storage**: JSON file-based storage with automatic saving/loading

### Data Persistence

All application data is automatically saved to JSON files in the `data/` directory:

- **Automatic Saving**: Every change (adding games, updating scores, changing settings) is immediately saved
- **Automatic Loading**: On server startup, all data is restored from files
- **Backup Safe**: Data files are human-readable JSON format
- **Git Ignored**: The `data/` directory is excluded from version control to protect user data

#### Manual Backup

To backup your data, simply copy the entire `data/` directory. To restore, place the backup files back in the `data/` directory before starting the server.

## License

MIT License - feel free to modify and distribute as needed.

## Support

For issues or feature requests, check the troubleshooting section above or review the code comments for implementation details.