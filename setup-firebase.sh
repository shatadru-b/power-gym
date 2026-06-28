#!/bin/bash
echo "🔥 Power Gym — Firebase Setup"
echo "================================"
echo ""
echo "Step 1: Logging into Firebase..."
npx -y firebase-tools@latest login
echo ""
echo "Step 2: Creating project 'power-gym-app'..."
npx -y firebase-tools@latest projects:create power-gym-app --display-name "Power Gym" 2>/dev/null || echo "Project may already exist, continuing..."
echo ""
echo "Step 3: Setting active project..."
npx -y firebase-tools@latest use power-gym-app
echo ""
echo "Step 4: Registering web app..."
npx -y firebase-tools@latest apps:create web power-gym-web --project power-gym-app 2>/dev/null || echo "Web app may already exist, continuing..."
echo ""
echo "Step 5: Getting config..."
npx -y firebase-tools@latest apps:sdkconfig web --project power-gym-app
echo ""
echo "✅ Done! Copy the config above and paste it to Antigravity."
