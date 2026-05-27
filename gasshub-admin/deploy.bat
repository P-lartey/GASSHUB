@echo off
REM GassHub Admin - Quick Deploy Script for Windows
REM This script builds and deploys the admin site to Netlify

echo.
echo ====================================
echo   GassHub Admin - Deployment Script
echo ====================================
echo.

REM Check if we're in the right directory
if not exist "package.json" (
    echo ERROR: package.json not found!
    echo Please run this script from the gasshub-admin directory
    pause
    exit /b 1
)

REM Step 1: Build the project
echo Building production version...
call npm run build

if errorlevel 1 (
    echo.
    echo ERROR: Build failed! Please fix errors and try again.
    pause
    exit /b 1
)

echo.
echo SUCCESS: Build completed!
echo.

REM Step 2: Verify dist folder exists
if not exist "dist" (
    echo ERROR: dist folder not found!
    pause
    exit /b 1
)

REM Step 3: Check for _redirects file
if not exist "dist\_redirects" (
    echo WARNING: _redirects file not found in dist/
    echo This may cause 404 errors on Netlify!
    set /p continue_deploy="Continue anyway? (y/n): "
    if /i not "%continue_deploy%"=="y" (
        exit /b 1
    )
)

REM Step 4: Check if Netlify CLI is installed
where netlify >nul 2>nul
if errorlevel 1 (
    echo.
    echo Netlify CLI not found!
    echo.
    echo Install options:
    echo 1. npm install -g netlify-cli
    echo 2. Visit https://app.netlify.com/drop and drag the dist folder
    echo.
    echo Manual Upload Instructions:
    echo 1. Go to https://app.netlify.com/drop
    echo 2. Drag the 'dist' folder into the upload area
    echo 3. Your site will be live in seconds!
    echo.
    echo Dist folder location: %CD%\dist
    echo.
    pause
    exit /b 0
)

REM Step 5: Deploy to Netlify
echo.
echo Deploying to Netlify...

REM Check if logged in
netlify status >nul 2>nul
if errorlevel 1 (
    echo Not logged in to Netlify. Opening browser...
    call netlify login
)

REM Deploy
echo.
echo Deploying production build...
call netlify deploy --prod --dir=dist

if errorlevel 1 (
    echo.
    echo ERROR: Deployment failed!
    echo Try running: netlify login
    echo Then run this script again
    pause
    exit /b 1
)

echo.
echo ====================================
echo   SUCCESS: Deployment complete!
echo   Your site is live!
echo ====================================
echo.

pause
