#!/bin/bash

# GassHub Admin - Quick Deploy Script
# This script builds and deploys the admin site to Netlify

echo "🚀 GassHub Admin - Deployment Script"
echo "======================================"
echo ""

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: package.json not found!"
    echo "Please run this script from the gasshub-admin directory"
    exit 1
fi

# Step 1: Install dependencies (optional)
echo "📦 Checking dependencies..."
read -p "Update dependencies before build? (y/n): " update_deps
if [ "$update_deps" = "y" ]; then
    npm install
fi

# Step 2: Build the project
echo ""
echo "🔨 Building production version..."
npm run build

if [ $? -ne 0 ]; then
    echo ""
    echo "❌ Build failed! Please fix errors and try again."
    exit 1
fi

echo ""
echo "✅ Build successful!"
echo ""

# Step 3: Verify dist folder exists
if [ ! -d "dist" ]; then
    echo "❌ Error: dist folder not found!"
    exit 1
fi

# Step 4: Check for _redirects file
if [ ! -f "dist/_redirects" ]; then
    echo "⚠️  Warning: _redirects file not found in dist/"
    echo "This may cause 404 errors on Netlify!"
    read -p "Continue anyway? (y/n): " continue_deploy
    if [ "$continue_deploy" != "y" ]; then
        exit 1
    fi
fi

# Step 5: Deploy to Netlify
echo "🌐 Deploying to Netlify..."

# Check if Netlify CLI is installed
if ! command -v netlify &> /dev/null; then
    echo "❌ Netlify CLI not found!"
    echo ""
    echo "Install options:"
    echo "1. npm install -g netlify-cli"
    echo "2. Visit https://app.netlify.com/drop and drag the dist folder"
    echo ""
    read -p "Continue with manual upload instructions? (y/n): " show_manual
    if [ "$show_manual" = "y" ]; then
        echo ""
        echo "📤 Manual Upload Instructions:"
        echo "1. Go to https://app.netlify.com/drop"
        echo "2. Drag the 'dist' folder into the upload area"
        echo "3. Your site will be live in seconds!"
        echo ""
        echo "📁 Dist folder location: $(pwd)/dist"
    fi
    exit 0
fi

# Check if logged in
if ! netlify status &> /dev/null; then
    echo "Not logged in to Netlify. Opening browser..."
    netlify login
fi

# Deploy
echo ""
echo "Deploying production build..."
netlify deploy --prod --dir=dist

if [ $? -eq 0 ]; then
    echo ""
    echo "🎉 Deployment successful!"
    echo ""
else
    echo ""
    echo "❌ Deployment failed!"
    echo "Try running: netlify login"
    echo "Then run this script again"
    exit 1
fi

echo ""
echo "✅ All done! Your site is live! 🚀"
echo ""
