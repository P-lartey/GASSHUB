# ========================================
# GassHub Projects - Windows Setup Script
# ========================================
# This script sets up both the mobile app
# and admin site on Windows
# ========================================

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  🚀 GassHub Projects - Windows Setup" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if Node.js is installed
Write-Host "📦 Checking prerequisites..." -ForegroundColor Yellow
try {
    $nodeVersion = node --version
    Write-Host "✅ Node.js found: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ Node.js is not installed!" -ForegroundColor Red
    Write-Host "   Please install from: https://nodejs.org" -ForegroundColor Yellow
    Write-Host ""
    pause
    exit 1
}

try {
    $npmVersion = npm --version
    Write-Host "✅ npm found: $npmVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ npm is not installed!" -ForegroundColor Red
    pause
    exit 1
}

# Check if Git is installed
try {
    $gitVersion = git --version
    Write-Host "✅ Git found: $gitVersion" -ForegroundColor Green
} catch {
    Write-Host "⚠️  Git is not installed!" -ForegroundColor Yellow
    Write-Host "   Download from: https://git-scm.com/download/win" -ForegroundColor Yellow
    Write-Host ""
}

Write-Host ""

# Setup Mobile App
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  📱 Setting up Mobile App (GassHub)" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$originalLocation = Get-Location

try {
    Set-Location "GassHub" -ErrorAction Stop
} catch {
    Write-Host "❌ GassHub folder not found!" -ForegroundColor Red
    Set-Location $originalLocation
    pause
    exit 1
}

Write-Host "📦 Installing dependencies..." -ForegroundColor Yellow
npm install

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to install dependencies for GassHub" -ForegroundColor Red
    Set-Location $originalLocation
    pause
    exit 1
}

Write-Host "✅ GassHub dependencies installed!" -ForegroundColor Green
Write-Host ""

Write-Host "🔧 Installing EAS CLI globally..." -ForegroundColor Yellow
npm install -g eas-cli

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ EAS CLI installed!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Failed to install EAS CLI globally (optional)" -ForegroundColor Yellow
    Write-Host "   You can install it later with: npm install -g eas-cli" -ForegroundColor Gray
}
Write-Host ""

Set-Location $originalLocation

# Setup Admin Site
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  💻 Setting up Admin Site" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

try {
    Set-Location "gasshub-admin" -ErrorAction Stop
} catch {
    Write-Host "❌ gasshub-admin folder not found!" -ForegroundColor Red
    Set-Location $originalLocation
    pause
    exit 1
}

Write-Host "📦 Installing dependencies..." -ForegroundColor Yellow
npm install

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to install dependencies for Admin Site" -ForegroundColor Red
    Set-Location $originalLocation
    pause
    exit 1
}

Write-Host "✅ Admin Site dependencies installed!" -ForegroundColor Green
Write-Host ""

Write-Host "🔧 Installing Netlify CLI globally..." -ForegroundColor Yellow
npm install -g netlify-cli

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Netlify CLI installed!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Failed to install Netlify CLI globally (optional)" -ForegroundColor Yellow
    Write-Host "   You can install it later with: npm install -g netlify-cli" -ForegroundColor Gray
}
Write-Host ""

Set-Location $originalLocation

# Summary
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  ✅ Setup Complete!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "🎉 Both projects are ready to run!" -ForegroundColor Green
Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "  How to Run:" -ForegroundColor Yellow
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "📱 MOBILE APP (GassHub):" -ForegroundColor Magenta
Write-Host "   cd GassHub" -ForegroundColor Gray
Write-Host "   npx expo start" -ForegroundColor Gray
Write-Host ""
Write-Host "   Or use these shortcuts:" -ForegroundColor Gray
Write-Host "   npm start          # Start development server" -ForegroundColor White
Write-Host "   npm run ios        # Build for iOS" -ForegroundColor White
Write-Host "   npm run android    # Build for Android" -ForegroundColor White
Write-Host ""
Write-Host "💻 ADMIN SITE:" -ForegroundColor Magenta
Write-Host "   cd gasshub-admin" -ForegroundColor Gray
Write-Host "   npm run dev" -ForegroundColor Gray
Write-Host ""
Write-Host "   Opens at: http://localhost:5173" -ForegroundColor White
Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "  Next Steps:" -ForegroundColor Yellow
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Test both apps locally (see commands above)" -ForegroundColor White
Write-Host "2. For iOS builds, configure Apple Developer account:" -ForegroundColor White
Write-Host "   cd GassHub" -ForegroundColor Gray
Write-Host "   eas login" -ForegroundColor Gray
Write-Host "   eas credentials" -ForegroundColor Gray
Write-Host ""
Write-Host "3. For deployment, see the documentation files:" -ForegroundColor White
Write-Host "   - SETUP_GUIDE_FOR_FRIEND.md (complete guide)" -ForegroundColor Gray
Write-Host "   - GassHub/IOS_BUILD_GUIDE_2026.md (iOS build)" -ForegroundColor Gray
Write-Host "   - gasshub-admin/NETLIFY_DEPLOYMENT_COMPLETE.md (admin deploy)" -ForegroundColor Gray
Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "Happy coding! 🚀" -ForegroundColor Green
Write-Host ""

pause
