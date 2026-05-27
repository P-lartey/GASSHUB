#!/bin/bash

# ========================================
# GassHub Projects - Mac Setup Script
# ========================================
# This script sets up both the mobile app
# and admin site on a Mac
# ========================================

echo ""
echo "========================================"
echo "  🚀 GassHub Projects - Mac Setup"
echo "========================================"
echo ""

# Check if Node.js is installed
echo "📦 Checking prerequisites..."
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed!"
    echo "   Please install from: https://nodejs.org"
    echo ""
    exit 1
fi

NODE_VERSION=$(node --version)
NPM_VERSION=$(npm --version)
echo "✅ Node.js found: $NODE_VERSION"
echo "✅ npm found: $NPM_VERSION"
echo ""

# Check if Git is installed
if ! command -v git &> /dev/null; then
    echo "⚠️  Git is not installed!"
    echo "   Installing via Homebrew (if available)..."
    if ! command -v brew &> /dev/null; then
        echo "❌ Homebrew not found. Please install Git manually."
        echo "   Download from: https://git-scm.com/download/mac"
        exit 1
    fi
    brew install git
fi
echo "✅ Git found: $(git --version)"
echo ""

# Setup Mobile App
echo "========================================"
echo "  📱 Setting up Mobile App (GassHub)"
echo "========================================"
echo ""

cd GassHub || { echo "❌ GassHub folder not found!"; exit 1; }

echo "📦 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies for GassHub"
    exit 1
fi

echo "✅ GassHub dependencies installed!"
echo ""

echo "🔧 Installing EAS CLI globally..."
npm install -g eas-cli

if [ $? -ne 0 ]; then
    echo "⚠️  Failed to install EAS CLI globally (optional)"
    echo "   You can install it later with: npm install -g eas-cli"
else
    echo "✅ EAS CLI installed!"
fi
echo ""

# Check for Xcode (optional for iOS builds)
if command -v xcodebuild &> /dev/null; then
    echo "✅ Xcode found - iOS builds enabled!"
else
    echo "ℹ️  Xcode not found - iOS builds will use cloud (EAS Build)"
    echo "   Install Xcode from Mac App Store for local builds"
fi
echo ""

cd ..

# Setup Admin Site
echo "========================================"
echo "  💻 Setting up Admin Site"
echo "========================================"
echo ""

cd gasshub-admin || { echo "❌ gasshub-admin folder not found!"; exit 1; }

echo "📦 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies for Admin Site"
    exit 1
fi

echo "✅ Admin Site dependencies installed!"
echo ""

echo "🔧 Installing Netlify CLI globally..."
npm install -g netlify-cli

if [ $? -ne 0 ]; then
    echo "⚠️  Failed to install Netlify CLI globally (optional)"
    echo "   You can install it later with: npm install -g netlify-cli"
else
    echo "✅ Netlify CLI installed!"
fi
echo ""

cd ..

# Summary
echo "========================================"
echo "  ✅ Setup Complete!"
echo "========================================"
echo ""
echo "🎉 Both projects are ready to run!"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  How to Run:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "📱 MOBILE APP (GassHub):"
echo "   cd GassHub"
echo "   npx expo start"
echo ""
echo "   Or use these shortcuts:"
echo "   npm start          # Start development server"
echo "   npm run ios        # Build for iOS"
echo "   npm run android    # Build for Android"
echo ""
echo "💻 ADMIN SITE:"
echo "   cd gasshub-admin"
echo "   npm run dev"
echo ""
echo "   Opens at: http://localhost:5173"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Next Steps:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "1. Test both apps locally (see commands above)"
echo "2. For iOS builds, configure Apple Developer account:"
echo "   cd GassHub"
echo "   eas login"
echo "   eas credentials"
echo ""
echo "3. For deployment, see the documentation files:"
echo "   - SETUP_GUIDE_FOR_FRIEND.md (complete guide)"
echo "   - GassHub/IOS_BUILD_GUIDE_2026.md (iOS build)"
echo "   - gasshub-admin/NETLIFY_DEPLOYMENT_COMPLETE.md (admin deploy)"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Happy coding! 🚀"
echo ""
