# Rowt UI Dashboard

A TypeScript-based web dashboard for managing Rowt URL shortener projects and links.

## Quick Setup

1. **Configure the API endpoint**:
   ```bash
   cp .env.ui.example .env
   # Edit .env and set your Rowt server URL
   ```

2. **Build the application**:
   ```bash
   npm install
   npm run build
   ```

   This will:
   - Read configuration from `.env` file
   - Inject configuration at build-time (secure, no client-side .env loading)
   - Bundle the TypeScript code with esbuild (includes rowt-console-sdk)
   - Copy static assets (CSS, favicon, HTML)
   - Create a deployable `dist/` directory

3. **Deploy**: Copy the `dist/` directory to your web server.

## Configuration

The application requires a `.env` file with your Rowt server endpoint:

```env
ROWT_API_ENDPOINT=https://your-rowt-server.com
NODE_ENV=production
```

**Security**: Configuration is read at build-time and injected into the bundle. The `.env` file is never sent to the browser, ensuring secure configuration management.

### Example Configurations

**Local Development:**
```env
ROWT_API_ENDPOINT=http://localhost:3000
NODE_ENV=development
```

**Production:**
```env
ROWT_API_ENDPOINT=https://api.rowt.io
NODE_ENV=production
```

## Deployment

### Static File Server

After building, the `dist/` directory contains all files needed for deployment:

```
dist/
├── index.html          # Main HTML file
├── main.js            # Bundled application (config injected at build-time)
└── public/            # Static assets
    ├── dashboard.css  # Styles
    └── rowtfavicon.png # Favicon
```

**Note**: Configuration is injected at build-time, so no `.env` file is included in the distribution.

Simply copy this directory to any web server (Apache, Nginx, etc.).

### Subpath Hosting

The application works on subpaths without any configuration changes:
- `https://example.com/admin/` ✅
- `https://example.com/rowt-dashboard/` ✅
- `https://example.com/` ✅

### Docker Deployment

The application includes comprehensive Docker support with multiple deployment options:

#### Quick Start with Docker Compose

**Prerequisites:**
```bash
# REQUIRED: Set your Rowt server API endpoint
export ROWT_API_ENDPOINT=https://your-rowt-server.com

# Or create a .env file
echo "ROWT_API_ENDPOINT=https://your-rowt-server.com" > .env
```

**Development Mode (with hot reloading):**
```bash
# Using Makefile (recommended)
make dev

# Or directly with docker-compose
BUILD_MODE=development docker-compose up -d rowt-ui
```
Access at: `http://localhost:8080`

**Production Mode:**
```bash
# Using Makefile (recommended)
make prod

# Or directly with docker-compose
BUILD_MODE=production docker-compose up -d rowt-ui
```
Access at: `http://localhost:3000`

#### Available Docker Compose Files

- `docker-compose.yml` - Single service configuration that adapts to `BUILD_MODE`
- `docker-compose.override.yml` - Development overrides (auto-loaded)
- `docker-compose.prod.yml` - Production overrides

**Note**: Uses a single `rowt-ui` service that changes behavior based on the `BUILD_MODE` environment variable.

#### Makefile Commands

```bash
make help          # Show all available commands
make dev           # Start development environment
make prod          # Start production environment
make build         # Build all images
make stop          # Stop all containers
make clean         # Clean up containers and images
make logs          # View container logs
make health        # Check container health
```

#### Manual Docker Build

```bash
# Build the Docker image
docker build -t rowt-ui:latest .

# Run the container
docker run -d -p 80:80 --name rowt-ui rowt-ui:latest
```

#### Features

- **Unified Dockerfile** - Single Dockerfile for both development and production
- **Build mode switching** - Uses `BUILD_MODE` argument to control behavior
- **Development mode** with hot reloading and volume mounting
- **Production mode** with Nginx for optimal performance
- **Health checks** for container monitoring
- **Traefik integration** for reverse proxy and SSL
- **Simplified maintenance** - No separate Dockerfiles to maintain

See [DOCKER.md](DOCKER.md) for detailed Docker documentation.

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Watch for changes
npm run dev:watch
```

## Features

- **Project Management**: Create and manage Rowt projects
- **Link Analytics**: View link statistics and interactions
- **User Authentication**: Secure login with JWT tokens
- **Responsive Design**: Works on desktop and mobile
- **Easy Configuration**: Simple .env file setup

## API Integration

Uses the [rowt-console-sdk](https://npmjs.com/package/rowt-console-sdk) for all API interactions.

## Browser Support

- Chrome/Edge 88+
- Firefox 85+
- Safari 14+

## License

No LICENSE file; licence to be decided. (The 2025 text named a licence here; the repo has no LICENSE file, so that line was replaced on 9 Dec 2026.)
